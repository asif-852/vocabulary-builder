import glob
import hashlib
import json
import os
import re
import sys
from collections import Counter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from somarthok_data import BUCKETS
from somarthok_mcqs import SOMARTHOK_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
DATA_JSON = os.path.join(ROOT, "src", "data", "somarthok.json")
META_TS = os.path.join(ROOT, "src", "data", "somarthokMeta.ts")

# SHA-256 hashes of lowercased internal source tokens so the validator checks
# for leaks without embedding confidential names in tracked files.
FORBIDDEN_TOKEN_HASHES = {
    "027a72dfaabe749107e3ed0a0dd249f3c35853364282f445879a3f8240fed182",
    "158a323a7ba44870f23d96f1516dd70aa48e9a72db4ebb026b0a89e212a208ab",
    "3660e7f88df785bac2f4ca024efe72d037c91d3581c4a0c692b17f1a5a38714b",
    "9a60ebd313770845fb87850a71165ce276ba31fb04d8ae4d949771d868064408",
    "e20b53edc3e61e7f9ddb34544e1255401a30570868c0f89d52d53a58cb416c3e",
    "ece135bb15fe0a402797e19ddc2d3edfb22c97b02df0f8058032a5663504cbc7",
    "fdb5c6a53ab038da75cee61f296dd0c5459d6b89acd211a13acdaea82056a1c8",
    "fe95d2f94697e6103d9424d65cddd613e86c6971f7b9043550e21bf56d314ed6",
}

EXAM_TAG_PATTERNS = [
    r"(?<![\u0980-\u09FF])বিসিএস(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])প্রাথমিক\s*(?:শিক্ষক|বিদ্যালয়|সহকারী)",
    r"(?<![\u0980-\u09FF])নিবন্ধন(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])জাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])রাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])চবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])ঢাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])ব্যাংক(?![\u0980-\u09FF])",
    r"উ\.\s*\[",
    r"\[\s*[০-৯]{2}",
    r"\bBCS\b",
    r"\bPSC\b",
    r"\bNTRCA\b",
    r"ব্যাখ্যা:",
]

DECOMPOSED_PATTERNS = [
    ("\u09a1\u09bc", "decomposed rra (U+09A1 U+09BC)"),
    ("\u09a2\u09bc", "decomposed rha (U+09A2 U+09BC)"),
    ("\u09af\u09bc", "decomposed yya (U+09AF U+09BC)"),
    ("\u09c7\u09be", "decomposed o-kar"),
    ("\u09c7\u09d7", "decomposed au-kar"),
]

FORBIDDEN_OPTION_PHRASES = (
    "কোনোটিই নয়",
    "কোনটিই নয়",
    "কোনটি নয়",
    "সবগুলো",
    "সব কয়টি",
    "সবকয়টি",
    "সবকটি",
    "সব কটি",
    "ওপরের সবগুলো",
    "উপরের সবগুলো",
    "ক ও খ",
    "খ ও গ",
    "গ ও ঘ",
    "উভয়ই",
)

REGISTER_TAG_PATTERNS = (
    "(ফারসি)",
    "(আরবি)",
    "(পদ্যে)",
    "(সিংহলী)",
    "(কবিতায়)",
    "(অন্য অর্থ",
)


def split_head_tokens(head: str) -> set[str]:
    return {t.strip() for t in head.split("/") if t.strip()}


def main():
    errors: list[str] = []

    if not os.path.exists(DATA_JSON):
        raise FileNotFoundError(DATA_JSON)
    if not os.path.exists(META_TS):
        raise FileNotFoundError(META_TS)

    with open(DATA_JSON, encoding="utf-8") as f:
        data = json.load(f)

    with open(META_TS, encoding="utf-8") as f:
        meta_raw = f.read()

    # 1. Source hygiene, em dash, decomposed nukta, and exam-tag checks
    raw_json_text = json.dumps(data, ensure_ascii=False)
    check_texts: list[tuple[str, str]] = [
        ("somarthok.json", raw_json_text),
        ("somarthokMeta.ts", meta_raw),
        (
            "build_somarthok_catalog.py",
            open(os.path.join(SCRIPT_DIR, "build_somarthok_catalog.py"), encoding="utf-8").read(),
        ),
    ]
    for folder in ("somarthok_data", "somarthok_mcqs"):
        for script_path in sorted(glob.glob(os.path.join(SCRIPT_DIR, folder, "*.py"))):
            with open(script_path, encoding="utf-8") as sf:
                check_texts.append((os.path.relpath(script_path, ROOT), sf.read()))

    for label, text in check_texts:
        if "\u2014" in text:
            errors.append(f"{label}: contains forbidden em dash U+2014")
        for seq, desc in DECOMPOSED_PATTERNS:
            if seq in text:
                errors.append(f"{label}: contains {desc}")
        lower_t = text.lower()
        if re.search(r"\.p" + "df", lower_t):
            errors.append(f"{label}: contains forbidden document extension")
        for tok in re.findall(r"[a-z]{4,}", lower_t):
            if hashlib.sha256(tok.encode("utf-8")).hexdigest() in FORBIDDEN_TOKEN_HASHES:
                errors.append(f"{label}: contains forbidden confidential token")
        if label.endswith(".py") or label == "somarthok.json":
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # 2. Catalog vs MCQ key coverage
    catalog_words = [item["word"] for b in BUCKETS for item in b["entries"]]
    catalog_key_set = set(catalog_words)
    mcq_key_set = set(SOMARTHOK_MCQS)
    if len(catalog_words) != len(catalog_key_set):
        errors.append("Duplicate headwords inside BUCKETS")
    missing_mcqs = catalog_key_set - mcq_key_set
    extra_mcqs = mcq_key_set - catalog_key_set
    if missing_mcqs:
        errors.append(f"Headwords missing MCQs ({len(missing_mcqs)}): {sorted(missing_mcqs)[:15]!r}")
    if extra_mcqs:
        errors.append(f"MCQ keys not in BUCKETS ({len(extra_mcqs)}): {sorted(extra_mcqs)[:15]!r}")

    seen_words: set[str] = set()
    seen_stems: dict[str, str] = {}
    correct_idx_counts: Counter[int] = Counter()
    total_mcqs = 0

    for i, entry in enumerate(data, start=1):
        expected_id = f"somarthok-{i:04d}"
        if entry.get("id") != expected_id:
            errors.append(f"Row {i}: id={entry.get('id')!r}, expected {expected_id!r}")
        if entry.get("source") != "somarthok":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        w = (entry.get("word") or "").strip()
        if not w:
            errors.append(f"{expected_id}: empty headword")
        if w in seen_words:
            errors.append(f"{expected_id}: duplicate headword {w!r}")
        seen_words.add(w)

        sg = entry.get("synonymGroup")
        if not isinstance(sg, dict):
            errors.append(f"{expected_id}: missing synonymGroup")
            continue

        items = sg.get("items")
        if not isinstance(items, list) or len(items) < 2:
            errors.append(f"{expected_id} ({w}): synonymGroup.items must have >= 2 chips")
            continue

        head_toks = split_head_tokens(w)
        seen_chips: set[str] = set()
        for ci in items:
            cw = (ci.get("word") or "").strip()
            ch = ci.get("hint")
            if not cw:
                errors.append(f"{expected_id} ({w}): empty chip word")
                continue
            if cw in seen_chips:
                errors.append(f"{expected_id} ({w}): duplicate chip {cw!r}")
            seen_chips.add(cw)
            if cw in head_toks or cw == w:
                errors.append(f"{expected_id} ({w}): headword repeated in chip {cw!r}")
            for tag in REGISTER_TAG_PATTERNS:
                if tag in cw:
                    errors.append(f"{expected_id} ({w}): inline tag {tag!r} in chip {cw!r}")
            if not isinstance(ch, str):
                errors.append(f"{expected_id} ({w}): missing hint string on {cw!r}")
            else:
                if ch == cw:
                    errors.append(f"{expected_id} ({w}): hint leaks full chip {cw!r}")
                if ch.endswith("\u09CD"):
                    errors.append(f"{expected_id} ({w}): hint {ch!r} ends with virama on {cw!r}")
                if ch and not cw.startswith(ch):
                    errors.append(f"{expected_id} ({w}): hint {ch!r} is not prefix of {cw!r}")

        if entry.get("synonyms") != [ci["word"] for ci in items]:
            errors.append(f"{expected_id} ({w}): synonyms array out of sync with synonymGroup.items")

        trap = sg.get("trap")
        if "trap" in sg and not (isinstance(trap, str) and trap.strip()):
            errors.append(f"{expected_id} ({w}): empty trap field (should omit)")

        # Check MCQs
        sc_list = entry.get("sentenceCompletions")
        raw_mcqs = SOMARTHOK_MCQS.get(w, [])
        if not isinstance(sc_list, list) or not (1 <= len(sc_list) <= 3):
            errors.append(f"{expected_id} ({w}): sentenceCompletions must have 1..3 MCQs")
            continue
        if len(items) >= 15 and len(sc_list) < 3:
            errors.append(f"{expected_id} ({w}): mega entry ({len(items)} chips) must have 3 MCQs")
        elif 8 <= len(items) <= 14 and len(sc_list) < 2:
            errors.append(f"{expected_id} ({w}): medium entry ({len(items)} chips) must have >= 2 MCQs")
        if len(sc_list) != len(raw_mcqs):
            errors.append(f"{expected_id} ({w}): built MCQ count mismatch vs source")
            continue

        cluster = head_toks | seen_chips | {w}

        for q_idx, (sc, raw) in enumerate(zip(sc_list, raw_mcqs)):
            total_mcqs += 1
            stem = (sc.get("sentenceWithBlank") or "").strip()
            opts = sc.get("options")
            c_idx = sc.get("correctIndex")
            kind = raw.get("kind")

            if not stem:
                errors.append(f"{expected_id} Q{q_idx+1}: empty stem")
            elif stem in seen_stems:
                errors.append(f"{expected_id} Q{q_idx+1}: duplicate stem (also in {seen_stems[stem]}): {stem!r}")
            else:
                seen_stems[stem] = expected_id

            if not isinstance(opts, list) or len(opts) != 4:
                errors.append(f"{expected_id} Q{q_idx+1}: options must have length 4")
                continue

            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id} Q{q_idx+1}: options must be 4 unique strings: {opts!r}")
                continue

            for o in trimmed:
                if len(o) > 65:
                    errors.append(f"{expected_id} Q{q_idx+1}: overly long option: {o!r}")
                for bad_p in FORBIDDEN_OPTION_PHRASES:
                    if bad_p in o:
                        errors.append(f"{expected_id} Q{q_idx+1}: forbidden meta option {o!r}")

            if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
                errors.append(f"{expected_id} Q{q_idx+1}: invalid correctIndex {c_idx!r}")
                continue

            correct_idx_counts[c_idx] += 1
            corr = trimmed[c_idx]
            distractors = [trimmed[k] for k in range(4) if k != c_idx]

            if kind == "direct":
                if corr not in cluster:
                    errors.append(f"{expected_id} Q{q_idx+1} ({w}) [direct]: answer {corr!r} not in cluster")
                for d in distractors:
                    if d in cluster:
                        errors.append(f"{expected_id} Q{q_idx+1} ({w}) [direct]: distractor {d!r} is in cluster")
            elif kind == "negative":
                if corr in cluster:
                    errors.append(f"{expected_id} Q{q_idx+1} ({w}) [negative]: answer {corr!r} IS in cluster")
                for d in distractors:
                    if d not in cluster:
                        errors.append(f"{expected_id} Q{q_idx+1} ({w}) [negative]: distractor {d!r} NOT in cluster")
            elif kind == "reverse":
                if not any(tok in stem for tok in cluster):
                    errors.append(f"{expected_id} Q{q_idx+1} ({w}) [reverse]: stem missing cluster token: {stem!r}")
                if corr not in cluster:
                    errors.append(f"{expected_id} Q{q_idx+1} ({w}) [reverse]: answer {corr!r} not in cluster")
                for d in distractors:
                    if d in cluster:
                        errors.append(f"{expected_id} Q{q_idx+1} ({w}) [reverse]: distractor {d!r} is in cluster")
            else:
                errors.append(f"{expected_id} Q{q_idx+1} ({w}): invalid kind {kind!r}")

    # 3. Balance check on correctIndex
    for k in range(4):
        pct = (correct_idx_counts[k] / total_mcqs * 100) if total_mcqs else 0
        if not (18.0 <= pct <= 32.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total_mcqs} ({pct:.1f}%)")

    # 4. Meta parity check
    total = len(data)
    m_total = re.search(r"export const SOMARTHOK_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta SOMARTHOK_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const SOMARTHOK_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta SOMARTHOK_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match somarthok.json IDs")
        meta_q_sum = sum(s["questionCount"] for s in sets_meta)
        if meta_q_sum != total_mcqs:
            errors.append(f"Meta questionCount sum ({meta_q_sum}) != {total_mcqs}")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:60]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    print(
        f"VALIDATION PASSED: {total} entries, {total_mcqs} MCQs, 0 errors, "
        f"correctIndex distribution = {{{dist_str}}}"
    )


if __name__ == "__main__":
    main()
