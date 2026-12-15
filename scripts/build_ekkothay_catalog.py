import hashlib
import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from ekkothay_catalog_data import BUCKETS
from ekkothay_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
OUT_JSON = os.path.join(ROOT, "src", "data", "ekkothay.json")
OUT_META = os.path.join(ROOT, "src", "data", "ekkothayMeta.ts")


def compute_set_card_count(entries_chunk: list[tuple[str, str, str]]) -> int:
    """Group entries into named themes first followed by unified বিবিধ cards (max 5, trailing 6 as 3+3)."""
    theme_groups: dict[str, list[tuple[str, str, str]]] = {}
    for item in entries_chunk:
        theme_groups.setdefault(item[2], []).append(item)

    ordered_groups = [grp for th, grp in theme_groups.items() if th != "বিবিধ"]
    if "বিবিধ" in theme_groups:
        ordered_groups.append(theme_groups["বিবিধ"])

    cards = 0
    for grp in ordered_groups:
        n = len(grp)
        if n <= 5:
            cards += 1
        elif n % 5 == 1:
            cards += (n - 6) // 5 + 2
        else:
            cards += (n + 4) // 5
    return cards


def shuffle_options_deterministic(
    options: list[str], correct_index: int, key_str: str
) -> tuple[list[str], int]:
    """Deterministically permute 4 MCQ options via SHA-256 to balance correctIndex 0..3."""
    digest = hashlib.sha256(key_str.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    correct_opt = options[correct_index]
    distractors = [options[i] for i in range(4) if i != correct_index]
    perms = [
        (0, 1, 2),
        (0, 2, 1),
        (1, 0, 2),
        (1, 2, 0),
        (2, 0, 1),
        (2, 1, 0),
    ]
    ordered_dist = [distractors[i] for i in perms[digest[1] % 6]]
    new_options = ordered_dist[:target_idx] + [correct_opt] + ordered_dist[target_idx:]
    return new_options, target_idx


def build_mcq(entry_id: str, phrase_bn: str) -> dict:
    if phrase_bn in PREVIOUS_EXAM_MCQS:
        raw = PREVIOUS_EXAM_MCQS[phrase_bn]
    elif phrase_bn in AUTHORED_MCQS:
        raw = AUTHORED_MCQS[phrase_bn]
    else:
        raise KeyError(f"{entry_id}: missing curated MCQ for phrase {phrase_bn!r}")

    opts, c_idx = shuffle_options_deterministic(
        raw["options"], raw["correctIndex"], f"{entry_id}|{raw['stem']}"
    )
    return {
        "sentenceWithBlank": raw["stem"],
        "options": opts,
        "correctIndex": c_idx,
    }


def main():
    final_entries: list[dict] = []
    buckets_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for bucket in BUCKETS:
        entries = bucket["entries"]
        set_sizes = bucket["setSizes"]
        assert sum(set_sizes) == len(entries), (
            f"Bucket {bucket['bucketId']} size mismatch: "
            f"sum(setSizes)={sum(set_sizes)} != {len(entries)}"
        )

        bucket_sets: list[dict] = []
        offset = 0
        for bucket_set_idx, sz in enumerate(set_sizes, start=1):
            chunk = entries[offset : offset + sz]
            offset += sz
            word_ids: list[str] = []
            start_idx = global_index

            for phrase_bn, word_bn, theme_bn in chunk:
                entry_id = f"ekkothay-{global_index:04d}"
                mcq = build_mcq(entry_id, phrase_bn)

                entry = {
                    "id": entry_id,
                    "source": "ekkothay",
                    "setNumber": global_set,
                    "indexInSource": global_index,
                    "word": word_bn,
                    "bucketId": bucket["bucketId"],
                    "bucketSetNumber": bucket_set_idx,
                    "themeBn": theme_bn,
                    "meaningBn": phrase_bn,
                    "meaningEn": phrase_bn,
                    "synonyms": [],
                    "examples": [],
                    "sentenceCompletion": mcq,
                }
                final_entries.append(entry)
                word_ids.append(entry_id)
                global_index += 1

            end_idx = global_index - 1
            card_count = compute_set_card_count(chunk)
            set_meta = {
                "setNumber": global_set,
                "bucketId": bucket["bucketId"],
                "bucketSetNumber": bucket_set_idx,
                "wordCount": len(word_ids),
                "cardCount": card_count,
                "startWordIndex": start_idx,
                "endWordIndex": end_idx,
                "wordIds": word_ids,
            }
            bucket_sets.append(set_meta)
            all_sets_meta.append(set_meta)
            global_set += 1

        buckets_meta.append(
            {
                "bucketId": bucket["bucketId"],
                "displayLabel": bucket["displayLabel"],
                "shortRange": bucket["shortRange"],
                "order": bucket["order"],
                "totalWords": len(entries),
                "totalSets": len(bucket_sets),
                "sets": bucket_sets,
            }
        )

    with open(OUT_JSON, "w", encoding="utf-8", newline="\n") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)
        f.write("\n")

    meta_lines = [
        "// Auto-generated by scripts/build_ekkothay_catalog.py. Do not edit by hand.",
        "",
        "export interface EkkothaySetMeta {",
        "  setNumber: number;",
        "  bucketId: string;",
        "  bucketSetNumber: number;",
        "  wordCount: number;",
        "  cardCount: number;",
        "  startWordIndex: number;",
        "  endWordIndex: number;",
        "  wordIds: string[];",
        "}",
        "",
        "export interface EkkothayBucketMeta {",
        "  bucketId: string;",
        "  displayLabel: string;",
        "  shortRange: string;",
        "  order: number;",
        "  totalWords: number;",
        "  totalSets: number;",
        "  sets: EkkothaySetMeta[];",
        "}",
        "",
        f"export const EKKOTHAY_TOTAL_WORDS = {len(final_entries)};",
        "",
        "export const EKKOTHAY_BUCKETS_META: EkkothayBucketMeta[] = "
        + json.dumps(buckets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
        "export const EKKOTHAY_SETS_META: EkkothaySetMeta[] = "
        + json.dumps(all_sets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
    ]

    with open(OUT_META, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(meta_lines))

    print(
        f"Built {len(final_entries)} ekkothay entries across "
        f"{len(buckets_meta)} buckets and {len(all_sets_meta)} sets."
    )


if __name__ == "__main__":
    main()
