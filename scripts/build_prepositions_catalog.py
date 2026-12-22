import glob
import hashlib
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BATCH_DIR = os.path.join(ROOT, "scripts", "prepositions_batches")
OUT_JSON = os.path.join(ROOT, "src", "data", "prepositions.json")
OUT_META = os.path.join(ROOT, "src", "data", "prepositionsMeta.ts")

LETTER_ORDER = [chr(c) for c in range(ord("A"), ord("T") + 1)] + ["U-Z"]
SET_SIZE = 25


def letter_group_for(entry: dict) -> str:
    raw = (entry.get("letter") or "").strip().upper()
    if raw in ("U", "V", "W", "X", "Y", "Z", "U-Z"):
        return "U-Z"
    if len(raw) == 1 and "A" <= raw <= "T":
        return raw
    first = re.sub(r"^[^A-Za-z]+", "", entry.get("word") or "").upper()[:1]
    if first in ("U", "V", "W", "X", "Y", "Z"):
        return "U-Z"
    if "A" <= first <= "T":
        return first
    raise ValueError(f"Cannot determine letter group for entry: {entry}")


def display_label_for(letter: str) -> str:
    return "Letters U–Z" if letter == "U-Z" else f"Letter {letter}"


def clean_word_from_pattern(pattern: str) -> str:
    return pattern.replace("{{", "").replace("}}", "").strip()


def rebalance_mcq_options(sc: dict, seed_key: str) -> dict:
    options = [o.strip() for o in sc["options"]]
    correct_idx = sc["correctIndex"]
    correct_opt = options[correct_idx]
    distractors = [o for i, o in enumerate(options) if i != correct_idx]

    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    # Deterministic permutation of distractors
    perm_idx = digest[1] % 6
    perms = [
        (0, 1, 2),
        (0, 2, 1),
        (1, 0, 2),
        (1, 2, 0),
        (2, 0, 1),
        (2, 1, 0),
    ]
    ordered_dist = [distractors[i] for i in perms[perm_idx]]
    new_options = ordered_dist[:target_idx] + [correct_opt] + ordered_dist[target_idx:]

    return {
        "sentenceWithBlank": sc["sentenceWithBlank"].strip(),
        "options": new_options,
        "correctIndex": target_idx,
    }


def main():
    batch_files = sorted(glob.glob(os.path.join(BATCH_DIR, "*.json")))
    if not batch_files:
        raise FileNotFoundError(f"No batch JSON files found in {BATCH_DIR}")

    grouped: dict[str, list[dict]] = {ltr: [] for ltr in LETTER_ORDER}
    for bf in batch_files:
        with open(bf, encoding="utf-8") as f:
            items = json.load(f)
        for item in items:
            ltr = letter_group_for(item)
            grouped[ltr].append(item)

    final_entries: list[dict] = []
    letters_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for ltr in LETTER_ORDER:
        items = grouped[ltr]
        if not items:
            continue

        # Sort alphabetically within each letter group (case-insensitive, stripping leading parens)
        def sort_key(x: dict):
            w = clean_word_from_pattern(x["pattern"])
            stripped = re.sub(r"^\([^)]*\)\s*", "", w).lower()
            return (stripped, w.lower(), x.get("partOfSpeech", ""))

        items.sort(key=sort_key)

        chunks = [items[i : i + SET_SIZE] for i in range(0, len(items), SET_SIZE)]
        letter_sets_meta = []

        for l_set_idx, chunk in enumerate(chunks, start=1):
            set_word_ids = []
            start_idx = global_index

            for raw in chunk:
                pattern = raw["pattern"].strip()
                word = clean_word_from_pattern(pattern)
                eid = f"prepositions-{global_index:04d}"

                entry = {
                    "id": eid,
                    "source": "prepositions",
                    "letter": ltr,
                    "letterSetNumber": l_set_idx,
                    "setNumber": global_set,
                    "indexInSource": global_index,
                    "word": word,
                    "pattern": pattern,
                    "partOfSpeech": raw["partOfSpeech"].strip().lower(),
                    "meaningBn": raw["meaningBn"].strip(),
                    "meaningEn": raw["meaningEn"].strip(),
                    "synonyms": [s.strip() for s in raw.get("synonyms", []) if s.strip()],
                    "examples": [
                        {
                            "en": raw["examples"][0]["en"].strip(),
                            "bn": raw["examples"][0]["bn"].strip(),
                        },
                        {
                            "en": raw["examples"][1]["en"].strip(),
                            "bn": raw["examples"][1]["bn"].strip(),
                        },
                    ],
                    "sentenceCompletion": rebalance_mcq_options(
                        raw["sentenceCompletion"], f"{eid}:{word}"
                    ),
                }
                if raw.get("disambiguator"):
                    entry["disambiguator"] = raw["disambiguator"].strip()
                if raw.get("relatedForms"):
                    entry["relatedForms"] = [r.strip() for r in raw["relatedForms"] if r.strip()]
                if raw.get("preferenceNote"):
                    entry["preferenceNote"] = raw["preferenceNote"].strip()

                final_entries.append(entry)
                set_word_ids.append(eid)
                global_index += 1

            end_idx = global_index - 1
            set_meta = {
                "setNumber": global_set,
                "letter": ltr,
                "letterSetNumber": l_set_idx,
                "wordCount": len(chunk),
                "startWordIndex": start_idx,
                "endWordIndex": end_idx,
                "wordIds": set_word_ids,
            }
            letter_sets_meta.append(set_meta)
            all_sets_meta.append(set_meta)
            global_set += 1

        letters_meta.append(
            {
                "letter": ltr,
                "displayLabel": display_label_for(ltr),
                "totalWords": len(items),
                "totalSets": len(chunks),
                "sets": letter_sets_meta,
            }
        )

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)
        f.write("\n")

    ts_content = f"""// Auto-generated by scripts/build_prepositions_catalog.py. Do not edit by hand.

export interface PrepositionSetMeta {{
  setNumber: number;
  letter: string;
  letterSetNumber: number;
  wordCount: number;
  startWordIndex: number;
  endWordIndex: number;
  wordIds: string[];
}}

export interface PrepositionLetterMeta {{
  letter: string;
  displayLabel: string;
  totalWords: number;
  totalSets: number;
  sets: PrepositionSetMeta[];
}}

export const PREPOSITIONS_TOTAL_WORDS = {len(final_entries)};

export const PREPOSITIONS_LETTERS_META: PrepositionLetterMeta[] = {json.dumps(letters_meta, ensure_ascii=False, indent=2)};

export const PREPOSITIONS_SETS_META: PrepositionSetMeta[] = {json.dumps(all_sets_meta, ensure_ascii=False, indent=2)};
"""
    with open(OUT_META, "w", encoding="utf-8") as f:
        f.write(ts_content)

    print(
        f"Built {len(final_entries)} entries across {len(all_sets_meta)} sets and {len(letters_meta)} letter groups."
    )


if __name__ == "__main__":
    main()
