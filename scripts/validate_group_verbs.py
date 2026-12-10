#!/usr/bin/env python3
"""Merge and validate all Group Verbs JSON batches into group_verbs_enhanced.json."""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BATCH_DIR = ROOT / "group_verbs_batches"
OUTPUT_PATH = ROOT / "group_verbs_enhanced.json"

MASTER_ENGLISH_REQUIRED = [
    "act for", "act on", "act up to", "act under", "act up",
    "bear away", "bear down", "bear on", "bear out", "bear up", "bear with",
    "blow away", "blow down", "blow off", "blow over", "blow out", "blow up",
    "break away", "break down", "break forth", "break in", "break into",
    "break off", "break through", "break out", "break up", "break with",
    "bring about", "bring forth", "bring off", "bring through", "bring up",
    "bring in", "bring out", "bring down",
    "burst into", "burst out",
    "call at", "call up", "call off", "call out", "call for", "call in",
    "call on", "call over",
    "carry away", "carry off", "carry on", "carry with", "carry over",
    "carry out", "carry through",
    "come about", "come after", "come at", "come across", "come by",
    "come down", "come down with", "come down on", "come of", "come from",
    "come to", "come along", "come off", "come round", "come out",
    "come over", "come up", "come up to", "come up with", "come under", "come true",
    "cut down", "cut in", "cut off", "cut up",
    "die away", "die by", "die down", "die for", "die from", "die through",
    "die in", "die of", "die off", "die on", "die out",
    "do away with", "do up",
    "draw up", "draw from",
    "fall among", "fall at", "fall away", "fall back", "fall back on",
    "fall behind", "fall down", "fall flat", "fall from", "fall in",
    "fall in with", "fall out", "fall on", "fall off", "fall through",
    "get at", "get away", "get away with", "get back", "get out", "get by",
    "get in with", "get on", "get on with", "get along", "get off",
    "get over", "get through", "get up",
    "give away", "give in", "give off", "give over", "give up",
    "go after", "go away", "go against", "go back on", "go beyond", "go by",
    "go in for", "go off", "go on", "go out", "go over", "go through",
    "go through with", "go up", "go with", "go without",
    "look at", "look down on", "look into", "look up", "look after",
    "look to", "look for", "look forward to", "look like", "look on",
    "look over", "look out", "look out for", "look up to",
    "make after", "make for", "make off", "make up one's mind",
    "make away with", "make of", "make from", "made up of", "make out",
    "make over", "make up", "make up for",
    "put aside", "put away", "put by", "put down", "put in", "put off",
    "put on", "put up", "put up with", "put out",
    "run against", "run across", "run after", "run at", "run away with",
    "run away", "run down", "run into", "run off", "run on", "run out", "run over",
    "set about", "set aside", "set back", "set apart", "set against",
    "set by", "set forth", "set down", "set up", "set in", "set off",
    "set out", "set on",
    "see off", "see through", "see to", "see to it that",
    "stand against", "stand by", "stand for", "stand up for", "stand out",
    "stand over", "stand to",
    "take after", "take away", "take back", "take by", "take for",
    "take in", "take off", "take over", "take to", "take up",
    "turn against", "turn aside", "turn down", "turn away", "turn in",
    "turn into", "turn on", "turn off", "turn over", "turn to", "turn out", "turn up",
    "keep on", "keep down", "keep back", "keep up", "keep up with",
    "keep off", "keep out", "keep in",
    "tell on", "cast aside", "cast off", "throw off", "hold out", "hold up",
    "hold over", "hold on", "hold off", "live up to", "pass away",
    "pass off as", "pass for", "pass over", "pass by", "bounce back",
    "catch up", "catch on", "eat out", "eat up", "round off", "remand in",
    "end up", "lay off", "hand in", "tide over", "cross over", "spring into",
    "hang up", "write off", "strike off", "dwell on", "hit on", "deal in",
    "blurt out", "grovel at", "book up", "let down", "figure out", "think up",
    "abide by", "nail down", "expand on", "pull through", "crack down",
    "work out", "pore over", "switch off", "switch over", "sort out",
    "start up", "skim through", "check out",
]

POLYSEMY_MIN_SENSES = {
    "turn out": 4, "break down": 4, "make up": 4, "take in": 4,
    "take off": 3, "take on": 3, "take up": 3, "put down": 4,
    "put off": 3, "put on": 4, "put up": 3, "put out": 3,
    "go off": 4, "go through": 3, "go by": 3, "come off": 3,
    "come round": 3, "come to": 3, "come across": 2, "bring up": 2,
    "bring off": 2, "blow up": 3, "pick up": 4, "work out": 4,
    "hold up": 3, "pass out": 3, "pay off": 2, "set off": 2,
    "set out": 3, "stand by": 3, "stand for": 3, "drop off": 3,
    "run down": 3, "run into": 3, "run over": 3, "cut out": 3,
    "check out": 2, "clear up": 3, "give away": 2, "give out": 3,
    "draw up": 2, "do up": 3, "look up": 2, "turn down": 2,
    "turn up": 3, "turn in": 2, "turn over": 3, "account for": 2,
    "back up": 3, "fill in": 3, "let off": 2, "let out": 3,
    "lay out": 3, "see through": 2, "write off": 2, "switch off": 2,
    "wear out": 2, "wind up": 3,
    "talk sb through sth": 2, "walk all over": 2, "push back": 2,
    "catch up": 2, "check in": 2, "clean up": 3, "block out": 3, "black out": 2,
}

PRACTICAL_REQUIRED = [
    "talk sb through sth", "walk all over", "walk sb through sth", "walk back",
    "circle back", "loop sb in", "double down", "bounce sth off sb",
    "run sth by sb", "push back", "pencil in", "factor in", "drill down",
    "chill out", "freak out", "stress out", "shop around", "weed out", "zoom out",
]

BANNED_TYPOS = [
    r"\bform the\b",
    r"\bcothes\b",
    r"\bLandon\b",
    r"\bSiearaleon\b",
    r"\bInspite\b",
]

VALID_BN_REDUPLICATIONS = {
    "ছোট", "ধীরে", "টুকরো", "ধাপে", "খুঁটিয়ে", "মনে", "কানায়",
    "একটু", "সাথে", "হাতে", "ওপর", "কেটে", "খুঁজে", "পরতে",
    "পেতে", "বসে", "আস্তে", "পায়ে", "মাঝে", "দলে", "ভাগে",
    "হাতড়ে", "খুঁটে", "কথায়", "হতে", "আলাদা", "বলতে",
}


def expand_headword_variants(hw: str) -> set[str]:
    """Generate canonical lowercase match forms for a headword with slashes/parens."""
    s = hw.strip().lower()
    forms = set()

    def clean(x: str) -> str:
        return re.sub(r"\s+", " ", x).strip()

    base_variants = {s}
    # Strip optional prepositional/complement parens, but keep (sb)/(it) slots distinct unless exact
    no_parens = clean(re.sub(r"\((?!sb\)|it\))[^)]*\)", "", s))
    with_parens = clean(re.sub(r"[()]", "", s))
    base_variants.update([no_parens, with_parens])

    expanded = set()
    for v in base_variants:
        # Handle "word1 / word2" patterns (e.g. "act on / upon", "bring round / around")
        m = re.match(r"^(.*?\s)?([a-z']+)\s*/\s*([a-z']+)(\s.*)?$", v)
        if m:
            prefix = m.group(1) or ""
            alt1 = m.group(2)
            alt2 = m.group(3)
            suffix = m.group(4) or ""
            expanded.add(clean(prefix + alt1 + suffix))
            expanded.add(clean(prefix + alt2 + suffix))
        else:
            expanded.add(clean(v))

    # Also handle "stumble across / on / upon" (3 alternatives)
    for v in list(expanded):
        if "/" in v:
            parts = [p.strip() for p in v.split("/")]
            head_tokens = parts[0].split()
            if len(head_tokens) >= 2:
                stem = " ".join(head_tokens[:-1])
                expanded.add(clean(parts[0]))
                for p in parts[1:]:
                    p_toks = p.split()
                    if len(p_toks) == 1:
                        expanded.add(clean(f"{stem} {p_toks[0]}"))
                    else:
                        expanded.add(clean(p))

    forms.update(expanded)
    return {f for f in forms if f}


def main() -> int:
    batch_files = sorted(BATCH_DIR.glob("batch_*.json"))
    if len(batch_files) != 8:
        print(f"ERROR: Expected 8 batch files in {BATCH_DIR}, found {len(batch_files)}")
        return 1

    all_entries = []
    all_notes = []
    errors = []

    for bf in batch_files:
        data = json.loads(bf.read_text(encoding="utf-8"))
        entries = data.get("entries", [])
        notes = data.get("notes", [])
        if not entries:
            errors.append(f"{bf.name}: no entries")
        all_entries.extend(entries)
        all_notes.extend(notes)

    seen_exact: set[str] = set()
    seen_norm: set[str] = set()
    variant_to_entry: dict[str, dict] = {}

    for idx, entry in enumerate(all_entries):
        for key in ("headword", "baseVerb", "letter", "inMasterEnglish", "senses"):
            if key not in entry:
                errors.append(f"Entry #{idx} missing key '{key}': {entry}")
                continue

        hw = entry["headword"].strip()
        bv = entry["baseVerb"].strip().lower()
        letter = entry["letter"].strip().upper()
        senses = entry["senses"]

        if not hw or not bv or len(letter) != 1 or not letter.isalpha():
            errors.append(f"Invalid metadata in entry: {entry}")
        if hw[0].upper() != letter:
            # Allow 'Made up of' under letter M (baseVerb make)
            if not (hw.lower() == "made up of" and letter == "M" and bv == "make"):
                errors.append(f"Letter mismatch for '{hw}': letter='{letter}'")

        exact_key = hw.lower()
        if exact_key in seen_exact:
            errors.append(f"Duplicate exact headword: '{hw}'")
        seen_exact.add(exact_key)

        norm_key = re.sub(r"\s+", " ", re.sub(r"[()]", "", exact_key)).strip()
        if norm_key in seen_norm:
            errors.append(f"Duplicate normalized headword: '{hw}'")
        seen_norm.add(norm_key)

        for v in expand_headword_variants(hw):
            if v not in variant_to_entry or v == exact_key:
                variant_to_entry[v] = entry

        if not isinstance(senses, list) or len(senses) == 0:
            errors.append(f"Entry '{hw}' has no senses")
            continue

        for s_idx, s in enumerate(senses, 1):
            for skey in ("meaningEn", "meaningBn", "example"):
                if not s.get(skey) or not isinstance(s[skey], str):
                    errors.append(f"Entry '{hw}' sense {s_idx} missing '{skey}'")
            en = s.get("meaningEn", "").strip()
            bn = s.get("meaningBn", "").strip()
            ex = s.get("example", "").strip()

            if not re.search(r"[\u0980-\u09FF]", bn):
                errors.append(f"Entry '{hw}' sense {s_idx} meaningBn has no Bengali text: '{bn}'")

            # Repeated consecutive Bangla words check (ignoring valid Bengali reduplications)
            bn_words = re.findall(r"[\u0980-\u09FF]+", bn)
            for a, b in zip(bn_words, bn_words[1:]):
                if a == b and a not in VALID_BN_REDUPLICATIONS:
                    errors.append(f"Entry '{hw}' sense {s_idx} repeated Bangla word '{a}' in '{bn}'")

            if not ex.endswith((".", "?", "!")):
                errors.append(f"Entry '{hw}' sense {s_idx} example lacks terminal punctuation: '{ex}'")
            if len(ex.split()) < 5:
                errors.append(f"Entry '{hw}' sense {s_idx} example too short (<5 words): '{ex}'")

            for pat in BANNED_TYPOS:
                if re.search(pat, f"{en} {ex}"):
                    errors.append(f"Entry '{hw}' sense {s_idx} contains banned typo matching {pat}")

    # Check 100% Master English coverage
    missing_master = []
    for req in MASTER_ENGLISH_REQUIRED:
        if req not in variant_to_entry:
            missing_master.append(req)
    if missing_master:
        errors.append(f"Missing {len(missing_master)} Master English items: {missing_master}")

    # Check Practical English showcase targets
    missing_practical = [req for req in PRACTICAL_REQUIRED if req not in variant_to_entry]
    if missing_practical:
        errors.append(f"Missing {len(missing_practical)} Practical English items: {missing_practical}")

    # Check polysemy minimums
    for hw_req, min_senses in POLYSEMY_MIN_SENSES.items():
        ent = variant_to_entry.get(hw_req)
        if not ent:
            errors.append(f"Polysemy target missing: '{hw_req}'")
        elif len(ent["senses"]) < min_senses:
            errors.append(
                f"Polysemy target '{hw_req}' ('{ent['headword']}') has {len(ent['senses'])} senses, expected >= {min_senses}"
            )

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for e in errors[:40]:
            print("  -", e)
        return 1

    # Canonically sort entries by (letter, baseVerb, headword)
    sorted_entries = sorted(
        all_entries,
        key=lambda e: (e["letter"].upper(), e["baseVerb"].lower(), e["headword"].lower()),
    )
    sorted_notes = sorted(
        all_notes,
        key=lambda n: (n["letter"].upper(), n["baseVerb"].lower(), n["title"].lower()),
    )

    total_entries = len(sorted_entries)
    total_senses = sum(len(e["senses"]) for e in sorted_entries)
    multi_sense_count = sum(1 for e in sorted_entries if len(e["senses"]) > 1)
    master_count = sum(1 for e in sorted_entries if e["inMasterEnglish"])
    family_counts = Counter(e["baseVerb"].lower() for e in sorted_entries)
    major_families = {k: v for k, v in family_counts.items() if v >= 3}

    merged = {
        "metadata": {
            "title": "Group Verbs & Phrasal Verbs — Enhanced Edition",
            "totalEntries": total_entries,
            "totalSenses": total_senses,
            "multiSenseEntries": multi_sense_count,
            "masterEnglishCoreEntries": master_count,
            "newlyAddedEntries": total_entries - master_count,
            "majorVerbFamilies": len(major_families),
        },
        "entries": sorted_entries,
        "notes": sorted_notes,
    }
    OUTPUT_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("VALIDATION PASSED: 0 errors")
    print(f"  Total entries       : {total_entries}")
    print(f"  Total senses        : {total_senses}")
    print(f"  Multi-sense entries : {multi_sense_count}")
    print(f"  Master English core : {master_count}")
    print(f"  Newly added entries : {total_entries - master_count}")
    print(f"  Major families (>=3): {len(major_families)}")
    print(f"  Usage notes         : {len(sorted_notes)}")
    print(f"  Output written to   : {OUTPUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
