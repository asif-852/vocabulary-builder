import glob
import hashlib
import json
import os
import re
import sys
from collections import Counter, defaultdict

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_ekkothay_catalog import compute_set_card_count
from ekkothay_catalog_data import BUCKETS
from ekkothay_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
DATA_JSON = os.path.join(ROOT, "src", "data", "ekkothay.json")
META_TS = os.path.join(ROOT, "src", "data", "ekkothayMeta.ts")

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


def split_word_forms(word_str: str) -> list[str]:
    return [t.strip() for t in word_str.split("/") if t.strip()]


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
        ("ekkothay.json", raw_json_text),
        ("ekkothayMeta.ts", meta_raw),
        (
            "build_ekkothay_catalog.py",
            open(os.path.join(SCRIPT_DIR, "build_ekkothay_catalog.py"), encoding="utf-8").read(),
        ),
        (
            "ekkothay_catalog_data.py",
            open(os.path.join(SCRIPT_DIR, "ekkothay_catalog_data.py"), encoding="utf-8").read(),
        ),
    ]
    for script_path in sorted(glob.glob(os.path.join(SCRIPT_DIR, "ekkothay_mcqs", "*.py"))):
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
        if label.endswith(".py") or label == "ekkothay.json":
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # 2. Curated MCQ coverage & disjointness checks
    prev_keys = set(PREVIOUS_EXAM_MCQS)
    auth_keys = set(AUTHORED_MCQS)
    if prev_keys & auth_keys:
        errors.append(f"PREVIOUS_EXAM_MCQS & AUTHORED_MCQS overlap: {sorted(prev_keys & auth_keys)[:10]!r}")

    catalog_phrases = {ph for b in BUCKETS for (ph, _, _) in b["entries"]}
    missing_curated = catalog_phrases - (prev_keys | auth_keys)
    extra_curated = (prev_keys | auth_keys) - catalog_phrases
    if missing_curated:
        errors.append(f"Catalog phrases missing from curated MCQs ({len(missing_curated)}): {sorted(missing_curated)[:15]!r}")
    if extra_curated:
        errors.append(f"Curated MCQ keys not in BUCKETS ({len(extra_curated)}): {sorted(extra_curated)[:15]!r}")

    # 3. Bucket ordering & no-split-theme checks
    theme_sets: dict[str, set[int]] = defaultdict(set)
    set_entries_map: dict[int, list[dict]] = defaultdict(list)

    global_set = 0
    for b in BUCKETS:
        seen_bib = False
        offset = 0
        for sz in b["setSizes"]:
            global_set += 1
            chunk = b["entries"][offset : offset + sz]
            offset += sz
            for ph, cw, th in chunk:
                if th == "বিবিধ":
                    seen_bib = True
                else:
                    if seen_bib:
                        errors.append(f"Bucket {b['bucketId']}: non-bibidho theme {th!r} appears after bibidho")
                    theme_sets[th].add(global_set)

    for th, snums in theme_sets.items():
        if len(snums) > 1:
            errors.append(f"Theme {th!r} split across multiple sets: {sorted(snums)}")

    # 4. Entry & MCQ structural validation
    seen_phrases: set[str] = set()
    seen_words: set[str] = set()
    correct_idx_counts: Counter[int] = Counter()

    for i, entry in enumerate(data, start=1):
        expected_id = f"ekkothay-{i:04d}"
        if entry.get("id") != expected_id:
            errors.append(f"Row {i}: id={entry.get('id')!r}, expected {expected_id!r}")
        if entry.get("source") != "ekkothay":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        w = (entry.get("word") or "").strip()
        m = (entry.get("meaningBn") or "").strip()
        me = (entry.get("meaningEn") or "").strip()
        th = (entry.get("themeBn") or "").strip()
        if not w or not m or not th or me != m:
            errors.append(f"{expected_id}: empty field or meaningEn mismatch")
        if m in seen_phrases:
            errors.append(f"{expected_id}: duplicate meaningBn {m!r}")
        seen_phrases.add(m)
        if w in seen_words:
            errors.append(f"{expected_id}: duplicate word {w!r}")
        seen_words.add(w)

        set_entries_map[entry["setNumber"]].append(entry)

        sc = entry.get("sentenceCompletion")
        if not isinstance(sc, dict):
            errors.append(f"{expected_id}: missing sentenceCompletion")
            continue

        stem = (sc.get("sentenceWithBlank") or "").strip()
        opts = sc.get("options")
        c_idx = sc.get("correctIndex")
        forms = split_word_forms(w)

        if not stem:
            errors.append(f"{expected_id}: empty MCQ stem")
        else:
            for form in forms:
                if re.search(rf"(?<![\u0980-\u09FF]){re.escape(form)}(?![\u0980-\u09FF])", stem):
                    errors.append(f"{expected_id}: stem leaks target word {form!r}: {stem!r}")
            for bad_stem_pat in (
                r"(?:করুন|কর)\s*[:\-].*কোনটি\?",
                r"(?:বলা হয়|বলে|হবে|হলো|হয়)\s+কোনটি\?",
                r"কী\s+বলে\s+কোনটি\?",
                r"[-–]\s*$",
            ):
                if re.search(bad_stem_pat, stem):
                    errors.append(f"{expected_id}: awkward stem grammar matching {bad_stem_pat!r}: {stem!r}")

        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{expected_id}: options must have length 4")
        else:
            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id}: options must be 4 unique non-empty strings: {opts!r}")
            else:
                for o in trimmed:
                    if len(o) > 45:
                        errors.append(f"{expected_id}: overly long MCQ option ({len(o)} chars): {o!r}")
                    for bad_p in FORBIDDEN_OPTION_PHRASES:
                        if bad_p in o:
                            errors.append(f"{expected_id}: forbidden meta option {o!r}")

                if isinstance(c_idx, int) and 0 <= c_idx <= 3:
                    ans = trimmed[c_idx]
                    if ans not in forms:
                        errors.append(f"{expected_id} ({m}): correct option {ans!r} not in word forms {forms!r}")
                    for oi, o in enumerate(trimmed):
                        if oi != c_idx and o in forms:
                            errors.append(f"{expected_id} ({m}): alternate word form {o!r} used as distractor")

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"{expected_id}: invalid correctIndex {c_idx!r}")
        else:
            correct_idx_counts[c_idx] += 1

    # Contiguous non-bibidho theme check inside each set
    for snum, items in set_entries_map.items():
        seen_themes_in_set: set[str] = set()
        prev_t = None
        for it in items:
            t = it["themeBn"]
            if t != prev_t and t != "বিবিধ" and t in seen_themes_in_set:
                errors.append(f"Set {snum}: non-contiguous theme {t!r}")
            seen_themes_in_set.add(t)
            prev_t = t

    # 5. Balance check on correctIndex
    total = len(data)
    for k in range(4):
        pct = (correct_idx_counts[k] / total * 100) if total else 0
        if not (18.0 <= pct <= 32.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total} ({pct:.1f}%)")

    # 6. Meta parity check
    m_total = re.search(r"export const EKKOTHAY_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta EKKOTHAY_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const EKKOTHAY_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta EKKOTHAY_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match ekkothay.json IDs")
        for s in sets_meta:
            snum = s["setNumber"]
            expected_cc = compute_set_card_count(
                [(e["meaningBn"], e["word"], e["themeBn"]) for e in set_entries_map[snum]]
            )
            if s.get("cardCount") != expected_cc:
                errors.append(f"Set {snum}: meta cardCount={s.get('cardCount')} != computed {expected_cc}")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:50]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    print(f"VALIDATION PASSED: {total} entries, 0 errors, correctIndex distribution = {{{dist_str}}}")


if __name__ == "__main__":
    main()
