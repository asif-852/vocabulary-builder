#!/usr/bin/env python3
"""Validate One Word Substitution app dataset, catalog metadata, MCQs, and confidentiality."""

from __future__ import annotations

import glob
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENHANCED_JSON = ROOT / "scripts" / "one_word_enhanced.json"
CANONICAL_IDS_JSON = ROOT / "scripts" / "one_word_canonical_ids.json"
DATA_JSON = ROOT / "src" / "data" / "oneword.json"
META_TS = ROOT / "src" / "data" / "oneWordMeta.ts"
EXAM_MCQS_JSON = ROOT / "scripts" / "one_word_exam_mcqs.json"
CURATION_GLOB = str(ROOT / "scripts" / "one_word_curation" / "genre_*.json")

BIJOY_CHAR_RE = re.compile(r"[\u00C0-\u00FF‡†¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]")

FORBIDDEN_TAG_PATTERNS = [
    r"\b\d+(st|nd|rd|th)\s+BCS\b",
    r"\bBank-\d{2}\b",
    r"\b(DU|RU|CU|JU|JnU|BRUR|BSMRSTU|NSTU|JKKNIU|IU|BU)\s*\([A-Z0-9-]+\)",
    r"\bAns\s*:",
    re.compile("".join(["C", "am", "Sca", "nner"])),
    re.compile("".join(["M", "aster", r"\s+", "Eng", "lish"]), re.I),
]


def has_outer_wrapping_parens(text: str) -> bool:
    if not (text.startswith("(") and text.endswith(")")):
        return False
    depth = 0
    for idx, ch in enumerate(text):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return idx == len(text) - 1
    return False


def scan_confidentiality(text: str, label: str, errors: list[str]) -> None:
    for pat in FORBIDDEN_TAG_PATTERNS:
        m = re.search(pat, text) if isinstance(pat, str) else pat.search(text)
        if m:
            errors.append(f"Confidentiality / exam-tag leak in {label}: matched {m.group(0)!r}")


def main() -> None:
    with open(ENHANCED_JSON, encoding="utf-8") as f:
        enh = json.load(f)
    with open(DATA_JSON, encoding="utf-8") as f:
        data = json.load(f)
    meta_text = META_TS.read_text(encoding="utf-8")

    errors: list[str] = []
    warnings: list[str] = []

    std_groups = [g for g in enh["groups"] if g["order"] <= 16]
    expected_total = sum(len(g["entries"]) for g in std_groups)
    if expected_total != 1496:
        errors.append(f"Expected 1496 source standard entries, found {expected_total}")
    if len(data) != expected_total:
        errors.append(f"Total entries {len(data)} != {expected_total}")

    canon_ids: dict[str, str] = {}
    if not CANONICAL_IDS_JSON.exists():
        errors.append("Missing scripts/one_word_canonical_ids.json")
    else:
        canon_ids = json.loads(CANONICAL_IDS_JSON.read_text(encoding="utf-8"))
        if len(canon_ids) != expected_total:
            errors.append(f"canonical_ids count {len(canon_ids)} != {expected_total}")

    expected_ids = {f"oneword-{i:04d}" for i in range(1, expected_total + 1)}
    seen_ids: set[str] = set()
    seen_words: set[str] = set()
    seen_stems: dict[str, str] = {}
    ans_dist: Counter[int] = Counter()
    tier_dist: Counter[int] = Counter()

    for idx, row in enumerate(data, start=1):
        eid = row.get("id", "")
        word = row.get("word", "")
        if not re.match(r"^oneword-\d{4}$", eid) or eid not in expected_ids:
            errors.append(f"[{idx}] invalid canonical id: {eid}")
        if eid in seen_ids:
            errors.append(f"[{idx}] duplicate id: {eid}")
        seen_ids.add(eid)
        if row.get("source") != "oneword":
            errors.append(f"[{eid}] source != oneword")
        if row.get("indexInSource") != idx:
            errors.append(f"[{eid}] indexInSource {row.get('indexInSource')} != {idx}")
        if row.get("tier") not in (1, 2, 3):
            errors.append(f"[{eid} {word}] invalid tier: {row.get('tier')}")
        else:
            tier_dist[row["tier"]] += 1
        if not isinstance(row.get("tierSetNumber"), int) or row["tierSetNumber"] < 1:
            errors.append(f"[{eid} {word}] invalid tierSetNumber")
        if word in seen_words:
            errors.append(f"[{eid}] duplicate word: {word}")
        seen_words.add(word)
        if canon_ids and canon_ids.get(word) != eid:
            errors.append(f"[{eid} {word}] canonical ID drift: expected {canon_ids.get(word)!r}")

        bn = row.get("meaningBn", "").strip()
        en = row.get("meaningEn", "").strip()
        if not bn:
            errors.append(f"[{eid} {word}] empty meaningBn")
        else:
            if not re.search(r"[\u0980-\u09FF]", bn):
                errors.append(f"[{eid} {word}] meaningBn lacks Bengali chars: {bn}")
            if BIJOY_CHAR_RE.search(bn):
                errors.append(f"[{eid} {word}] Bijoy artifact in meaningBn: {bn}")
            if has_outer_wrapping_parens(bn):
                errors.append(f"[{eid} {word}] outer wrapping parens in meaningBn: {bn}")
        if not en:
            errors.append(f"[{eid} {word}] empty meaningEn")
        if row.get("examples") != []:
            errors.append(f"[{eid} {word}] examples must be []")
        if row.get("synonyms") != []:
            errors.append(f"[{eid} {word}] synonyms must be []")

        sc = row.get("sentenceCompletion")
        if not isinstance(sc, dict):
            errors.append(f"[{eid} {word}] missing sentenceCompletion")
            continue

        stem = sc.get("sentenceWithBlank", "").strip()
        opts = sc.get("options", [])
        c_idx = sc.get("correctIndex")

        if not stem:
            errors.append(f"[{eid} {word}] empty sentenceWithBlank")
        elif re.search(r"[\u0980-\u09FF]", stem):
            errors.append(f"[{eid} {word}] Bengali chars in stem: {stem}")
        else:
            stem_norm = re.sub(r"\s+", " ", stem.lower())
            if stem_norm in seen_stems:
                errors.append(f"[{eid} {word}] duplicate MCQ stem also used by {seen_stems[stem_norm]}: {stem}")
            seen_stems[stem_norm] = f"{eid} {word}"

            for tok in [p.strip() for p in re.split(r"[/()]", word) if len(p.strip()) >= 4]:
                if re.search(rf"\b{re.escape(tok)}\b", stem, flags=re.I):
                    errors.append(f"[{eid} {word}] target token '{tok}' leaked in stem: {stem}")

        if not isinstance(opts, list) or len(opts) != 4 or any(not str(o).strip() for o in opts):
            errors.append(f"[{eid} {word}] invalid options: {opts}")
        else:
            if len({str(o).strip().lower() for o in opts}) != 4:
                errors.append(f"[{eid} {word}] duplicate options: {opts}")
            for o in opts:
                o_s = str(o).strip()
                if re.search(r"[\u0980-\u09FF]", o_s):
                    errors.append(f"[{eid} {word}] Bengali in option: {o_s}")
                if len(o_s) > 40:
                    errors.append(f"[{eid} {word}] option exceeds 40 chars: {o_s}")

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"[{eid} {word}] invalid correctIndex: {c_idx}")
        else:
            ans_dist[c_idx] += 1
            if opts[c_idx] != word:
                errors.append(f"[{eid} {word}] options[correctIndex] {opts[c_idx]!r} != {word!r}")

    if seen_ids != expected_ids:
        errors.append(f"Canonical ID set mismatch: missing={len(expected_ids - seen_ids)}, extra={len(seen_ids - expected_ids)}")

    # Verify correctIndex distribution roughly balanced (22%..28%)
    total_n = len(data) or 1
    for slot in range(4):
        pct = ans_dist[slot] * 100 / total_n
        if not (22.0 <= pct <= 28.0):
            errors.append(f"correctIndex[{slot}] skewed at {pct:.1f}% ({ans_dist[slot]}/{total_n})")

    # Verify oneWordMeta.ts consistency
    total_match = re.search(r"export const ONEWORD_TOTAL_WORDS = (\d+);", meta_text)
    if not total_match or int(total_match.group(1)) != len(data):
        errors.append("ONEWORD_TOTAL_WORDS mismatch in oneWordMeta.ts")

    genres_match = re.search(r"ONEWORD_GENRES_META[^=]*=\s*(\[[\s\S]*?\]);\n\nexport const ONEWORD_SETS_META", meta_text)
    sets_match = re.search(r"ONEWORD_SETS_META[^=]*=\s*(\[[\s\S]*?\]);\s*$", meta_text)
    if not genres_match or not sets_match:
        errors.append("Could not parse ONEWORD_GENRES_META / ONEWORD_SETS_META in oneWordMeta.ts")
    else:
        genres_meta = json.loads(genres_match.group(1))
        sets_meta = json.loads(sets_match.group(1))
        if len(genres_meta) != 16:
            errors.append(f"Expected 16 genres in oneWordMeta.ts, found {len(genres_meta)}")
        if sum(s["wordCount"] for s in sets_meta) != len(data):
            errors.append("Sum of set wordCounts != total entries")
        meta_ids_sets = [wid for s in sets_meta for wid in s["wordIds"]]
        meta_ids_tiers = [wid for g in genres_meta for t in g["tiers"] for s in t["sets"] for wid in s["wordIds"]]
        data_ids = [r["id"] for r in data]
        if meta_ids_sets != data_ids or meta_ids_tiers != data_ids:
            errors.append("oneWordMeta.ts wordIds do not match oneword.json order")

        for g in genres_meta:
            has_t3 = any(t["tier"] == 3 for t in g["tiers"])
            for t in g["tiers"]:
                if t["tier"] == 1 and t["totalWords"] % 5 != 0:
                    errors.append(f"Genre {g['genreId']} Tier 1 totalWords ({t['totalWords']}) is not divisible by 5")
                if t["tier"] == 2 and has_t3 and t["totalWords"] % 5 != 0:
                    errors.append(f"Genre {g['genreId']} Tier 2 totalWords ({t['totalWords']}) is not divisible by 5")
                for s_i, s in enumerate(t["sets"]):
                    if s_i < len(t["sets"]) - 1 and s["wordCount"] % 5 != 0:
                        errors.append(f"Non-final set {s['setNumber']} ({g['genreId']} T{t['tier']}) wordCount {s['wordCount']} not divisible by 5")

    # Confidentiality checks across generated data & tracked scripts
    files_to_scan = [DATA_JSON, META_TS, Path(__file__), ROOT / "scripts" / "build_one_word_catalog.py"]
    if EXAM_MCQS_JSON.exists():
        files_to_scan.append(EXAM_MCQS_JSON)
    for cf in sorted(glob.glob(CURATION_GLOB)):
        files_to_scan.append(Path(cf))
    for fp in files_to_scan:
        scan_confidentiality(fp.read_text(encoding="utf-8"), str(fp.relative_to(ROOT)), errors)

    # Zero em-dash check across One Word Substitution data & UI source files
    em_dash = "\u2014"
    ui_files = [DATA_JSON, META_TS, ROOT / "index.html"]
    for pat in ("*.ts", "*.tsx", "*.css"):
        ui_files.extend((ROOT / "src").rglob(pat))
    for fp in sorted(set(ui_files)):
        txt = fp.read_text(encoding="utf-8")
        cnt = txt.count(em_dash)
        if cnt > 0:
            errors.append(f"Em dash (U+2014) found {cnt} time(s) in {fp.relative_to(ROOT)}")

    print(f"Total entries: {len(data)}")
    print("Tier distribution: " + ", ".join(f"T{k}={tier_dist[k]} ({tier_dist[k]*100/total_n:.1f}%)" for k in (1, 2, 3)))
    print(f"MCQ correctIndex distribution: {dict(sorted(ans_dist.items()))}")
    print(f"Warnings: {len(warnings)}")
    for w in warnings[:20]:
        print("  WARN:", w)
    print(f"Errors: {len(errors)}")
    for e in errors[:40]:
        print("  ERR:", e)

    if errors:
        raise SystemExit(1)
    print("VALIDATION PASSED: 0 errors")


if __name__ == "__main__":
    main()
