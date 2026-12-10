import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDIOMS_PATH = os.path.join(ROOT, "src", "data", "idioms.json")
FOREIGN_PATH = os.path.join(ROOT, "src", "data", "foreign.json")
META_PATH = os.path.join(ROOT, "src", "data", "idiomsMeta.ts")

FORBIDDEN_FIELDS = {
    "partOfSpeech",
    "pronunciationEn",
    "pronunciationBn",
    "antonyms",
    "sentenceCompletion",
    "multiSynonyms",
}

BANGLA_RE = re.compile(r"[\u0980-\u09FF]")
LATIN_LETTER_RE = re.compile(r"[A-Za-z]")
VALID_GRAMMAR_ROLES = {"verb", "noun", "adjective", "adverb", "clause"}


def norm_phrase(s: str) -> str:
    s = s.lower().strip()
    s = re.sub(r"\s*\([^)]*\)", "", s)
    s = re.sub(r"[^a-z0-9'\s]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def check_bangla(text: str, ctx: str, errors: list):
    if not text or not BANGLA_RE.search(text):
        errors.append(f"{ctx}: missing Bangla Unicode characters in {text!r}")


def simulate_meaning_distractors(corpus: list, target: dict) -> list:
    target_lower = target["word"].lower()
    lower_syns = {target_lower, *(s.lower() for s in target["synonyms"])}
    meaning_en_lower = target["meaningEn"].lower().strip()
    meaning_bn_lower = target["meaningBn"].lower().strip()

    candidates = []
    for w in corpus:
        if w["id"] == target["id"]:
            continue
        w_lower = w["word"].lower()
        if w_lower == target_lower or w_lower in lower_syns:
            continue
        if any(s.lower() in lower_syns for s in w["synonyms"]):
            continue
        w_en_lower = w["meaningEn"].lower().strip()
        if w_en_lower == meaning_en_lower or w["meaningBn"].lower().strip() == meaning_bn_lower:
            continue
        if target_lower in w_en_lower:
            continue
        candidates.append(w)
    return candidates


def validate_dataset(data: list, source_name: str, id_regex: str, errors: list):
    seen_ids = set()
    seen_phrases = set()
    pat = re.compile(id_regex)

    for idx, item in enumerate(data):
        eid = item.get("id", f"index-{idx}")
        ctx = f"[{source_name} {eid}]"

        if not pat.match(eid):
            errors.append(f"{ctx}: invalid ID format")
        if eid in seen_ids:
            errors.append(f"{ctx}: duplicate ID")
        seen_ids.add(eid)

        if item.get("source") != source_name:
            errors.append(f"{ctx}: wrong source={item.get('source')!r}")

        for f in FORBIDDEN_FIELDS:
            if f in item:
                errors.append(f"{ctx}: forbidden field {f!r} present")

        word = (item.get("word") or "").strip()
        if not word:
            errors.append(f"{ctx}: empty word")
        np = norm_phrase(word)
        if np in seen_phrases:
            errors.append(f"{ctx}: duplicate normalized phrase {word!r}")
        seen_phrases.add(np)

        m_en = (item.get("meaningEn") or "").strip()
        m_bn = (item.get("meaningBn") or "").strip()
        if not m_en:
            errors.append(f"{ctx}: empty meaningEn")
        check_bangla(m_bn, f"{ctx} meaningBn", errors)

        syns = item.get("synonyms")
        if not isinstance(syns, list):
            errors.append(f"{ctx}: synonyms must be list")
        else:
            for s in syns:
                if not isinstance(s, str) or not s.strip():
                    errors.append(f"{ctx}: invalid synonym {s!r}")
                elif s.strip().lower() == word.lower():
                    errors.append(f"{ctx}: synonym duplicates word {s!r}")

        exs = item.get("examples")
        if not isinstance(exs, list) or len(exs) != 2:
            errors.append(f"{ctx}: examples must have length 2")
        else:
            for ex_i, ex in enumerate(exs):
                en = (ex.get("en") or "").strip()
                bn = (ex.get("bn") or "").strip()
                if not en or not LATIN_LETTER_RE.search(en):
                    errors.append(f"{ctx} ex[{ex_i}]: invalid English example {en!r}")
                check_bangla(bn, f"{ctx} ex[{ex_i}].bn", errors)

        if item.get("grammarRole") not in VALID_GRAMMAR_ROLES:
            errors.append(f"{ctx}: invalid or missing grammarRole={item.get('grammarRole')!r}")

        if source_name == "foreign":
            if not (item.get("origin") or "").strip():
                errors.append(f"{ctx}: missing origin")
            if item.get("indexInSource") != idx + 1:
                errors.append(f"{ctx}: non-contiguous indexInSource={item.get('indexInSource')}")
        else:
            letter = item.get("letter")
            if not letter or len(letter) != 1 or letter == "X" or not ("A" <= letter <= "Z"):
                errors.append(f"{ctx}: invalid letter {letter!r}")
            if item.get("tier") not in (1, 2, 3):
                errors.append(f"{ctx}: invalid tier {item.get('tier')!r}")
            if not isinstance(item.get("tierSetNumber"), int) or item["tierSetNumber"] < 1:
                errors.append(f"{ctx}: invalid tierSetNumber")

        distractors = simulate_meaning_distractors(data, item)
        if len(distractors) < 3:
            errors.append(f"{ctx}: only {len(distractors)} Mode 1 distractors available")

    return seen_phrases


def main():
    errors = []
    foreign = json.load(open(FOREIGN_PATH, encoding="utf-8"))
    idioms = json.load(open(IDIOMS_PATH, encoding="utf-8"))

    foreign_phrases = validate_dataset(foreign, "foreign", r"^foreign-\d{3}$", errors)
    idiom_phrases = validate_dataset(idioms, "idioms", r"^idioms-\d{4}$", errors)

    overlap = foreign_phrases & idiom_phrases
    if overlap:
        errors.append(f"Cross-corpus duplicate phrases between idioms & foreign: {sorted(overlap)}")

    # Verify idiomsMeta.ts matches JSON IDs
    meta_text = open(META_PATH, encoding="utf-8").read()
    m_cat = re.search(r"IDIOMS_LETTERS_META:\s*IdiomLetterMeta\[\]\s*=\s*(\[.*\]);\s*\n\nexport const IDIOMS_SETS_META", meta_text, re.S)
    m_for = re.search(r"FOREIGN_SETS_META:\s*ForeignSetMeta\[\]\s*=\s*(\[.*\]);\s*$", meta_text, re.S)
    if not m_cat or not m_for:
        errors.append("Could not parse IDIOMS_LETTERS_META or FOREIGN_SETS_META in idiomsMeta.ts")
    else:
        letters_meta = json.loads(m_cat.group(1))
        foreign_meta = json.loads(m_for.group(1))

        if any(l["letter"] == "X" for l in letters_meta):
            errors.append("idiomsMeta.ts contains forbidden letter X")

        ready_ids_meta = []
        for l in letters_meta:
            for t in l["tiers"]:
                for s in t["sets"]:
                    if s["ready"]:
                        ready_ids_meta.extend(s["wordIds"])
        idiom_ids_json = [x["id"] for x in idioms]
        if ready_ids_meta != idiom_ids_json:
            errors.append(f"idiomsMeta.ts ready wordIds ({len(ready_ids_meta)}) != idioms.json ({len(idiom_ids_json)})")

        for_ids_meta = [wid for s in foreign_meta for wid in s["wordIds"]]
        for_ids_json = [x["id"] for x in foreign]
        if for_ids_meta != for_ids_json:
            errors.append(f"idiomsMeta.ts foreign wordIds ({len(for_ids_meta)}) != foreign.json ({len(for_ids_json)})")

        total_catalog = sum(l["totalWords"] for l in letters_meta)
        ready_letters = [l["letter"] for l in letters_meta if l["ready"]]
        pending_letters = [l["letter"] for l in letters_meta if not l["ready"]]
        print(f"Foreign Phrases: {len(foreign)} entries across {len(foreign_meta)} sets")
        print(f"Idioms Catalog: {total_catalog} total entries across {len(letters_meta)} letters")
        print(f"Idioms Curated Ready ({len(ready_letters)} letters {ready_letters}): {len(idioms)} entries")
        print(f"Idioms Pending ({len(pending_letters)} letters): {pending_letters}")
        print(f"With-synonyms count: foreign={sum(1 for x in foreign if x['synonyms'])}/{len(foreign)}, idioms={sum(1 for x in idioms if x['synonyms'])}/{len(idioms)}")
        for name, ds in (("idioms", idioms), ("foreign", foreign)):
            counts = {r: sum(1 for x in ds if x.get("grammarRole") == r) for r in ("verb", "noun", "adjective", "adverb", "clause")}
            print(f"GrammarRole ({name}): {counts}")

    if errors:
        print(f"\nFAILED with {len(errors)} error(s):")
        for e in errors[:50]:
            print("  -", e)
        sys.exit(1)

    print("\nALL VALIDATIONS PASSED (0 errors).")


if __name__ == "__main__":
    main()
