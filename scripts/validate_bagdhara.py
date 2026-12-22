import glob
import hashlib
import json
import math
import os
import re
import sys
from collections import Counter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from bagdhara_catalog_data import BUCKETS
from bagdhara_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
DATA_JSON = os.path.join(ROOT, "src", "data", "bagdhara.json")
META_TS = os.path.join(ROOT, "src", "data", "bagdharaMeta.ts")
CANONICAL_IDS_JSON = os.path.join(SCRIPT_DIR, "bagdhara_canonical_ids.json")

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


def main() -> None:
    errors: list[str] = []

    if not os.path.exists(DATA_JSON):
        raise FileNotFoundError(DATA_JSON)
    if not os.path.exists(META_TS):
        raise FileNotFoundError(META_TS)

    with open(DATA_JSON, encoding="utf-8") as f:
        data = json.load(f)

    with open(META_TS, encoding="utf-8") as f:
        meta_raw = f.read()

    # 1. Source hygiene, em dash, decomposed nukta, literal escapes, and exam-tag checks
    raw_json_text = json.dumps(data, ensure_ascii=False)
    check_texts: list[tuple[str, str]] = [
        ("bagdhara.json", raw_json_text),
        ("bagdharaMeta.ts", meta_raw),
        (
            "build_bagdhara_catalog.py",
            open(os.path.join(SCRIPT_DIR, "build_bagdhara_catalog.py"), encoding="utf-8").read(),
        ),
        (
            "bagdhara_catalog_data.py",
            open(os.path.join(SCRIPT_DIR, "bagdhara_catalog_data.py"), encoding="utf-8").read(),
        ),
    ]
    if os.path.exists(CANONICAL_IDS_JSON):
        check_texts.append(
            (
                "bagdhara_canonical_ids.json",
                open(CANONICAL_IDS_JSON, encoding="utf-8").read(),
            )
        )
    for script_path in sorted(glob.glob(os.path.join(SCRIPT_DIR, "bagdhara_mcqs", "*.py"))):
        with open(script_path, encoding="utf-8") as sf:
            check_texts.append((os.path.relpath(script_path, ROOT), sf.read()))

    for label, text in check_texts:
        if "\u2014" in text:
            errors.append(f"{label}: contains forbidden em dash U+2014")
        if re.search(r"\\u[0-9a-fA-F]{4}", text):
            errors.append(f"{label}: contains literal \\uXXXX escape")
        for seq, desc in DECOMPOSED_PATTERNS:
            if seq in text:
                errors.append(f"{label}: contains {desc}")
        lower_t = text.lower()
        if re.search(r"\.p" + "df", lower_t):
            errors.append(f"{label}: contains forbidden document extension")
        for tok in re.findall(r"[a-z]{4,}", lower_t):
            if hashlib.sha256(tok.encode("utf-8")).hexdigest() in FORBIDDEN_TOKEN_HASHES:
                errors.append(f"{label}: contains forbidden confidential token")
        if label.endswith(".py") or label == "bagdhara.json":
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # 2. Curated MCQ coverage & disjointness checks
    prev_keys = set(PREVIOUS_EXAM_MCQS)
    auth_keys = set(AUTHORED_MCQS)
    if prev_keys & auth_keys:
        errors.append(f"PREVIOUS_EXAM_MCQS & AUTHORED_MCQS overlap: {sorted(prev_keys & auth_keys)[:10]!r}")

    catalog_words = {
        w
        for b in BUCKETS
        for tier_list in b["tiers"].values()
        for (w, _, _) in tier_list
    }
    missing_curated = catalog_words - (prev_keys | auth_keys)
    extra_curated = (prev_keys | auth_keys) - catalog_words
    if missing_curated:
        errors.append(f"Catalog idioms missing from MCQs ({len(missing_curated)}): {sorted(missing_curated)[:15]!r}")
    if extra_curated:
        errors.append(f"Curated MCQ keys not in BUCKETS ({len(extra_curated)}): {sorted(extra_curated)[:15]!r}")

    # 3. Bucket & tier completeness
    for b in BUCKETS:
        for t in (1, 2, 3):
            if not b["tiers"].get(t):
                errors.append(f"Bucket {b['bucketId']} missing Tier {t} entries")

    # 4. Entry & MCQ structural validation (with canonical ID persistence)
    canon_ids: dict[str, str] = {}
    if not os.path.exists(CANONICAL_IDS_JSON):
        errors.append("Missing scripts/bagdhara_canonical_ids.json")
    else:
        with open(CANONICAL_IDS_JSON, encoding="utf-8") as f:
            canon_ids = json.load(f)
        if len(canon_ids) != len(data):
            errors.append(f"canonical_ids count {len(canon_ids)} != {len(data)}")

    seen_ids: set[str] = set()
    seen_words: set[str] = set()
    correct_idx_counts: Counter[int] = Counter()
    tier_counts: Counter[int] = Counter()

    for i, entry in enumerate(data, start=1):
        eid = entry.get("id") or ""
        w = (entry.get("word") or "").strip()
        if not re.match(r"^bagdhara-\d{4}$", eid):
            errors.append(f"Row {i}: invalid canonical id={eid!r}")
        if eid in seen_ids:
            errors.append(f"Row {i}: duplicate canonical id={eid!r}")
        seen_ids.add(eid)
        if canon_ids and canon_ids.get(w) != eid:
            errors.append(f"Row {i}: canonical id mismatch for {w!r}: {eid!r} vs {canon_ids.get(w)!r}")
        expected_id = eid
        if entry.get("source") != "bagdhara":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        m = (entry.get("meaningBn") or "").strip()
        me = (entry.get("meaningEn") or "").strip()
        tier = entry.get("tier")
        if not w or not m or me != m:
            errors.append(f"{expected_id}: empty field or meaningEn mismatch")
        if tier not in (1, 2, 3):
            errors.append(f"{expected_id}: invalid tier={tier!r}")
        else:
            tier_counts[tier] += 1
        if w in seen_words:
            errors.append(f"{expected_id}: duplicate word {w!r}")
        seen_words.add(w)

        exs = entry.get("examples")
        if not isinstance(exs, list) or not exs or not (exs[0].get("bn") or "").strip():
            errors.append(f"{expected_id}: missing Bengali usage example")
        else:
            ex_bn = exs[0]["bn"].strip()
            if ex_bn.startswith("(") and ex_bn.endswith(")"):
                errors.append(f"{expected_id}: example.bn has outer wrapping parentheses: {ex_bn!r}")

        sc = entry.get("sentenceCompletion")
        if not isinstance(sc, dict):
            errors.append(f"{expected_id}: missing sentenceCompletion")
            continue

        stem = (sc.get("sentenceWithBlank") or "").strip()
        opts = sc.get("options")
        c_idx = sc.get("correctIndex")

        if not stem or len(stem) < 6:
            errors.append(f"{expected_id}: invalid/empty MCQ stem: {stem!r}")

        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{expected_id}: options must have length 4")
        else:
            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id}: options must be 4 unique non-empty strings: {opts!r}")
            else:
                for o in trimmed:
                    for bad_p in FORBIDDEN_OPTION_PHRASES:
                        if bad_p in o:
                            errors.append(f"{expected_id}: forbidden meta option {o!r}")

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"{expected_id}: invalid correctIndex {c_idx!r}")
        else:
            correct_idx_counts[c_idx] += 1

    # Verify key Tier 1 entries
    by_word = {e["word"]: e for e in data}
    for req_w in ("সন্নিপাতের তৃষ্ণা", "নদীর পাড়ের গাছ"):
        if req_w not in by_word:
            errors.append(f"Missing required entry: {req_w!r}")
        elif by_word[req_w].get("tier") != 1:
            errors.append(f"Required Tier 1 entry {req_w!r} has tier={by_word[req_w].get('tier')}")

    # 5. Balance check on correctIndex
    total = len(data)
    for k in range(4):
        pct = (correct_idx_counts[k] / total * 100) if total else 0
        if not (20.0 <= pct <= 30.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total} ({pct:.1f}%)")

    # 6. Meta parity check
    m_total = re.search(r"export const BAGDHARA_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta BAGDHARA_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const BAGDHARA_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta BAGDHARA_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match bagdhara.json IDs")
        for s in sets_meta:
            if s.get("cardCount") != math.ceil(s["wordCount"] / 5):
                errors.append(f"Set {s['setNumber']}: cardCount mismatch")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:50]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    tier_str = ", ".join(f"T{t}:{tier_counts[t]}" for t in (1, 2, 3))
    print(f"VALIDATION PASSED: {total} entries, 0 errors, tiers = {{{tier_str}}}, correctIndex = {{{dist_str}}}")


if __name__ == "__main__":
    main()
