import hashlib
import json
import os
import re
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from somarthok_data import BUCKETS
from somarthok_mcqs import SOMARTHOK_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
OUT_JSON = os.path.join(ROOT, "src", "data", "somarthok.json")
OUT_META = os.path.join(ROOT, "src", "data", "somarthokMeta.ts")

LEADING_AKSHARA_RE = re.compile(
    r"^(?:[\u0985-\u0994\u09CE]\u0981?"
    r"|[\u0995-\u09B9\u09DC\u09DD\u09DF]\u09BC?"
    r"(?:\u09CD[\u0995-\u09B9\u09DC\u09DD\u09DF]\u09BC?)*"
    r"[\u09BE-\u09CC\u09D7]*\u0981?)"
)


def compute_first_akshar_hint(word: str) -> str:
    """Extract the grapheme-safe leading akshara without leaking the full chip."""
    w = word.strip()
    if not w:
        return ""
    m = LEADING_AKSHARA_RE.match(w)
    hint = m.group(0) if m else w[0]
    if hint == w:
        return w[0] if len(w) > 1 else ""
    return hint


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


def build_mcqs(entry_id: str, word: str) -> list[dict]:
    if word not in SOMARTHOK_MCQS:
        raise KeyError(f"{entry_id}: missing curated MCQs for word {word!r}")
    raw_list = SOMARTHOK_MCQS[word]
    out: list[dict] = []
    for q_idx, raw in enumerate(raw_list):
        opts, c_idx = shuffle_options_deterministic(
            raw["options"], raw["correctIndex"], f"{entry_id}|q{q_idx}|{raw['stem']}"
        )
        out.append(
            {
                "sentenceWithBlank": raw["stem"],
                "options": opts,
                "correctIndex": c_idx,
            }
        )
    return out


def main():
    final_entries: list[dict] = []
    buckets_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1
    total_mcqs = 0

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
            set_question_count = 0

            for item in chunk:
                entry_id = f"somarthok-{global_index:04d}"
                headword = item["word"].strip()
                core_syns = [s.strip() for s in item.get("core", []) if s.strip()]
                other_syns = [s.strip() for s in item.get("other", []) if s.strip()]
                trap = (item.get("trap") or "").strip()

                chip_items: list[dict] = []
                for s in core_syns:
                    chip_items.append(
                        {
                            "word": s,
                            "hint": compute_first_akshar_hint(s),
                            "core": True,
                        }
                    )
                for s in other_syns:
                    chip_items.append(
                        {
                            "word": s,
                            "hint": compute_first_akshar_hint(s),
                        }
                    )

                all_synonyms = [ci["word"] for ci in chip_items]
                preview = ", ".join(all_synonyms[:4])

                syn_group: dict = {"items": chip_items}
                if trap:
                    syn_group["trap"] = trap

                mcqs = build_mcqs(entry_id, headword)
                set_question_count += len(mcqs)
                total_mcqs += len(mcqs)

                entry = {
                    "id": entry_id,
                    "source": "somarthok",
                    "setNumber": global_set,
                    "indexInSource": global_index,
                    "word": headword,
                    "bucketId": bucket["bucketId"],
                    "bucketSetNumber": bucket_set_idx,
                    "meaningBn": preview,
                    "meaningEn": preview,
                    "synonyms": all_synonyms,
                    "examples": [],
                    "synonymGroup": syn_group,
                    "sentenceCompletions": mcqs,
                }
                final_entries.append(entry)
                word_ids.append(entry_id)
                global_index += 1

            end_idx = global_index - 1
            set_meta = {
                "setNumber": global_set,
                "bucketId": bucket["bucketId"],
                "bucketSetNumber": bucket_set_idx,
                "wordCount": len(word_ids),
                "questionCount": set_question_count,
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
        "// Auto-generated by scripts/build_somarthok_catalog.py. Do not edit by hand.",
        "",
        "export interface SomarthokSetMeta {",
        "  setNumber: number;",
        "  bucketId: string;",
        "  bucketSetNumber: number;",
        "  wordCount: number;",
        "  questionCount: number;",
        "  startWordIndex: number;",
        "  endWordIndex: number;",
        "  wordIds: string[];",
        "}",
        "",
        "export interface SomarthokBucketMeta {",
        "  bucketId: string;",
        "  displayLabel: string;",
        "  shortRange: string;",
        "  order: number;",
        "  totalWords: number;",
        "  totalSets: number;",
        "  sets: SomarthokSetMeta[];",
        "}",
        "",
        f"export const SOMARTHOK_TOTAL_WORDS = {len(final_entries)};",
        "",
        "export const SOMARTHOK_BUCKETS_META: SomarthokBucketMeta[] = "
        + json.dumps(buckets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
        "export const SOMARTHOK_SETS_META: SomarthokSetMeta[] = "
        + json.dumps(all_sets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
    ]

    with open(OUT_META, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(meta_lines))

    print(
        f"Built {len(final_entries)} somarthok entries ({total_mcqs} MCQs) across "
        f"{len(buckets_meta)} buckets and {len(all_sets_meta)} sets."
    )


if __name__ == "__main__":
    main()
