import json
import os
import re
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSON_PATH = os.path.join(ROOT, "src", "data", "prepositions.json")
META_PATH = os.path.join(ROOT, "src", "data", "prepositionsMeta.ts")

FORBIDDEN_FIELDS = {
    "pronunciationEn",
    "pronunciationBn",
    "antonyms",
    "origin",
    "tier",
    "tierSetNumber",
    "multiSynonyms",
}

ALLOWED_LETTERS = {chr(c) for c in range(ord("A"), ord("T") + 1)} | {"U-Z"}
INTERCHANGEABLE_PAIRS = (("on", "upon"), ("round", "around"), ("toward", "towards"))
EM_DASH = "\u2014"
BANGLA_RE = re.compile(r"[\u0980-\u09FF]")
LATIN_RE = re.compile(r"[A-Za-z]")
PREP_TOKEN_RE = re.compile(r"\{\{([^}]+)\}\}")
EXAM_TAG_RE = re.compile(r"\[(?:BCS|DU|RU|CU|JU|KU|IU|JnU|SUST|BRUR|MBSTU|HSTU|BSMRSTU|PUST|BU|NU|Medical|Dental|Pubali|Agrani|Sonali|Rupali|Uttara)[^\]]*\]", re.I)


def mask_pattern_off(pattern: str) -> str:
    masked = PREP_TOKEN_RE.sub("[BLANK]", pattern)
    return re.sub(r"\s+", " ", masked.lower()).strip()


def norm_key(s: str) -> str:
    return re.sub(r"\s+", " ", s.lower()).strip()


def main():
    errors: list[str] = []
    data = json.load(open(JSON_PATH, encoding="utf-8"))
    if not data:
        print("FAILED: prepositions.json is empty")
        sys.exit(1)

    seen_ids = set()
    seen_words = set()
    off_signatures: dict[str, list[dict]] = {}
    correct_idx_counts = Counter()

    for idx, item in enumerate(data):
        eid = item.get("id", f"index-{idx}")
        ctx = f"[prepositions {eid}]"

        if not re.match(r"^prepositions-\d{4}$", eid):
            errors.append(f"{ctx}: invalid ID format")
        if eid in seen_ids:
            errors.append(f"{ctx}: duplicate ID")
        seen_ids.add(eid)

        if item.get("source") != "prepositions":
            errors.append(f"{ctx}: invalid source {item.get('source')!r}")
        if item.get("indexInSource") != idx + 1:
            errors.append(f"{ctx}: expected indexInSource={idx + 1}, got {item.get('indexInSource')}")

        letter = item.get("letter")
        if letter not in ALLOWED_LETTERS:
            errors.append(f"{ctx}: invalid letter {letter!r}")

        for f in FORBIDDEN_FIELDS:
            if f in item:
                errors.append(f"{ctx}: forbidden field {f!r} present")

        pattern = (item.get("pattern") or "").strip()
        word = (item.get("word") or "").strip()
        if not pattern:
            errors.append(f"{ctx}: empty pattern")
        preps_found = PREP_TOKEN_RE.findall(pattern)
        if not preps_found:
            errors.append(f"{ctx}: pattern missing {{{{prep}}}} token: {pattern!r}")
        stripped = pattern.replace("{{", "").replace("}}", "").strip()
        if stripped != word:
            errors.append(f"{ctx}: pattern stripped ({stripped!r}) != word ({word!r})")
        if "{" in stripped or "}" in stripped:
            errors.append(f"{ctx}: stray braces in pattern {pattern!r}")

        w_key = norm_key(word)
        if w_key in seen_words:
            errors.append(f"{ctx}: duplicate normalized word {word!r}")
        seen_words.add(w_key)

        off_sig = mask_pattern_off(pattern)
        off_signatures.setdefault(off_sig, []).append(item)

        if not (item.get("partOfSpeech") or "").strip():
            errors.append(f"{ctx}: missing partOfSpeech")

        m_bn = (item.get("meaningBn") or "").strip()
        m_en = (item.get("meaningEn") or "").strip()
        if not m_en or not LATIN_RE.search(m_en):
            errors.append(f"{ctx}: invalid meaningEn {m_en!r}")
        if not m_bn or not BANGLA_RE.search(m_bn):
            errors.append(f"{ctx}: missing Bangla Unicode in meaningBn {m_bn!r}")

        pref_note = ""
        if "preferenceNote" in item:
            raw_pref = item.get("preferenceNote")
            if not isinstance(raw_pref, str) or not raw_pref.strip():
                errors.append(f"{ctx}: preferenceNote must be a non-empty string")
            else:
                pref_note = raw_pref.strip()
                if len(pref_note) > 160:
                    errors.append(f"{ctx}: preferenceNote exceeds 160 chars ({len(pref_note)})")
                if not LATIN_RE.search(pref_note):
                    errors.append(f"{ctx}: preferenceNote missing Latin letters: {pref_note!r}")
                if BANGLA_RE.search(pref_note):
                    errors.append(f"{ctx}: preferenceNote contains Bangla Unicode: {pref_note!r}")
                if EXAM_TAG_RE.search(pref_note):
                    errors.append(f"{ctx}: preferenceNote contains exam tag: {pref_note!r}")
                if EM_DASH in pref_note:
                    errors.append(f"{ctx}: preferenceNote contains em dash: {pref_note!r}")

        for field_name, field_val in (
            ("word", word),
            ("pattern", pattern),
            ("meaningEn", m_en),
        ):
            if EM_DASH in field_val:
                errors.append(f"{ctx}: {field_name} contains em dash: {field_val!r}")

        syns = item.get("synonyms")
        if not isinstance(syns, list):
            errors.append(f"{ctx}: synonyms must be a list")
        else:
            for s in syns:
                if not isinstance(s, str) or not s.strip():
                    errors.append(f"{ctx}: empty/invalid synonym {s!r}")
                elif norm_key(s) == w_key:
                    errors.append(f"{ctx}: synonym duplicates word {s!r}")

        pref_note_alts: list[str] = []
        if pref_note:
            for m in re.finditer(r"Prefer\s+'([^']+)'\s+over\s+'([^']+)'", pref_note, re.I):
                alt = m.group(2).strip().lower()
                if alt and alt not in pref_note_alts:
                    pref_note_alts.append(alt)
            for m in re.finditer(r"'([^']+)'\s+is\s+also\s+correct", pref_note, re.I):
                alt = m.group(1).strip().lower()
                if alt and alt not in pref_note_alts:
                    pref_note_alts.append(alt)

            # Redundancy guard: secondary alternative named in preferenceNote must not remain in pattern's {{...}}
            pattern_preps_lower = {
                p.strip().lower()
                for tok in preps_found
                for p in tok.split("/")
                if p.strip()
            }
            for alt in pref_note_alts:
                if alt in pattern_preps_lower:
                    errors.append(
                        f"{ctx}: redundant alternative preposition {alt!r} in pattern {pattern!r} duplicates preferenceNote {pref_note!r}"
                    )

        exs = item.get("examples")
        if not isinstance(exs, list) or len(exs) != 2:
            errors.append(f"{ctx}: examples must have length 2")
        else:
            primary_group_hit = [False] * len(preps_found)
            for ex_i, ex in enumerate(exs):
                en = (ex.get("en") or "").strip()
                bn = (ex.get("bn") or "").strip()
                if not en or not LATIN_RE.search(en):
                    errors.append(f"{ctx} ex[{ex_i}]: invalid English example {en!r}")
                else:
                    if EM_DASH in en:
                        errors.append(f"{ctx} ex[{ex_i}]: English example contains em dash: {en!r}")
                    for g_i, tok in enumerate(preps_found):
                        alts = [p.strip() for p in tok.split("/") if p.strip()]
                        matched_primary = bool(
                            alts
                            and any(
                                re.search(rf"(?<!\w){re.escape(p)}(?!\w)", en, re.I)
                                for p in alts
                            )
                        )
                        if matched_primary:
                            primary_group_hit[g_i] = True
                        matched_alt = bool(
                            pref_note_alts
                            and any(
                                re.search(rf"(?<!\w){re.escape(p)}(?!\w)", en, re.I)
                                for p in pref_note_alts
                            )
                        )
                        if alts and not (matched_primary or matched_alt):
                            expected = alts + [a for a in pref_note_alts if a not in [x.lower() for x in alts]]
                            errors.append(
                                f"{ctx} ex[{ex_i}]: English example missing target preposition {expected} from pattern {pattern!r}: {en!r}"
                            )
                if not bn or not BANGLA_RE.search(bn):
                    errors.append(f"{ctx} ex[{ex_i}]: invalid Bangla example {bn!r}")
                else:
                    if EM_DASH in bn:
                        errors.append(f"{ctx} ex[{ex_i}]: Bangla example contains em dash: {bn!r}")
                    if bn.startswith("(") and bn.endswith(")"):
                        errors.append(
                            f"{ctx} ex[{ex_i}]: Bangla example has outer wrapping parentheses: {bn!r}"
                        )
            for g_i, tok in enumerate(preps_found):
                alts = [p.strip() for p in tok.split("/") if p.strip()]
                if alts and not primary_group_hit[g_i]:
                    errors.append(
                        f"{ctx}: neither example uses primary preposition {alts} from pattern {pattern!r}"
                    )

        sc = item.get("sentenceCompletion")
        if not isinstance(sc, dict):
            errors.append(f"{ctx}: missing sentenceCompletion")
        else:
            for forbidden_sc in ("optionMeaningsBn", "explanationEn", "sentenceTranslationBn", "examSource"):
                if forbidden_sc in sc:
                    errors.append(f"{ctx}: forbidden sentenceCompletion field {forbidden_sc!r}")

            sent = (sc.get("sentenceWithBlank") or "").strip()
            if "_____" not in sent:
                errors.append(f"{ctx}: sentenceWithBlank missing _____: {sent!r}")
            if EXAM_TAG_RE.search(sent):
                errors.append(f"{ctx}: sentenceWithBlank contains exam tag: {sent!r}")
            if BANGLA_RE.search(sent):
                errors.append(f"{ctx}: sentenceWithBlank contains Bangla text: {sent!r}")
            if EM_DASH in sent:
                errors.append(f"{ctx}: sentenceWithBlank contains em dash: {sent!r}")

            opts = sc.get("options")
            c_idx = sc.get("correctIndex")
            if not isinstance(opts, list) or len(opts) != 4:
                errors.append(f"{ctx}: options must have length 4")
            elif c_idx not in (0, 1, 2, 3):
                errors.append(f"{ctx}: invalid correctIndex {c_idx!r}")
            else:
                norm_opts = [o.strip().lower() for o in opts if isinstance(o, str) and o.strip()]
                if len(norm_opts) != 4 or len(set(norm_opts)) != 4:
                    errors.append(f"{ctx}: options must be 4 unique non-empty strings: {opts!r}")
                else:
                    valid_preps = {
                        p.strip().lower()
                        for tok in preps_found
                        for p in tok.split("/")
                        if p.strip()
                    }
                    chosen = norm_opts[c_idx]
                    if chosen not in valid_preps:
                        errors.append(
                            f"{ctx}: correct option {chosen!r} not in pattern prepositions {sorted(valid_preps)}"
                        )
                    for o_i, opt_val in enumerate(norm_opts):
                        if o_i != c_idx and opt_val in valid_preps:
                            mentioned = bool(
                                pref_note
                                and re.search(rf"(?<!\w){re.escape(opt_val)}(?!\w)", pref_note, re.I)
                            )
                            if not mentioned:
                                errors.append(
                                    f"{ctx}: distractor {opt_val!r} is also a valid alternative preposition in {pattern!r} (add preferenceNote mentioning {opt_val!r} if exam-preferred)"
                                )
                    for p1, p2 in INTERCHANGEABLE_PAIRS:
                        if p1 in norm_opts and p2 in norm_opts:
                            both_mentioned = bool(
                                pref_note
                                and re.search(rf"(?<!\w){re.escape(p1)}(?!\w)", pref_note, re.I)
                                and re.search(rf"(?<!\w){re.escape(p2)}(?!\w)", pref_note, re.I)
                            )
                            if not both_mentioned:
                                errors.append(
                                    f"{ctx}: interchangeable option pair ({p1!r}, {p2!r}) both present without preferenceNote mentioning both"
                                )
                correct_idx_counts[c_idx] += 1

    # Collision check in Explanation OFF
    for sig, grp in off_signatures.items():
        if len(grp) > 1:
            missing_disamb = [g["id"] for g in grp if not g.get("disambiguator")]
            if missing_disamb:
                errors.append(
                    f"Explanation-OFF collision for signature {sig!r}: entries {[g['id'] + ':' + g['word'] for g in grp]} missing disambiguator on {missing_disamb}"
                )

    # Meta sync & set-of-25 partitioning checks
    meta_text = open(META_PATH, encoding="utf-8").read()
    m_ltr = re.search(
        r"PREPOSITIONS_LETTERS_META:\s*PrepositionLetterMeta\[\]\s*=\s*(\[.*\]);\s*\n\nexport const PREPOSITIONS_SETS_META",
        meta_text,
        re.S,
    )
    m_set = re.search(
        r"PREPOSITIONS_SETS_META:\s*PrepositionSetMeta\[\]\s*=\s*(\[.*\]);\s*$",
        meta_text,
        re.S,
    )
    if not m_ltr or not m_set:
        errors.append("Could not parse PREPOSITIONS_LETTERS_META or PREPOSITIONS_SETS_META in prepositionsMeta.ts")
    else:
        letters_meta = json.loads(m_ltr.group(1))
        sets_meta = json.loads(m_set.group(1))
        meta_word_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        json_word_ids = [x["id"] for x in data]
        if meta_word_ids != json_word_ids:
            errors.append(
                f"prepositionsMeta.ts wordIds ({len(meta_word_ids)}) != prepositions.json ({len(json_word_ids)})"
            )

        for lm in letters_meta:
            l_sets = lm["sets"]
            for s_idx, s in enumerate(l_sets):
                wc = s["wordCount"]
                if s_idx < len(l_sets) - 1 and wc != 25:
                    errors.append(
                        f"Letter {lm['letter']} set {s['letterSetNumber']} has {wc} entries (expected strictly 25)"
                    )
                if s_idx == len(l_sets) - 1 and not (1 <= wc <= 25):
                    errors.append(
                        f"Letter {lm['letter']} final set {s['letterSetNumber']} has invalid count {wc}"
                    )

        print(
            f"Validated {len(data)} entries across {len(sets_meta)} sets and {len(letters_meta)} letter groups."
        )
        print(f"Answer index distribution (A/B/C/D): {dict(sorted(correct_idx_counts.items()))}")
        print(
            f"With synonyms: {sum(1 for x in data if x['synonyms'])}/{len(data)} | With relatedForms: {sum(1 for x in data if x.get('relatedForms'))}/{len(data)} | With preferenceNote: {sum(1 for x in data if x.get('preferenceNote'))}/{len(data)}"
        )

    if errors:
        print(f"\nFAILED with {len(errors)} error(s):")
        for e in errors[:50]:
            print("  -", e)
        sys.exit(1)

    print("\nALL VALIDATIONS PASSED (0 errors).")


if __name__ == "__main__":
    main()
