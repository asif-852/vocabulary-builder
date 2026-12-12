import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENHANCED_JSON = ROOT / "scripts" / "group_verbs_enhanced.json"
EXAM_MCQS_JSON = ROOT / "scripts" / "group_verbs_exam_mcqs.json"
DATA_JSON = ROOT / "src" / "data" / "groupverbs.json"
META_TS = ROOT / "src" / "data" / "groupVerbsMeta.ts"

PARTICLES = {
    "up", "down", "in", "out", "on", "off", "over", "under", "away", "back",
    "about", "around", "round", "through", "along", "across", "by", "for", "to",
    "into", "onto", "with", "without", "at", "of", "from", "upon", "after",
    "against", "apart", "aside", "ahead", "forward", "forth", "together",
    "behind", "beyond", "past", "among", "between", "within", "toward",
    "towards", "before", "like", "as", "above", "below", "alongside", "throughout"
}

IRREGULAR_VERB_FORMS = {
    "come": ["came"],
    "go": ["went", "gone"],
    "take": ["took", "taken"],
    "give": ["gave", "given"],
    "get": ["got", "gotten"],
    "make": ["made"],
    "break": ["broke", "broken"],
    "bring": ["brought"],
    "fall": ["fell", "fallen"],
    "hold": ["held"],
    "keep": ["kept"],
    "stand": ["stood"],
    "run": ["ran"],
    "put": [],
    "set": [],
    "cut": [],
    "let": [],
    "see": ["saw", "seen"],
    "throw": ["threw", "thrown"],
    "draw": ["drew", "drawn"],
    "blow": ["blew", "blown"],
    "bear": ["bore", "borne"],
    "stick": ["stuck"],
    "wear": ["wore", "worn"],
    "write": ["wrote", "written"],
    "speak": ["spoke", "spoken"],
    "think": ["thought"],
    "tell": ["told"],
    "sell": ["sold"],
    "send": ["sent"],
    "lay": ["laid"],
    "lead": ["led"],
    "leave": ["left"],
    "pay": ["paid"],
    "sit": ["sat"],
    "hang": ["hung"],
    "dig": ["dug"],
    "deal": ["dealt"],
    "feel": ["felt"],
    "catch": ["caught"],
    "buy": ["bought"],
    "eat": ["ate", "eaten"],
    "drive": ["drove", "driven"],
    "ride": ["rode", "ridden"],
    "rise": ["rose", "risen"],
    "shake": ["shook", "shaken"],
    "swear": ["swore", "sworn"],
    "tear": ["tore", "torn"],
    "wake": ["woke", "woken"],
    "win": ["won"],
    "wind": ["wound"],
    "fight": ["fought"],
    "find": ["found"],
    "grow": ["grew", "grown"],
    "know": ["knew", "known"],
    "fly": ["flew", "flown"],
    "begin": ["began", "begun"],
    "spring": ["sprang", "sprung"],
    "strike": ["struck"],
    "sweep": ["swept"],
    "swing": ["swung"],
    "teach": ["taught"],
    "hide": ["hid", "hidden"],
    "freeze": ["froze", "frozen"],
    "lose": ["lost"],
    "meet": ["met"],
    "shut": [],
    "split": [],
    "spread": [],
    "burst": [],
    "hit": [],
    "quit": [],
}


def is_particle_only(opts: list[str]) -> bool:
    for o in opts:
        toks = str(o).strip().lower().split()
        if not toks or any(t not in PARTICLES for t in toks):
            return False
    return True


def base_verb_forms(headword: str) -> set[str]:
    clean = re.sub(r"\([^)]*\)", "", headword).strip().lower()
    if not clean:
        return set()
    b = clean.split()[0]
    forms = {b, f"{b}s", f"{b}es", f"{b}ed", f"{b}d", f"{b}ing"}
    if b.endswith("y") and len(b) > 2 and b[-2] not in "aeiou":
        forms.add(b[:-1] + "ies")
        forms.add(b[:-1] + "ied")
    if b.endswith("e") and len(b) > 2:
        forms.add(b[:-1] + "ing")
    if len(b) >= 3 and b[-1] not in "wxy" and b[-1] not in "aeiou" and b[-2] in "aeiou":
        forms.add(b + b[-1] + "ed")
        forms.add(b + b[-1] + "ing")
    if b in IRREGULAR_VERB_FORMS:
        forms.update(IRREGULAR_VERB_FORMS[b])
    return forms


def token_set(s: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", s.lower()))


def jaccard(a: str, b: str) -> float:
    sa, sb = token_set(a), token_set(b)
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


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


def main() -> None:
    with open(ENHANCED_JSON, encoding="utf-8") as f:
        enh = json.load(f)
    with open(EXAM_MCQS_JSON, encoding="utf-8") as f:
        exam_mcqs = json.load(f)
    with open(DATA_JSON, encoding="utf-8") as f:
        data = json.load(f)
    meta_text = META_TS.read_text(encoding="utf-8")

    errors: list[str] = []
    warnings: list[str] = []

    if len(data) != len(enh["entries"]):
        errors.append(f"Total entries {len(data)} != {len(enh['entries'])}")

    single_count = 0
    multi_count = 0
    expected_ids = {f"groupverbs-{i:04d}" for i in range(1, len(enh["entries"]) + 1)}
    seen_ids: set[str] = set()
    seen_words: set[str] = set()
    seen_blanks: dict[str, str] = {}
    ans_dist: Counter[int] = Counter()
    tier_dist: Counter[int] = Counter()
    authored_exceptions: list[tuple[str, str, list[str]]] = []
    missing_verb_warnings: list[str] = []
    total_questions = 0
    q_count_by_id: dict[str, int] = {}

    for idx, row in enumerate(data, start=1):
        eid = row.get("id", "")
        word = row.get("word", "")
        if not re.match(r"^groupverbs-\d{4}$", eid) or eid not in expected_ids:
            errors.append(f"[{idx}] invalid canonical id: {eid}")
        if eid in seen_ids:
            errors.append(f"[{idx}] duplicate id: {eid}")
        seen_ids.add(eid)
        if row.get("source") != "groupverbs":
            errors.append(f"[{eid}] source != groupverbs")
        if row.get("indexInSource") != idx:
            errors.append(f"[{eid}] indexInSource != {idx}")
        if row.get("tier") not in (1, 2, 3):
            errors.append(f"[{eid} {word}] invalid tier: {row.get('tier')}")
        else:
            tier_dist[row["tier"]] += 1
        if not isinstance(row.get("tierSetNumber"), int) or row["tierSetNumber"] < 1:
            errors.append(f"[{eid} {word}] invalid tierSetNumber: {row.get('tierSetNumber')}")
        if "letterSetNumber" in row:
            errors.append(f"[{eid} {word}] unexpected legacy field letterSetNumber")
        if word in seen_words:
            errors.append(f"[{eid}] Duplicate word: {word}")
        seen_words.add(word)
        bv = row.get("baseVerb", "")
        if not isinstance(bv, str) or not bv.strip() or bv != bv.strip().lower():
            errors.append(f"[{eid} {word}] invalid baseVerb: {bv!r}")

        if not row.get("meaningBn", "").strip():
            errors.append(f"[{eid} {word}] Empty meaningBn")
        if not row.get("meaningEn", "").strip():
            errors.append(f"[{eid} {word}] Empty meaningEn")

        examples = row.get("examples", [])
        other_meanings = row.get("otherMeanings")
        is_exam_mcq = word in exam_mcqs

        for ex_i, ex in enumerate(examples):
            en_text = ex.get("en", "").strip()
            bn_text = ex.get("bn", "").strip()
            if not en_text:
                errors.append(f"[{eid} {word}] examples[{ex_i}].en empty")
            if not bn_text:
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn empty")
                continue
            bn_chars = re.findall(r"[\u0980-\u09FF]", bn_text)
            if not bn_chars:
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn has no Bengali script: {bn_text}")
            if "_____" in bn_text:
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn contains _____: {bn_text}")
            if bn_text.lower() == en_text.lower():
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn matches English text")
            if has_outer_wrapping_parens(bn_text):
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn wrapped in outer parens: {bn_text}")
            if not bn_text.endswith(("।", "?", "!", '"', "'", "”", "’")):
                errors.append(f"[{eid} {word}] examples[{ex_i}].bn missing terminal punctuation: {bn_text}")
            ascii_letters = re.findall(r"[A-Za-z]", bn_text)
            if bn_chars and len(ascii_letters) > 0.2 * len(bn_chars):
                warnings.append(f"[{eid} {word}] High Latin ratio in examples[{ex_i}].bn: {bn_text}")

        if other_meanings is None:
            single_count += 1
            if len(examples) != 2:
                errors.append(f"[{eid} {word}] Single-meaning entry must have 2 examples, found {len(examples)}")
            else:
                e0, e1 = examples[0]["en"], examples[1]["en"]
                if e0.strip().lower() == e1.strip().lower():
                    errors.append(f"[{eid} {word}] examples[0] == examples[1]")
                elif jaccard(e0, e1) >= 0.85:
                    errors.append(f"[{eid} {word}] examples[0] and examples[1] too similar: {e0} | {e1}")
                if examples[0].get("bn", "").strip() == examples[1].get("bn", "").strip():
                    errors.append(f"[{eid} {word}] examples[0].bn == examples[1].bn")
        else:
            multi_count += 1
            if len(examples) != 1:
                errors.append(f"[{eid} {word}] Multi-meaning entry must have 1 example, found {len(examples)}")
            if not isinstance(other_meanings, list) or len(other_meanings) == 0:
                errors.append(f"[{eid} {word}] Multi-meaning otherMeanings must be non-empty list")
            else:
                for om_i, om in enumerate(other_meanings):
                    if not om.get("meaningEn", "").strip() or not om.get("meaningBn", "").strip():
                        errors.append(f"[{eid} {word}] otherMeanings[{om_i}] missing meaningEn/meaningBn")
                    if set(om.keys()) != {"meaningEn", "meaningBn"}:
                        errors.append(f"[{eid} {word}] otherMeanings[{om_i}] unexpected keys: {om.keys()}")

        sc = row.get("sentenceCompletion")
        scs = row.get("sentenceCompletions")
        if not sc:
            errors.append(f"[{eid} {word}] Missing sentenceCompletion")
            continue

        expected_senses = [{"meaningEn": row["meaningEn"], "meaningBn": row["meaningBn"]}] + (other_meanings or [])
        if other_meanings is None:
            if scs is not None:
                errors.append(f"[{eid} {word}] Single-meaning entry should not have sentenceCompletions")
            q_list = [sc]
        else:
            if not isinstance(scs, list) or len(scs) != len(expected_senses):
                errors.append(
                    f"[{eid} {word}] sentenceCompletions len {len(scs) if isinstance(scs, list) else None} != {len(expected_senses)}"
                )
                continue
            if sc != scs[0]:
                errors.append(f"[{eid} {word}] sentenceCompletion != sentenceCompletions[0]")
            q_list = scs

        total_questions += len(q_list)
        q_count_by_id[eid] = len(q_list)

        for q_idx, q in enumerate(q_list):
            exp_en = expected_senses[q_idx]["meaningEn"].strip()
            exp_bn = expected_senses[q_idx]["meaningBn"].strip()
            if q.get("senseMeaningEn", "").strip() != exp_en:
                errors.append(f"[{eid} {word}] Q{q_idx} senseMeaningEn mismatch")
            if q.get("senseMeaningBn", "").strip() != exp_bn:
                errors.append(f"[{eid} {word}] Q{q_idx} senseMeaningBn mismatch")

            blank_sent = q.get("sentenceWithBlank", "")
            opts = q.get("options", [])
            c_idx = q.get("correctIndex")

            if blank_sent.count("_____") != 1:
                errors.append(f"[{eid} {word}] Q{q_idx} sentenceWithBlank blank count != 1: {blank_sent}")

            blank_norm = re.sub(r"\s+", " ", blank_sent.strip().lower())
            if blank_norm in seen_blanks:
                errors.append(f"[{eid} {word}] Q{q_idx} duplicate sentenceWithBlank also used by {seen_blanks[blank_norm]}: {blank_sent}")
            seen_blanks[blank_norm] = f"{word}#s{q_idx}"

            if len(opts) != 4 or any(not str(o).strip() for o in opts):
                errors.append(f"[{eid} {word}] Q{q_idx} invalid options: {opts}")
            elif len(set(o.strip().lower() for o in opts)) != 4:
                errors.append(f"[{eid} {word}] Q{q_idx} duplicate options: {opts}")

            if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
                errors.append(f"[{eid} {word}] Q{q_idx} invalid correctIndex: {c_idx}")
            else:
                ans_dist[c_idx] += 1
                ans_opt = opts[c_idx].strip()

                m_after = re.search(r"_____\s+([A-Za-z]+)", blank_sent)
                if m_after:
                    nxt = m_after.group(1).lower()
                    if ans_opt.lower().endswith(" " + nxt) or ans_opt.lower() == nxt:
                        errors.append(f"[{eid} {word}] Q{q_idx} word after blank '{nxt}' duplicated in answer '{ans_opt}': {blank_sent}")

                m_before = re.search(r"([A-Za-z]+)\s+_____", blank_sent)
                if m_before:
                    prev = m_before.group(1).lower()
                    if ans_opt.lower().startswith(prev + " "):
                        errors.append(f"[{eid} {word}] Q{q_idx} word before blank '{prev}' duplicated in answer '{ans_opt}': {blank_sent}")

                filled = blank_sent.replace("_____", ans_opt)
                for ex in examples:
                    if filled.strip().lower() == ex["en"].strip().lower():
                        errors.append(f"[{eid} {word}] Q{q_idx} MCQ filled sentence matches example: {filled}")
                    elif not is_exam_mcq and jaccard(filled, ex["en"]) >= 0.80:
                        errors.append(f"[{eid} {word}] Q{q_idx} authored MCQ too close to example: {filled} vs {ex['en']}")

                opts_lower = [o.strip().lower() for o in opts]
                ans_last = ans_opt.lower().split()[-1]
                for a, b in [("on", "upon"), ("round", "around"), ("toward", "towards")]:
                    if (ans_last == a and any(o.split()[-1] == b for o in opts_lower)) or (
                        ans_last == b and any(o.split()[-1] == a for o in opts_lower)
                    ):
                        msg = f"[{eid} {word}] Q{q_idx} ambiguous option pair ({a}/{b}) in {opts}"
                        if is_exam_mcq and q_idx == 0:
                            warnings.append(msg)
                        else:
                            errors.append(msg)

                is_particle_q = is_particle_only(opts)
                if not is_exam_mcq and not is_particle_q:
                    authored_exceptions.append((f"{eid}#s{q_idx}", word, opts))
                elif is_particle_q:
                    sent_tokens = set(re.findall(r"[a-z]+", blank_sent.lower()))
                    v_forms = base_verb_forms(word)
                    if not (sent_tokens & v_forms):
                        missing_verb_warnings.append(f"[{eid} {word}] Q{q_idx} missing verb form in: {blank_sent}")

        for i_a in range(len(q_list)):
            for i_b in range(i_a + 1, len(q_list)):
                sa = q_list[i_a].get("sentenceWithBlank", "")
                sb = q_list[i_b].get("sentenceWithBlank", "")
                if jaccard(sa, sb) >= 0.85:
                    errors.append(f"[{eid} {word}] Sibling questions Q{i_a} & Q{i_b} too similar: {sa} | {sb}")

    if len(authored_exceptions) > 40:
        errors.append(f"Authored non-particle MCQ exceptions ({len(authored_exceptions)}) exceed cap of 40")

    if seen_ids != expected_ids:
        errors.append(f"Canonical ID mismatch: missing={len(expected_ids - seen_ids)}, extra={len(seen_ids - expected_ids)}")

    # Verify groupVerbsMeta.ts consistency
    total_match = re.search(r"export const GROUPVERBS_TOTAL_WORDS = (\d+);", meta_text)
    if not total_match or int(total_match.group(1)) != len(data):
        errors.append("GROUPVERBS_TOTAL_WORDS mismatch in groupVerbsMeta.ts")

    letters_match = re.search(r"GROUPVERBS_LETTERS_META[^=]*=\s*(\[[\s\S]*?\]);\n\nexport const GROUPVERBS_SETS_META", meta_text)
    sets_match = re.search(r"GROUPVERBS_SETS_META[^=]*=\s*(\[[\s\S]*?\]);\s*$", meta_text)
    if not letters_match or not sets_match:
        errors.append("Could not parse letters/sets arrays in groupVerbsMeta.ts")
    else:
        letters_meta = json.loads(letters_match.group(1))
        sets_meta = json.loads(sets_match.group(1))
        if len(letters_meta) != 25:
            errors.append(f"Expected 25 letter groups, found {len(letters_meta)}")
        if sum(s["wordCount"] for s in sets_meta) != len(data):
            errors.append("Sum of set wordCounts != total entries")
        if sum(s.get("questionCount", 0) for s in sets_meta) != total_questions:
            errors.append("Sum of set questionCounts != total questions")
        for s in sets_meta:
            exp_sq = sum(q_count_by_id.get(wid, 0) for wid in s["wordIds"])
            if s.get("questionCount") != exp_sq:
                errors.append(f"Set {s['setNumber']} questionCount {s.get('questionCount')} != {exp_sq}")
        meta_ids_from_sets = [wid for s in sets_meta for wid in s["wordIds"]]
        meta_ids_from_tiers = [wid for l in letters_meta for t in l["tiers"] for s in t["sets"] for wid in s["wordIds"]]
        data_ids = [row["id"] for row in data]
        if meta_ids_from_sets != data_ids or meta_ids_from_tiers != data_ids:
            errors.append("groupVerbsMeta.ts wordIds do not match groupverbs.json order")

        single_set_letters = {"E", "I", "J", "N", "O", "Q", "U", "V", "Y", "Z"}
        two_tier_letters = {"A", "K", "M"}
        rev_by_letter: dict[str, Counter[str]] = {}
        for row in data:
            rev_by_letter.setdefault(row["letter"], Counter())[row.get("baseVerb", "")] += 1
        print("Per-letter tier breakdown:")
        for l in letters_meta:
            ltr = l["letter"]
            fams = {bv: c for bv, c in rev_by_letter.get(ltr, {}).items() if c >= 3}
            exp_rf = len(fams)
            exp_rc = sum((c + 4) // 5 for c in fams.values())
            if l.get("revisionFamilyCount") != exp_rf or l.get("revisionCardCount") != exp_rc:
                errors.append(
                    f"Letter {ltr} revision meta ({l.get('revisionFamilyCount')}/{l.get('revisionCardCount')}) != expected ({exp_rf}/{exp_rc})"
                )
            if ltr in single_set_letters and (l["totalTiers"] != 1 or l["totalSets"] != 1):
                errors.append(f"Letter {ltr} expected totalTiers=1 totalSets=1, got {l['totalTiers']}/{l['totalSets']}")
            if ltr in two_tier_letters and l["totalTiers"] != 2:
                errors.append(f"Letter {ltr} expected totalTiers=2, got {l['totalTiers']}")
            if ltr not in single_set_letters and ltr not in two_tier_letters and l["totalTiers"] != 3:
                errors.append(f"Letter {ltr} expected totalTiers=3, got {l['totalTiers']}")
            for t in l["tiers"]:
                for s in t["sets"]:
                    if s["wordCount"] > 28:
                        errors.append(f"Set {s['setNumber']} ({ltr} T{t['tier']}) exceeds 28 words: {s['wordCount']}")
                    if ltr not in single_set_letters and s["wordCount"] < 12:
                        errors.append(f"Set {s['setNumber']} ({ltr} T{t['tier']}) undersized (<12): {s['wordCount']}")
            t_summary = ", ".join(f"T{t['tier']}={t['totalWords']}w/{[s['wordCount'] for s in t['sets']]}" for t in l["tiers"])
            print(f"  {ltr} ({l['totalWords']:3d}): {t_summary}")

    total_n = len(data) or 1
    print(f"Total entries: {len(data)} (single={single_count}, multi={multi_count}), Total MCQs: {total_questions}")
    print(
        "Tier distribution: "
        + ", ".join(f"T{k}={tier_dist[k]} ({tier_dist[k]*100/total_n:.1f}%)" for k in (1, 2, 3))
    )
    print(f"MCQ correctIndex distribution: {dict(sorted(ans_dist.items()))}")
    print(f"Authored non-particle MCQ exceptions ({len(authored_exceptions)}):")
    for eid_ex, w_ex, opts_ex in authored_exceptions:
        print(f"  EX: [{eid_ex} {w_ex}] {opts_ex}")
    print(f"Missing-verb warnings ({len(missing_verb_warnings)}):")
    for mv in missing_verb_warnings[:50]:
        print("  MV_WARN:", mv)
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
