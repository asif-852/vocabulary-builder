import glob
import hashlib
import itertools
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENHANCED_JSON = ROOT / "scripts" / "group_verbs_enhanced.json"
CANONICAL_IDS_JSON = ROOT / "scripts" / "group_verbs_canonical_ids.json"
EXAM_MCQS_JSON = ROOT / "scripts" / "group_verbs_exam_mcqs.json"
APP_BATCHES_GLOB = str(ROOT / "scripts" / "group_verbs_app_batches" / "app_*.json")
BN_BATCHES_GLOB = str(ROOT / "scripts" / "group_verbs_bn_batches" / "bn_*.json")
MCQ_OVERRIDES_GLOB = str(ROOT / "scripts" / "group_verbs_mcq_overrides" / "mcq_*.json")
SENSE_MULTI_GLOB = str(ROOT / "scripts" / "group_verbs_sense_mcqs" / "multi_*.json")
SINGLE_FIXES_GLOB = str(ROOT / "scripts" / "group_verbs_sense_mcqs" / "single_fixes_*.json")
TIERS_GLOB = str(ROOT / "scripts" / "group_verbs_tiers" / "tiers_*.json")
OUT_TIERS_JSON = ROOT / "scripts" / "group_verbs_tiers.json"
OUT_JSON = ROOT / "src" / "data" / "groupverbs.json"
OUT_META = ROOT / "src" / "data" / "groupVerbsMeta.ts"

MAX_TIER_SET_SIZE = 28
PERMS_3 = list(itertools.permutations([0, 1, 2]))

TIER_META = {
    1: ("Most Important", "High-frequency exam and core phrasal verbs"),
    2: ("Less Important", "Frequently tested and useful phrasal verbs"),
    3: ("Least Important", "Extended coverage for thorough mastery"),
}


def balanced_chunks(items: list[dict], max_size: int = MAX_TIER_SET_SIZE) -> list[list[dict]]:
    """Split a list into balanced chunks each having at most max_size items."""
    n = len(items)
    if n == 0:
        return []
    num_sets = max(1, math.ceil(n / max_size))
    base, rem = divmod(n, num_sets)
    chunks: list[list[dict]] = []
    start = 0
    for i in range(num_sets):
        size = base + (1 if i < rem else 0)
        chunks.append(items[start : start + size])
        start += size
    return chunks


def rebalance_mcq_options(sc: dict, seed_key: str) -> dict:
    """Deterministically scatter correctIndex across 0..3 using SHA-256."""
    opts = [o.strip() for o in sc["options"]]
    correct_idx = sc["correctIndex"]
    correct_opt = opts[correct_idx]
    distractors = [o for idx, o in enumerate(opts) if idx != correct_idx]

    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    perm = PERMS_3[digest[1] % len(PERMS_3)]
    reordered_distractors = [distractors[i] for i in perm]

    new_opts: list[str] = []
    d_ptr = 0
    for slot in range(4):
        if slot == target_idx:
            new_opts.append(correct_opt)
        else:
            new_opts.append(reordered_distractors[d_ptr])
            d_ptr += 1

    return {
        "sentenceWithBlank": sc["sentenceWithBlank"].strip(),
        "options": new_opts,
        "correctIndex": target_idx,
    }


def main() -> None:
    with open(ENHANCED_JSON, encoding="utf-8") as f:
        enh = json.load(f)
    with open(EXAM_MCQS_JSON, encoding="utf-8") as f:
        exam_mcqs = json.load(f)

    app_data: dict[str, dict] = {}
    for p in sorted(glob.glob(APP_BATCHES_GLOB)):
        with open(p, encoding="utf-8") as f:
            batch_obj = json.load(f)
        for hw, payload in batch_obj.items():
            if hw in app_data:
                raise ValueError(f"Duplicate headword across app batches: {hw}")
            app_data[hw] = payload

    bn_data: dict[str, list[str]] = {}
    for p in sorted(glob.glob(BN_BATCHES_GLOB)):
        with open(p, encoding="utf-8") as f:
            bn_obj = json.load(f)
        for hw, translations in bn_obj.items():
            if hw in bn_data:
                raise ValueError(f"Duplicate headword across Bengali batches: {hw}")
            bn_data[hw] = translations

    mcq_overrides: dict[str, dict] = {}
    for p in sorted(glob.glob(MCQ_OVERRIDES_GLOB)):
        with open(p, encoding="utf-8") as f:
            ov_obj = json.load(f)
        for hw, payload in ov_obj.items():
            if hw in mcq_overrides:
                raise ValueError(f"Duplicate headword across MCQ overrides: {hw}")
            if hw in exam_mcqs:
                raise ValueError(f"Override headword also exists in exam_mcqs: {hw}")
            mcq_overrides[hw] = payload

    tiers_data: dict[str, int] = {}
    for p in sorted(glob.glob(TIERS_GLOB)):
        with open(p, encoding="utf-8") as f:
            tier_obj = json.load(f)
        for hw, tier_val in tier_obj.items():
            if hw in tiers_data:
                raise ValueError(f"Duplicate headword across tier batches: {hw}")
            if tier_val not in (1, 2, 3):
                raise ValueError(f"Invalid tier value {tier_val} for headword: {hw}")
            tiers_data[hw] = tier_val

    multi_mcqs: dict[str, list[dict]] = {}
    for p in sorted(glob.glob(SENSE_MULTI_GLOB)):
        with open(p, encoding="utf-8") as f:
            m_obj = json.load(f)
        for hw, q_list in m_obj.items():
            if hw in multi_mcqs:
                raise ValueError(f"Duplicate headword across sense multi MCQs: {hw}")
            multi_mcqs[hw] = q_list

    single_fixes: dict[str, dict] = {}
    for p in sorted(glob.glob(SINGLE_FIXES_GLOB)):
        with open(p, encoding="utf-8") as f:
            sf_obj = json.load(f)
        for hw, payload in sf_obj.items():
            if hw in single_fixes:
                raise ValueError(f"Duplicate headword across single_fixes: {hw}")
            single_fixes[hw] = payload

    if not tiers_data:
        raise ValueError("No tier classification files found under scripts/group_verbs_tiers/")

    # Preserve canonical word IDs (groupverbs-0001..groupverbs-1266) across additions
    if CANONICAL_IDS_JSON.exists():
        canonical_id: dict[str, str] = json.loads(CANONICAL_IDS_JSON.read_text(encoding="utf-8"))
        max_id_num = max((int(v.split("-")[1]) for v in canonical_id.values()), default=0)
    else:
        canonical_id = {}
        max_id_num = 0

    ordered_tiers_export: dict[str, int] = {}
    by_letter: dict[str, list[dict]] = defaultdict(list)

    for raw in enh["entries"]:
        hw = raw["headword"].strip()
        if hw not in tiers_data:
            raise ValueError(f"Missing tier classification for entry: {hw}")
        if hw not in canonical_id:
            max_id_num += 1
            canonical_id[hw] = f"groupverbs-{max_id_num:04d}"
        ordered_tiers_export[hw] = tiers_data[hw]
        by_letter[raw["letter"].upper()].append(raw)

    with open(CANONICAL_IDS_JSON, "w", encoding="utf-8") as f:
        json.dump(canonical_id, f, ensure_ascii=False, indent=2)
        f.write("\n")

    with open(OUT_TIERS_JSON, "w", encoding="utf-8") as f:
        json.dump(ordered_tiers_export, f, ensure_ascii=False, indent=2)
        f.write("\n")

    final_entries: list[dict] = []
    letters_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for ltr in sorted(by_letter.keys()):
        items = by_letter[ltr]
        letter_tiers_meta: list[dict] = []
        letter_set_count = 0

        for tier_num in (1, 2, 3):
            tier_items = [raw for raw in items if tiers_data[raw["headword"].strip()] == tier_num]
            if not tier_items:
                continue

            chunks = balanced_chunks(tier_items, MAX_TIER_SET_SIZE)
            tier_sets_meta: list[dict] = []

            for t_set_idx, chunk in enumerate(chunks, start=1):
                start_idx = global_index
                set_word_ids: list[str] = []
                set_question_count = 0

                for raw in chunk:
                    headword = raw["headword"].strip()
                    senses = raw["senses"]
                    eid = canonical_id[headword]
                    app_entry = app_data.get(headword, {})

                    examples_en = [senses[0]["example"].strip()]
                    if len(senses) == 1:
                        second_ex = app_entry.get("secondExample", "").strip()
                        if not second_ex:
                            raise ValueError(f"Missing secondExample for single-sense entry: {headword}")
                        examples_en.append(second_ex)

                    bn_list = bn_data.get(headword)
                    if not bn_list:
                        raise ValueError(f"Missing Bengali translations for entry: {headword}")
                    if len(bn_list) != len(examples_en):
                        raise ValueError(
                            f"Bengali translation count {len(bn_list)} != {len(examples_en)} for entry: {headword}"
                        )
                    examples = []
                    for ex_en, ex_bn in zip(examples_en, bn_list):
                        cleaned_bn = str(ex_bn).strip()
                        if not cleaned_bn:
                            raise ValueError(f"Empty Bengali translation for entry: {headword}")
                        examples.append({"en": ex_en, "bn": cleaned_bn})

                    entry: dict = {
                        "id": eid,
                        "source": "groupverbs",
                        "letter": ltr,
                        "tier": tier_num,
                        "tierSetNumber": t_set_idx,
                        "setNumber": global_set,
                        "indexInSource": global_index,
                        "word": headword,
                        "baseVerb": raw["baseVerb"].strip().lower(),
                        "partOfSpeech": "phrasal verb",
                        "meaningBn": senses[0]["meaningBn"].strip(),
                        "meaningEn": senses[0]["meaningEn"].strip(),
                        "synonyms": [],
                        "examples": examples,
                    }

                    if len(senses) == 1:
                        mcq = (
                            single_fixes.get(headword)
                            or exam_mcqs.get(headword)
                            or mcq_overrides.get(headword)
                            or app_entry.get("sentenceCompletion")
                        )
                        if not mcq:
                            raise ValueError(f"Missing sentenceCompletion for entry: {headword}")
                        sc_item = rebalance_mcq_options(mcq, f"groupverbs|{headword}")
                        sc_item["senseMeaningEn"] = senses[0]["meaningEn"].strip()
                        sc_item["senseMeaningBn"] = senses[0]["meaningBn"].strip()
                        entry["sentenceCompletion"] = sc_item
                        set_question_count += 1
                    else:
                        if headword not in multi_mcqs:
                            raise ValueError(f"Missing multi_mcqs entry for multi-sense headword: {headword}")
                        raw_q_list = multi_mcqs[headword]
                        if len(raw_q_list) != len(senses):
                            raise ValueError(
                                f"multi_mcqs length {len(raw_q_list)} != {len(senses)} for {headword}"
                            )
                        sc_list: list[dict] = []
                        for k, raw_q in enumerate(raw_q_list):
                            if raw_q.get("senseIndex") != k:
                                raise ValueError(
                                    f"Expected senseIndex={k} for {headword}, got {raw_q.get('senseIndex')}"
                                )
                            seed = f"groupverbs|{headword}" if k == 0 else f"groupverbs|{headword}|s{k}"
                            sc_item = rebalance_mcq_options(raw_q, seed)
                            sc_item["senseMeaningEn"] = senses[k]["meaningEn"].strip()
                            sc_item["senseMeaningBn"] = senses[k]["meaningBn"].strip()
                            sc_list.append(sc_item)
                        entry["sentenceCompletion"] = sc_list[0]
                        entry["sentenceCompletions"] = sc_list
                        entry["otherMeanings"] = [
                            {
                                "meaningEn": s["meaningEn"].strip(),
                                "meaningBn": s["meaningBn"].strip(),
                            }
                            for s in senses[1:]
                        ]
                        set_question_count += len(sc_list)

                    final_entries.append(entry)
                    set_word_ids.append(eid)
                    global_index += 1

                end_idx = global_index - 1
                set_meta = {
                    "setNumber": global_set,
                    "letter": ltr,
                    "tier": tier_num,
                    "tierSetNumber": t_set_idx,
                    "wordCount": len(chunk),
                    "questionCount": set_question_count,
                    "startWordIndex": start_idx,
                    "endWordIndex": end_idx,
                    "wordIds": set_word_ids,
                }
                tier_sets_meta.append(set_meta)
                all_sets_meta.append(set_meta)
                global_set += 1
                letter_set_count += 1

            label, description = TIER_META[tier_num]
            letter_tiers_meta.append(
                {
                    "tier": tier_num,
                    "label": label,
                    "description": description,
                    "totalWords": len(tier_items),
                    "sets": tier_sets_meta,
                }
            )

        family_counts: dict[str, int] = defaultdict(int)
        for raw in items:
            family_counts[raw["baseVerb"].strip().lower()] += 1
        revision_families = [(bv, cnt) for bv, cnt in sorted(family_counts.items()) if cnt >= 3]
        revision_family_count = len(revision_families)
        revision_card_count = sum(math.ceil(cnt / 5) for _, cnt in revision_families)

        letters_meta.append(
            {
                "letter": ltr,
                "displayLabel": f"Letter {ltr}",
                "totalWords": len(items),
                "totalTiers": len(letter_tiers_meta),
                "totalSets": letter_set_count,
                "revisionFamilyCount": revision_family_count,
                "revisionCardCount": revision_card_count,
                "tiers": letter_tiers_meta,
            }
        )

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)
        f.write("\n")

    ts_content = f"""// Auto-generated by scripts/build_group_verbs_catalog.py. Do not edit by hand.
import type {{ IdiomTier }} from './vocabSchema';

export interface GroupVerbSetMeta {{
  setNumber: number;
  letter: string;
  tier: IdiomTier;
  tierSetNumber: number;
  wordCount: number;
  questionCount: number;
  startWordIndex: number;
  endWordIndex: number;
  wordIds: string[];
}}

export interface GroupVerbTierMeta {{
  tier: IdiomTier;
  label: string;
  description: string;
  totalWords: number;
  sets: GroupVerbSetMeta[];
}}

export interface GroupVerbLetterMeta {{
  letter: string;
  displayLabel: string;
  totalWords: number;
  totalTiers: number;
  totalSets: number;
  revisionFamilyCount: number;
  revisionCardCount: number;
  tiers: GroupVerbTierMeta[];
}}

export const GROUPVERBS_TOTAL_WORDS = {len(final_entries)};

export const GROUPVERBS_LETTERS_META: GroupVerbLetterMeta[] = {json.dumps(letters_meta, ensure_ascii=False, indent=2)};

export const GROUPVERBS_SETS_META: GroupVerbSetMeta[] = {json.dumps(all_sets_meta, ensure_ascii=False, indent=2)};
"""
    with open(OUT_META, "w", encoding="utf-8") as f:
        f.write(ts_content)

    print(
        f"Built {len(final_entries)} Phrasal Verb entries across {len(all_sets_meta)} sets and {len(letters_meta)} letters."
    )


if __name__ == "__main__":
    main()
