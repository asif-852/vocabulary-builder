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

from biporit_catalog_data import BUCKETS
from biporit_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
DATA_JSON = os.path.join(ROOT, "src", "data", "biporit.json")
META_TS = os.path.join(ROOT, "src", "data", "biporitMeta.ts")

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

# Contextual/orthographic exam stems matching canonical headwords
STEM_VARIANT_MAP = {
    "অপাঙ্ক্তেয়": "অপাংক্তেয়",
    "অহ্": "অহঃ",
    "অহঃ / দিন": "অহ্",
    "ক্ষীয়মাণ": "ক্ষীয়মান",
    "সুরভি": "সুরভী",
}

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


def split_tokens(s: str) -> list[str]:
    return [t.strip() for t in s.split("/") if t.strip()]


def answer_matches_right(right_str: str, ans_opt: str) -> bool:
    rtoks = split_tokens(right_str)
    if ans_opt in rtoks:
        return True
    for rt in rtoks:
        if rt in ans_opt or ans_opt in rt:
            return True
    # Allow minor historical sandhi/orthography pair in exam key (e.g. পৃথগন্ন vs পৃথগান্ন)
    if ans_opt == "পৃথগন্ন" and "পৃথগান্ন" in rtoks:
        return True
    return False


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
        ("biporit.json", raw_json_text),
        ("biporitMeta.ts", meta_raw),
        (
            "build_biporit_catalog.py",
            open(os.path.join(SCRIPT_DIR, "build_biporit_catalog.py"), encoding="utf-8").read(),
        ),
        (
            "biporit_catalog_data.py",
            open(os.path.join(SCRIPT_DIR, "biporit_catalog_data.py"), encoding="utf-8").read(),
        ),
    ]
    for script_path in sorted(glob.glob(os.path.join(SCRIPT_DIR, "biporit_mcqs", "*.py"))):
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
        if label.endswith(".py") or label == "biporit.json":
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # 2. Curated MCQ coverage & disjointness checks
    prev_keys = set(PREVIOUS_EXAM_MCQS)
    auth_keys = set(AUTHORED_MCQS)
    if prev_keys & auth_keys:
        errors.append(f"PREVIOUS_EXAM_MCQS & AUTHORED_MCQS overlap: {sorted(prev_keys & auth_keys)[:10]!r}")

    catalog_keys = {left for b in BUCKETS for (left, _, _, _) in b["entries"]}
    missing_curated = catalog_keys - (prev_keys | auth_keys)
    extra_curated = (prev_keys | auth_keys) - catalog_keys
    if missing_curated:
        errors.append(f"Catalog words missing from curated MCQs ({len(missing_curated)}): {sorted(missing_curated)[:15]!r}")
    if extra_curated:
        errors.append(f"Curated MCQ keys not in BUCKETS ({len(extra_curated)}): {sorted(extra_curated)[:15]!r}")

    seen_words: set[str] = set()
    right_map: dict[str, set[str]] = {}
    correct_idx_counts: Counter[int] = Counter()

    for i, entry in enumerate(data, start=1):
        expected_id = f"biporit-{i:04d}"
        if entry.get("id") != expected_id:
            errors.append(f"Row {i}: id={entry.get('id')!r}, expected {expected_id!r}")
        if entry.get("source") != "biporit":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        w = (entry.get("word") or "").strip()
        m = (entry.get("meaningBn") or "").strip()
        ap = entry.get("antonymPair")
        if not w or not m:
            errors.append(f"{expected_id}: empty word or meaningBn")
        if not isinstance(ap, dict):
            errors.append(f"{expected_id}: missing antonymPair")
        else:
            left = (ap.get("left") or "").strip()
            right = (ap.get("right") or "").strip()
            if left != w or right != m or left == right:
                errors.append(f"{expected_id}: antonymPair mismatch left={left!r}, right={right!r}")
            for gkey in ("leftGloss", "rightGloss"):
                if gkey in ap and not (isinstance(ap[gkey], str) and ap[gkey].strip()):
                    errors.append(f"{expected_id}: empty/non-string optional {gkey} (should omit when empty)")

        if w in seen_words:
            errors.append(f"{expected_id}: duplicate word {w!r}")
        seen_words.add(w)
        right_map[w] = set(split_tokens(m))

        sc = entry.get("sentenceCompletion")
        if not isinstance(sc, dict):
            errors.append(f"{expected_id}: missing sentenceCompletion")
            continue

        stem = (sc.get("sentenceWithBlank") or "").strip()
        opts = sc.get("options")
        c_idx = sc.get("correctIndex")

        if not stem:
            errors.append(f"{expected_id}: empty MCQ stem")
        else:
            head_variants = [w, re.sub(r"\s*\([^)]*\)", "", w).strip()] + split_tokens(w)
            if w in STEM_VARIANT_MAP:
                head_variants.append(STEM_VARIANT_MAP[w])
            if not any(hv in stem for hv in head_variants):
                errors.append(f"{expected_id}: stem missing headword {w!r}: {stem!r}")

        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{expected_id}: options must have length 4")
        else:
            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id}: options must be 4 unique non-empty strings: {opts!r}")
            else:
                for o in trimmed:
                    if len(o) > 65:
                        errors.append(f"{expected_id}: overly long MCQ option ({len(o)} chars): {o!r}")
                    for bad_p in FORBIDDEN_OPTION_PHRASES:
                        if bad_p in o:
                            errors.append(f"{expected_id}: forbidden meta option {o!r}")
                if w in trimmed or any(hv in trimmed for hv in split_tokens(w)):
                    errors.append(f"{expected_id}: headword {w!r} appears inside options: {trimmed!r}")

                if isinstance(c_idx, int) and 0 <= c_idx <= 3:
                    corr = trimmed[c_idx]
                    if not answer_matches_right(m, corr):
                        errors.append(
                            f"{expected_id} ({w}): MCQ correct={corr!r} does not align with right={m!r}"
                        )
                    rtoks = set(split_tokens(m))
                    for oi, o in enumerate(trimmed):
                        if oi != c_idx and o in rtoks:
                            errors.append(
                                f"{expected_id} ({w}): alternate valid antonym distractor {o!r} in {trimmed!r}"
                            )

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"{expected_id}: invalid correctIndex {c_idx!r}")
        else:
            correct_idx_counts[c_idx] += 1

    # 3. Zero reciprocal mirror pairs {A, B} & {B, A}
    for a, rset in right_map.items():
        for b in rset:
            if b in right_map and a in right_map[b]:
                errors.append(f"Reciprocal mirror pair still present: {a!r} <-> {b!r}")

    # 4. Balance check on correctIndex
    total = len(data)
    for k in range(4):
        pct = (correct_idx_counts[k] / total * 100) if total else 0
        if not (18.0 <= pct <= 32.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total} ({pct:.1f}%)")

    # 5. Meta parity check
    m_total = re.search(r"export const BIPORIT_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta BIPORIT_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const BIPORIT_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta BIPORIT_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match biporit.json IDs")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:50]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    print(f"VALIDATION PASSED: {total} entries, 0 errors, correctIndex distribution = {{{dist_str}}}")


if __name__ == "__main__":
    main()
