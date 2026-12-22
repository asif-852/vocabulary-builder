import hashlib
import itertools
import json
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from bagdhara_catalog_data import BUCKETS
from bagdhara_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
OUT_JSON = os.path.join(ROOT, "src", "data", "bagdhara.json")
OUT_META = os.path.join(ROOT, "src", "data", "bagdharaMeta.ts")
CANONICAL_IDS_JSON = os.path.join(SCRIPT_DIR, "bagdhara_canonical_ids.json")

CARD_SIZE = 5
PERMS_3 = list(itertools.permutations([0, 1, 2]))

TIER_META = {
    1: ("Most Important", "High-yield non-obvious idioms"),
    2: ("Core & Standard", "Familiar & frequently tested idioms"),
    3: ("Extended Mastery", "Rare & insightful idioms"),
}


def card_aligned_chunks(items: list[tuple[str, str, str]]) -> list[list[tuple[str, str, str]]]:
    """Split entries into balanced sets of 20-25 (4-5 cards of 5 entries) avoiding 1-entry leftovers."""
    n = len(items)
    if n == 0:
        return []
    total_cards = math.ceil(n / CARD_SIZE)
    if total_cards <= 5:
        return [items]
    num_sets = math.ceil(total_cards / 5)
    base_cards, rem = divmod(total_cards, num_sets)
    chunks: list[list[tuple[str, str, str]]] = []
    start = 0
    for i in range(num_sets):
        cards_in_set = base_cards + (1 if i < rem else 0)
        end = n if i == num_sets - 1 else start + cards_in_set * CARD_SIZE
        chunks.append(items[start:end])
        start = end
    return chunks


def shuffle_options_deterministic(
    options: list[str], correct_index: int, key_str: str
) -> tuple[list[str], int]:
    """Deterministically permute 4 MCQ options via SHA-256 to balance correctIndex 0..3."""
    digest = hashlib.sha256(key_str.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    correct_opt = options[correct_index]
    distractors = [options[i] for i in range(4) if i != correct_index]
    ordered_dist = [distractors[i] for i in PERMS_3[digest[1] % 6]]
    new_options = ordered_dist[:target_idx] + [correct_opt] + ordered_dist[target_idx:]
    return new_options, target_idx


def build_mcq(entry_id: str, word: str) -> dict:
    if word in PREVIOUS_EXAM_MCQS:
        raw = PREVIOUS_EXAM_MCQS[word]
    elif word in AUTHORED_MCQS:
        raw = AUTHORED_MCQS[word]
    else:
        raise KeyError(f"{entry_id}: missing curated MCQ for Bagdhara {word!r}")

    opts, c_idx = shuffle_options_deterministic(
        [o.strip() for o in raw["options"]],
        int(raw["correctIndex"]),
        f"{entry_id}|{raw['stem']}",
    )
    return {
        "sentenceWithBlank": raw["stem"].strip(),
        "options": opts,
        "correctIndex": c_idx,
    }


def main() -> None:
    canonical_id: dict[str, str] = {}
    if os.path.exists(CANONICAL_IDS_JSON):
        with open(CANONICAL_IDS_JSON, encoding="utf-8") as f:
            canonical_id = json.load(f)
    elif os.path.exists(OUT_JSON):
        with open(OUT_JSON, encoding="utf-8") as f:
            canonical_id = {e["word"]: e["id"] for e in json.load(f)}
    next_id_num = max((int(v.split("-")[1]) for v in canonical_id.values()), default=0) + 1

    active_canonical: dict[str, str] = {}
    final_entries: list[dict] = []
    buckets_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for bucket in BUCKETS:
        bucket_id = bucket["bucketId"]
        tiers_map = bucket["tiers"]
        tiers_meta: list[dict] = []
        bucket_total_words = 0
        bucket_total_sets = 0

        for tier in (1, 2, 3):
            tier_items = tiers_map.get(tier, [])
            if not tier_items:
                continue
            chunks = card_aligned_chunks(tier_items)
            tier_sets: list[dict] = []

            for tier_set_idx, chunk in enumerate(chunks, start=1):
                word_ids: list[str] = []
                start_idx = global_index

                for word, meaning_bn, example_bn in chunk:
                    if word in active_canonical:
                        raise ValueError(f"Duplicate canonical word in BUCKETS: {word!r}")
                    if word in canonical_id:
                        entry_id = canonical_id[word]
                    else:
                        entry_id = f"bagdhara-{next_id_num:04d}"
                        next_id_num += 1
                    active_canonical[word] = entry_id
                    mcq = build_mcq(entry_id, word)
                    clean_ex = example_bn.strip()
                    if clean_ex.startswith("(") and clean_ex.endswith(")"):
                        clean_ex = clean_ex[1:-1].strip()

                    entry = {
                        "id": entry_id,
                        "source": "bagdhara",
                        "setNumber": global_set,
                        "indexInSource": global_index,
                        "word": word,
                        "bucketId": bucket_id,
                        "tier": tier,
                        "tierSetNumber": tier_set_idx,
                        "meaningBn": meaning_bn,
                        "meaningEn": meaning_bn,
                        "synonyms": [],
                        "examples": [{"en": "", "bn": clean_ex}],
                        "sentenceCompletion": mcq,
                    }
                    final_entries.append(entry)
                    word_ids.append(entry_id)
                    global_index += 1

                end_idx = global_index - 1
                set_meta = {
                    "setNumber": global_set,
                    "bucketId": bucket_id,
                    "tier": tier,
                    "tierSetNumber": tier_set_idx,
                    "wordCount": len(word_ids),
                    "cardCount": math.ceil(len(word_ids) / CARD_SIZE),
                    "startWordIndex": start_idx,
                    "endWordIndex": end_idx,
                    "wordIds": word_ids,
                }
                tier_sets.append(set_meta)
                all_sets_meta.append(set_meta)
                global_set += 1

            t_label, t_desc = TIER_META[tier]
            tiers_meta.append({
                "tier": tier,
                "label": t_label,
                "description": t_desc,
                "totalWords": len(tier_items),
                "sets": tier_sets,
            })
            bucket_total_words += len(tier_items)
            bucket_total_sets += len(tier_sets)

        buckets_meta.append({
            "bucketId": bucket_id,
            "displayLabel": bucket["displayLabel"],
            "shortRange": bucket["shortRange"],
            "order": bucket["order"],
            "totalWords": bucket_total_words,
            "totalTiers": len(tiers_meta),
            "totalSets": bucket_total_sets,
            "tiers": tiers_meta,
        })

    ordered_canon = dict(sorted(active_canonical.items(), key=lambda kv: int(kv[1].split("-")[1])))
    with open(CANONICAL_IDS_JSON, "w", encoding="utf-8") as f:
        json.dump(ordered_canon, f, ensure_ascii=False, indent=2)
        f.write("\n")

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)

    meta_lines = [
        "// Auto-generated by scripts/build_bagdhara_catalog.py. Do not edit by hand.",
        "import type { IdiomTier } from './vocabSchema';",
        "",
        "export interface BagdharaSetMeta {",
        "  setNumber: number;",
        "  bucketId: string;",
        "  tier: IdiomTier;",
        "  tierSetNumber: number;",
        "  wordCount: number;",
        "  cardCount: number;",
        "  startWordIndex: number;",
        "  endWordIndex: number;",
        "  wordIds: string[];",
        "}",
        "",
        "export interface BagdharaTierMeta {",
        "  tier: IdiomTier;",
        "  label: string;",
        "  description: string;",
        "  totalWords: number;",
        "  sets: BagdharaSetMeta[];",
        "}",
        "",
        "export interface BagdharaBucketMeta {",
        "  bucketId: string;",
        "  displayLabel: string;",
        "  shortRange: string;",
        "  order: number;",
        "  totalWords: number;",
        "  totalTiers: number;",
        "  totalSets: number;",
        "  tiers: BagdharaTierMeta[];",
        "}",
        "",
        f"export const BAGDHARA_TOTAL_WORDS = {len(final_entries)};",
        "",
        "export const BAGDHARA_BUCKETS_META: BagdharaBucketMeta[] = "
        + json.dumps(buckets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
        "export const BAGDHARA_SETS_META: BagdharaSetMeta[] = "
        + json.dumps(all_sets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
    ]
    with open(OUT_META, "w", encoding="utf-8") as f:
        f.write("\n".join(meta_lines))

    print(
        f"Built {OUT_JSON} ({len(final_entries)} entries across {len(all_sets_meta)} sets) "
        f"and {OUT_META}."
    )


if __name__ == "__main__":
    main()
