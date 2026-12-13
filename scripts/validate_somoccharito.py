import hashlib
import json
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JSON = os.path.join(ROOT, "src", "data", "somoccharito.json")
META_TS = os.path.join(ROOT, "src", "data", "somoccharitoMeta.ts")

# Combining / dependent Bengali codepoints that must never begin a split segment
DEPENDENT_LEADING = set(
    [
        "\u0981",  # candrabindu
        "\u0982",  # anusvara
        "\u0983",  # visarga
        "\u09BC",  # nukta
        "\u09D7",  # au length mark
        "\u200C",
        "\u200D",
    ]
    + [chr(c) for c in range(0x09BE, 0x09CE)]  # vowel signs + virama
)

# SHA-256 hashes of lowercased internal source tokens so the validator checks
# for leaks without embedding confidential names in tracked files.
FORBIDDEN_TOKEN_HASHES = {
    "9a60ebd313770845fb87850a71165ce276ba31fb04d8ae4d949771d868064408",
    "ece135bb15fe0a402797e19ddc2d3edfb22c97b02df0f8058032a5663504cbc7",
    "fe95d2f94697e6103d9424d65cddd613e86c6971f7b9043550e21bf56d314ed6",
    "027a72dfaabe749107e3ed0a0dd249f3c35853364282f445879a3f8240fed182",
}

EXAM_TAG_PATTERNS = [
    r"বিসিএস",
    r"প্রাথমিক",
    r"নিবন্ধন",
    r"জাবি",
    r"রাবি",
    r"চবি",
    r"ঢাবি",
    r"ব্যাংক",
    r"উ\.\s*\[",
    r"\[\s*[০-৯]{2}",
]


def check_grapheme_parts(word: str, parts: list[str], ctx: str, errors: list[str]) -> None:
    if not isinstance(parts, list) or len(parts) != 3:
        errors.append(f"{ctx}: parts must be length-3 list")
        return
    if "".join(parts) != word:
        errors.append(f"{ctx}: ''.join(parts) != {word!r} (got {''.join(parts)!r})")
        return

    before, diff, after = parts
    for seg_name, seg in [("diff", diff), ("after", after)]:
        if seg and seg[0] in DEPENDENT_LEADING:
            errors.append(f"{ctx}: {seg_name} ({seg!r}) starts with combining mark U+{ord(seg[0]):04X}")

    if before and before[-1] == "\u09CD":
        errors.append(f"{ctx}: before ({before!r}) ends with virama")
    if diff and after and diff[-1] == "\u09CD":
        errors.append(f"{ctx}: diff ({diff!r}) ends with virama before non-empty after ({after!r})")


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

    # Source hygiene and em dash checks
    raw_json_text = json.dumps(data, ensure_ascii=False)
    for label, text in [("somoccharito.json", raw_json_text), ("somoccharitoMeta.ts", meta_raw)]:
        if "\u2014" in text:
            errors.append(f"{label}: contains forbidden em dash U+2014")
        lower_t = text.lower()
        if re.search(r"\.p" + "df", lower_t):
            errors.append(f"{label}: contains forbidden document extension")
        for tok in re.findall(r"[a-z]{4,}", lower_t):
            if hashlib.sha256(tok.encode("utf-8")).hexdigest() in FORBIDDEN_TOKEN_HASHES:
                errors.append(f"{label}: contains forbidden confidential token")

    seen_pairs: set[tuple[str, str]] = set()
    correct_idx_counts: Counter[int] = Counter()

    for i, entry in enumerate(data, start=1):
        expected_id = f"somoccharito-{i:04d}"
        if entry.get("id") != expected_id:
            errors.append(f"Row {i}: id={entry.get('id')!r}, expected {expected_id!r}")
        if entry.get("source") != "somoccharito":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        cp = entry.get("confusablePair")
        if not isinstance(cp, dict):
            errors.append(f"{expected_id}: missing confusablePair")
            continue

        first = cp.get("first") or {}
        second = cp.get("second") or {}
        w1 = (first.get("word") or "").strip()
        m1 = (first.get("meaningBn") or "").strip()
        w2 = (second.get("word") or "").strip()
        m2 = (second.get("meaningBn") or "").strip()

        if not w1 or not w2 or not m1 or not m2:
            errors.append(f"{expected_id}: empty twin word or meaning")
        if w1 == w2:
            errors.append(f"{expected_id}: twin words are identical ({w1!r})")
        if (w1, w2) in seen_pairs:
            errors.append(f"{expected_id}: duplicate pair ({w1!r}, {w2!r})")
        seen_pairs.add((w1, w2))

        check_grapheme_parts(w1, first.get("parts"), f"{expected_id}.first", errors)
        check_grapheme_parts(w2, second.get("parts"), f"{expected_id}.second", errors)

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
            if w1 not in stem or w2 not in stem:
                errors.append(
                    f"{expected_id}: stem must contrast both twins ({w1!r}, {w2!r}): {stem!r}"
                )
            for forbidden_meta in ("মিল কোথায়", "তফাৎ কোন ক্ষেত্রে"):
                if forbidden_meta in stem:
                    errors.append(
                        f"{expected_id}: meta-trivia stem not allowed ({forbidden_meta!r}): {stem!r}"
                    )
        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{expected_id}: options must have length 4")
        else:
            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id}: options must be 4 unique non-empty strings: {opts!r}")

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"{expected_id}: invalid correctIndex {c_idx!r}")
        else:
            correct_idx_counts[c_idx] += 1

        combined_q = stem + " " + " ".join(opts or [])
        for pat in EXAM_TAG_PATTERNS:
            if re.search(pat, combined_q):
                errors.append(f"{expected_id}: exam tag leak matching {pat!r} in {combined_q!r}")

    # Balance check on correctIndex
    total = len(data)
    for k in range(4):
        pct = (correct_idx_counts[k] / total * 100) if total else 0
        if not (18.0 <= pct <= 32.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total} ({pct:.1f}%)")

    # Meta parity check
    m_total = re.search(r"export const SOMOCCHARITO_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta SOMOCCHARITO_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const SOMOCCHARITO_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta SOMOCCHARITO_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match somoccharito.json IDs")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:30]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    print(f"VALIDATION PASSED: {total} entries, 0 errors, correctIndex distribution = {{{dist_str}}}")


if __name__ == "__main__":
    main()
