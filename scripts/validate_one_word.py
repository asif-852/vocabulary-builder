#!/usr/bin/env python3
"""Merge and validate all One Word Substitution JSON batches into one_word_enhanced.json."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BATCH_DIR = ROOT / "one_word_batches"
OUTPUT_PATH = ROOT / "one_word_enhanced.json"

VALID_POS = {
    "n.",
    "adj.",
    "v.",
    "adv.",
    "n. / adj.",
    "adj. / n.",
    "n. / v.",
    "v. / n.",
    "adj. / v.",
    "v. / adj.",
    "adj. / adv.",
    "adv. / adj.",
    "adj. / n. / v.",
    "n. / adj. / adv.",
    "phrase",
}

VALID_BN_REDUPLICATIONS = {
    "ছোট", "ধীরে", "টুকরো", "ধাপে", "খুঁটিয়ে", "মনে", "কানায়",
    "একটু", "সাথে", "হাতে", "ওপর", "কেটে", "খুঁজে", "পরতে",
    "পেতে", "বসে", "আস্তে", "পায়ে", "মাঝে", "দলে", "ভাগে",
    "কুহু", "প্যাঁক", "মিউ", "ভ্যা", "কা", "ঘ্যাঙর", "ক্যাঁক",
    "কক", "হুক্কা", "চিঁ", "ফোঁস", "সোঁ", "শব্দে", "অনেক",
    "ভাসা", "থেমে", "গোঁ", "ঘোঁৎ", "ঘেউ", "কর",
}

BANNED_TYPOS = [
    r"\bSubsitution\b",
    r"\bfiles an aeroplane\b",
    r"\bdose not\b",
    r"\bEpicura\b",
    r"\bharvivore\b",
    r"\bworthlers\b",
    r"\bWheel Wright\b",
]

CONFIDENTIALITY_PATTERNS = [
    r"Master\s+English",
    r"CamScanner",
    r"\b\d+(st|nd|rd|th)\s+BCS\b",
    r"\bBank-\d{2}\b",
    r"\bDU\s*\([A-Z]\)",
    r"\bRU\s*\([A-Z]\)",
    r"\bCU\s*\([A-Z]\)",
    r"\bJU\s*\([A-Z]\)",
    r"\bJnU\s*\([A-Z]\)",
]

BIJOY_CHAR_RE = re.compile(r"[\u00C0-\u00FF‡†¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]")

CORE_STANDARD_REQUIRED = [
    # Group 1: persons_roles
    "advocate", "ambassador", "anthropologist", "arbitrator", "archaeologist", "architect",
    "archer", "astrologer", "astronomer", "auctioneer", "author", "butcher", "carpenter",
    "cartographer", "civil servant", "cobbler", "colleague", "compositor", "confectioner",
    "conjurer", "curator", "diplomat", "drover", "druggist", "entrepreneur", "fishmonger",
    "florist", "funambulist", "geologist", "graphologist", "greengrocer", "hawker",
    "janitor", "jockey", "journalist", "juggler", "lexicographer", "librarian", "linguist",
    "mayor", "meteorologist", "mimic", "novelist", "ombudsman", "palmist", "pedagogue",
    "philatelist", "pilot", "playwright", "plenipotentiary", "plumber", "polyglot",
    "porter", "potter", "prophet", "puppeteer", "ringmaster", "sculptor", "solicitor",
    "spokesman", "stenographer", "tanner", "usurer", "vintner", "wheelwright", "witness",
    # Group 2: persons_character
    "accomplice", "alien", "foreigner", "altruist", "amateur", "ambidextrous", "anarchist",
    "angler", "autocrat", "bankrupt", "insolvent", "beggar", "bellicose", "bibliophile",
    "bourgeois", "bully", "connoisseur", "contemporary", "conversationalist", "cosmopolitan",
    "credulous", "dandy", "die-hard", "stalwart", "eccentric", "egocentric", "egoist",
    "egomaniac", "elite", "emigrant", "expatriate", "epicure", "epicurean", "escapist",
    "exile", "extravagant", "extremist", "extrovert", "fastidious", "fatalist", "felon",
    "feminist", "garrulous", "talkative", "gastronome", "hedonist", "henpecked", "highbrow",
    "immigrant", "impostor", "imposter", "intellectual", "introvert", "itinerant",
    "licentious", "lunatic", "malcontent", "malingerer", "martyr", "maverick", "mendicant",
    "militant", "misandrist", "misanthrope", "misanthropist", "misogamist", "misogynist",
    "misologist", "mountebank", "netizen", "noctambulist", "nomad", "novice", "optimist",
    "orator", "parvenu", "patriot", "pedestrian", "pessimist", "philanderer",
    "philanthropist", "philistine", "philogynist", "phlegmatic", "predecessor", "prodigy",
    "profiteer", "prostitute", "psychopath", "raconteur", "refugee", "reticent",
    "ringleader", "saboteur", "sadist", "samaritan", "scavenger", "sceptic", "shoplifter",
    "snob", "somnambulist", "sot", "stickler", "stoic", "successor", "taciturn",
    "teetotaler", "terrorist", "tout", "traitor", "truant", "vegetarian", "veteran",
    # Group 3: medical_health
    "abortion", "ailment", "amnesia", "amputation", "anaemia", "anaesthetic", "anodyne",
    "antibiotic", "antidote", "antiseptic", "cardiologist", "dermatologist",
    "gynaecologist", "hypermetropia", "incurable", "insomnia", "intern", "interne",
    "malignancy", "myopia", "nephrologist", "neurologist", "oculist", "ophthalmologist",
    "oncologist", "optician", "orthopaedist", "orthopedist", "paediatrician", "panacea",
    "placebo", "psychiatrist", "radiologist", "sedative", "surgeon",
    # Group 4: religion_belief
    "agnostic", "aisle", "altar", "apostate", "atheist", "bigot", "bigotry",
    "fanaticism", "blasphemy", "cassock", "heresy", "heretic", "iconoclasm",
    "iconoclast", "idolater", "idolatry", "infidel", "monotheism", "monotheist",
    "mystic", "pantheism", "pantheist", "pilgrim", "polytheism", "polytheist",
    "pulpit", "renegade", "scripture", "sermon", "superstition", "theist",
    # Group 5: study_science
    "anatomy", "anthropology", "apiculture", "aquaculture", "arboriculture",
    "archaeology", "aviculture", "calligraphy", "chronology", "cosmology", "cytology",
    "demography", "ecology", "endocrinology", "entomology", "ethnology", "etymology",
    "exobiology", "genetics", "geology", "geriatrics", "graphology", "gynaecology",
    "haematology", "horticulture", "hydrology", "kinetics", "lexicography", "linguistics",
    "meteorology", "morphology", "mythology", "neurology", "obstetrics", "oncology",
    "ornithology", "orthopaedics", "paediatrics", "pathology", "pedagogy", "petrology",
    "philology", "phonetics", "phonology", "phrenology", "physiology", "pisciculture",
    "psychiatry", "psychoanalysis", "psychotherapy", "semantics", "sericulture", "syntax",
    "theology", "viticulture",
    # Group 6: government_politics
    "abrogate", "amnesty", "anarchy", "androcracy", "aristocracy", "armistice",
    "autocracy", "autonomy", "bipartisan", "blue-book", "bureaucracy", "capitalism",
    "communism", "conservative", "coup", "democracy", "despotism", "dictatorship",
    "diplomacy", "electorate", "embargo", "embassy", "espionage", "imperialism",
    "judiciary", "jurisdiction", "legislature", "liberal", "manifesto", "meritocracy",
    "monarchy", "mutiny", "oligarchy", "pantisocracy", "plebiscite", "plutocracy",
    "police state", "protocol", "putsch", "radical", "red-tapism", "repeal", "sabotage",
    "secular", "sovereignty", "theocracy", "tribunal", "truce",
    # Group 7: killing_death
    "autopsy", "post-mortem", "carcass", "corpse", "ecocide", "exhume", "fratricide",
    "genocide", "hearse", "herbicide", "holocaust", "homicide", "infanticide",
    "insecticide", "matricide", "pallbearer", "parricide", "patricide", "pesticide",
    "regicide", "sororicide", "suicide", "uxoricide",
    # Group 8: literary_speech
    "agenda", "album", "autobiography", "bibliography", "biography", "cacophony",
    "cliché", "corpus", "corrigendum", "dialogue", "diary", "dictionary", "dictum",
    "directory", "elegy", "encyclopaedia", "epigram", "epigraph", "epilogue", "episode",
    "epitaph", "equivocation", "extempore", "glossary", "graffiti", "innuendo",
    "jargon", "ledger", "maiden speech", "manuscript", "memorandum", "monologue",
    "myth", "officialese", "parse", "plagiarism", "platitude", "postscript",
    "pseudonym", "rhetoric", "slang", "solecism", "thesaurus", "verbatim", "verbose",
    # Group 9: places_venues
    "apiary", "aquarium", "archipelago", "asylum", "auditorium", "aviary", "boutique",
    "brewery", "burrow", "cantonment", "catacombs", "cellar", "cockpit", "cowshed",
    "dairy", "den", "domicile", "dray", "edifice", "el dorado", "elysium", "garage",
    "granary", "habitat", "hangar", "hinterland", "hutch", "isthmus", "kennel",
    "kindergarten", "laboratory", "laundry", "lavatory", "library", "mint", "mortuary",
    "museum", "orchard", "orphanage", "pen", "peninsula", "pitch", "quay", "resort",
    "stable", "studio", "sty", "tannery", "utopia",
    # Group 10: marriage_family
    "alimony", "ancestor", "androgynous", "androphile", "bachelor", "barren", "bastard",
    "illegitimate", "bigamy", "bride", "bridegroom", "dower", "dowry", "gynandry",
    "heterosexual", "homosexual", "kindred", "maternity", "matriarch", "matrimony",
    "matron", "misogamy", "misogyny", "monogamy", "paramour", "philogyny", "polyandry",
    "polygamy", "posterity", "spinster", "virgin", "widow", "widower",
    # Group 11: capability_adjectives
    "audible", "brittle", "fragile", "contagious", "durable", "edible", "flexible",
    "malleable", "illegible", "impenetrable", "imperceptible", "impossible",
    "impracticable", "inaccessible", "unapproachable", "inadmissible", "inapplicable",
    "inaudible", "inconceivable", "incorrigible", "incredible", "unbelievable",
    "indefatigable", "indefensible", "indelible", "ineradicable", "indisputable",
    "indivisible", "ineligible", "inexhaustible", "inexplicable", "inexpressible",
    "infallible", "infectious", "inflammable", "inimitable", "insoluble",
    "insurmountable", "insuperable", "invincible", "unconquerable", "impregnable",
    "invisible", "irreconcilable", "irrecoverable", "irreparable", "irreproachable",
    "irresistible", "irrevocable", "opaque", "rejected", "tangible", "transparent",
    "unalterable", "unavoidable", "inevitable", "unbearable", "unendurable",
    "intolerable", "uncontrollable", "incontrollable", "unintelligible",
    "incomprehensible", "unjustifiable", "unmanageable", "unquestionable", "vulnerable",
    # Group 12: animals_nature
    "amphibian", "aquatic", "bonsai", "camouflage", "cannibal", "carnivore",
    "carnivorous", "deciduous", "ecosystem", "fauna", "flora", "graminivorous",
    "gregarious", "herbivore", "herbivorous", "mammal", "neuter", "omnivore",
    "ruminant", "topiary", "zoonotic",
    # Group 13: phobias_manias
    "agoraphobia", "bibliophobia", "claustrophobia", "hydrophobia", "kleptomania",
    "megalomania", "narcissism", "neurotic", "paranoia", "paranoid", "phobia",
    "xenophobia",
    # Group 14: time_numbers_omni
    "adolescent", "adolescence", "anniversary", "biannual", "bicameral", "biennial",
    "centenarian", "centenary", "dawn", "decade", "decennial", "denarian", "dotage",
    "dusk", "eclipse", "heptagon", "infancy", "jubilee", "microsecond", "millennium",
    "nonagenarian", "octagon", "octave", "octogenarian", "omnibus", "omnipotent",
    "omnipresent", "omniscient", "omnivorous", "perpetual", "quadragenarian",
    "quinquagenarian", "senility", "septuagenarian", "sexagenarian", "siesta",
    "supercentenarian", "tertiary", "transient", "tricenarian", "twilight", "vicenarian",
    # Group 15: modern_economy_tech
    "blue chip", "brainstorming", "duty", "foreclosure", "glocalization", "pecuniary",
    "stagflation", "windfall",
    # Group 16: miscellaneous
    "adjourn", "adulteration", "alluring", "ambiguous", "anonymous", "antisocial",
    "axiomatic", "bargain", "beneficiary", "benevolence", "blockbuster", "capricious",
    "centrifugal", "centripetal", "chauvinism", "chequered", "chivalrous", "cohesive",
    "coma", "conscientious", "contingent", "convene", "corps", "culinary", "déjà vu",
    "dessert", "dilemma", "disparity", "duet", "emblem", "empirical", "epitome",
    "erratic", "etiquette", "exodus", "fast track", "fatal", "flamboyant", "fortitude",
    "gratis", "hallucination", "handicapped", "honorary", "horizon", "hypothetical",
    "ignorance", "ignorant", "illiterate", "illusory", "inauguration", "infinity",
    "itinerary", "juvenile delinquency", "lame duck", "league", "literacy", "lullaby",
    "maiden voyage", "masochism", "mayhem", "mediocre", "memento", "midas touch",
    "milieu", "monotonous", "musk", "mutation", "namesake", "nepotism", "nomenclature",
    "obnoxious", "obscure", "obsequious", "obsolete", "open question", "pneumatic",
    "posthumous", "premature judgement", "prerogative", "pretentious", "procrastinate",
    "querulous", "razzmatazz", "rendezvous", "sadism", "scourge", "servile", "sinecure",
    "solo", "sophisticated", "specious", "stupor", "supercilious", "supernatural",
    "telepathy", "temperate", "tenacious", "tribute", "unequivocal", "unprecedented",
    "unsociable", "unwavering", "urbane", "venal", "versatile", "vortex", "wick", "wink",
]

CORE_SOUNDS_REQUIRED = [
    ("apes", "gibber"), ("asses", "bray"), ("bears", "growl"), ("bees", "hum"),
    ("birds", "sing"), ("bulls", "bellow"), ("cats", "mew"), ("cattle", "low"),
    ("cocks", "crow"), ("crows", "caw"), ("cuckoos", "coo"), ("dogs", "bark"),
    ("doves", "coo"), ("ducks", "quack"), ("elephants", "trumpet"), ("flies", "buzz"),
    ("foxes", "yelp"), ("frogs", "croak"), ("geese", "cackle"), ("goats", "bleat"),
    ("hens", "cackle"), ("hogs", "grunt"), ("horses", "neigh"), ("jackals", "howl"),
    ("kittens", "mew"), ("lambs", "bleat"), ("larks", "sing"), ("lions", "roar"),
    ("mice", "squeak"), ("monkeys", "chatter"), ("nightingales", "sing"),
    ("oceans", "roar"), ("owls", "hoot"), ("parrots", "talk"), ("peacocks", "scream"),
    ("pigs", "grunt"), ("ravens", "croak"), ("rooks", "caw"), ("serpents", "hiss"),
    ("sheep", "bleat"), ("swallows", "twitter"), ("swans", "cry"), ("tigers", "growl"),
    ("wolves", "howl"),
    # 4 MCQ natural sounds
    ("rain", "patter"), ("leaves", "rustle"), ("clocks", "tick"), ("bells", "jingle"),
]

CORE_YOUNG_REQUIRED = [
    ("fish", "fry"), ("goat", "kid"), ("dog", "puppy"), ("hen (young female)", "pullet"),
    ("pig", "piglet"), ("cat", "kitten"), ("duck", "duckling"), ("sheep", "lamb"),
    ("frog", "tadpole"), ("swan", "cygnet"), ("horse", "foal"), ("deer", "fawn"),
    ("butterfly", "caterpillar"), ("goose", "gosling"), ("bear", "cub"), ("cow", "calf"),
    ("hen / fowl", "chick"),
]

CORE_ROOTS_REQUIRED = [
    "andro", "gyny", "anthrop", "phile", "mis", "cide", "omni", "auto", "patri",
    "matri", "gamy", "theo", "pisci", "graph", "vorous", "biblio", "bio", "hydro",
    "phobia", "mono", "bi", "poly", "ambulist",
]


def expand_headword_variants(hw: str) -> set[str]:
    """Expand slash variants into normalized lowercase tokens for coverage matching."""
    s = re.sub(r"\s+", " ", hw.strip().lower())
    forms = {s}
    for part in s.split("/"):
        p = part.strip()
        if p:
            forms.add(p)
    return forms


def check_text_hygiene(label: str, text: str, errors: list[str], *, check_bn: bool = False) -> None:
    """Validate confidentiality, typos, and optional Bengali script hygiene."""
    for pat in CONFIDENTIALITY_PATTERNS:
        if re.search(pat, text, flags=re.IGNORECASE):
            errors.append(f"{label} violates source confidentiality ({pat}): {text!r}")
    for pat in BANNED_TYPOS:
        if re.search(pat, text):
            errors.append(f"{label} contains banned typo ({pat}): {text!r}")
    if check_bn:
        if not re.search(r"[\u0980-\u09FF]", text):
            errors.append(f"{label} lacks Bengali Unicode characters: {text!r}")
        if BIJOY_CHAR_RE.search(text):
            errors.append(f"{label} contains suspect Bijoy/Latin mojibake in Bengali: {text!r}")
        stripped = text.strip()
        if stripped.startswith("(") and stripped.endswith(")"):
            errors.append(f"{label} has outer wrapping parentheses: {text!r}")
        bn_words = re.findall(r"[\u0980-\u09FF]+", text)
        for a, b in zip(bn_words, bn_words[1:]):
            if a == b and a not in VALID_BN_REDUPLICATIONS:
                errors.append(f"{label} has repeated consecutive Bangla word '{a}': {text!r}")


def main() -> int:
    batch_files = sorted(BATCH_DIR.glob("batch_*.json"))
    if len(batch_files) != 10:
        print(f"ERROR: Expected 10 batch files in {BATCH_DIR}, found {len(batch_files)}")
        return 1

    groups_by_id: dict[str, dict] = {}
    extensions: list[dict] = []
    roots_appendix: list[dict] = []
    errors: list[str] = []

    for bf in batch_files:
        data = json.loads(bf.read_text(encoding="utf-8"))
        for g in data.get("groups", []):
            gid = g.get("id")
            if not gid:
                errors.append(f"{bf.name}: group missing id")
                continue
            if gid in groups_by_id:
                errors.append(f"{bf.name}: duplicate group id '{gid}'")
            groups_by_id[gid] = g
        extensions.extend(data.get("groupExtensions", []))
        roots_appendix.extend(data.get("rootsAppendix", []))

    for ext in extensions:
        gid = ext.get("id")
        if gid not in groups_by_id:
            errors.append(f"groupExtension targets unknown group '{gid}'")
            continue
        groups_by_id[gid]["entries"].extend(ext.get("entries", []))

    groups = sorted(groups_by_id.values(), key=lambda g: g["order"])
    if len(groups) != 18:
        errors.append(f"Expected 18 groups, found {len(groups)}")

    seen_exact: dict[str, str] = {}
    seen_norm: dict[str, str] = {}
    variant_to_entry: dict[str, dict] = {}

    total_standard = 0
    total_table = 0
    core_entries = 0
    total_notes = 0

    for g in groups:
        for req_k in ("id", "order", "title", "shortTitle", "subtitle", "layout"):
            if not g.get(req_k):
                errors.append(f"Group '{g.get('id')}' missing '{req_k}'")
        gid = g["id"]
        check_text_hygiene(f"group[{gid}].title", g["title"], errors)
        check_text_hygiene(f"group[{gid}].subtitle", g["subtitle"], errors)

        notes = g.get("notes", [])
        total_notes += len(notes)
        for n_idx, note in enumerate(notes, 1):
            if not note.get("title") or not note.get("body"):
                errors.append(f"Group '{gid}' note #{n_idx} missing title/body")
            else:
                check_text_hygiene(f"group[{gid}].note[{n_idx}].title", note["title"], errors)
                check_text_hygiene(f"group[{gid}].note[{n_idx}].body", note["body"], errors)

        if g["layout"] == "standard":
            entries = g.get("entries", [])
            if not entries:
                errors.append(f"Standard group '{gid}' has no entries")
                continue
            entries.sort(key=lambda e: e["headword"].lower())
            total_standard += len(entries)

            for idx, entry in enumerate(entries):
                for key in ("headword", "pos", "definition", "meaningBn", "example", "isCoreExam"):
                    if key not in entry:
                        errors.append(f"Group '{gid}' entry #{idx} missing '{key}'")
                        continue
                hw = entry["headword"].strip()
                pos = entry["pos"].strip()
                defn = entry["definition"].strip()
                bn = entry["meaningBn"].strip()
                ex = entry["example"].strip()

                if pos not in VALID_POS:
                    errors.append(f"[{gid}] '{hw}' invalid pos: '{pos}'")
                if not defn or len(defn.split()) < 2:
                    errors.append(f"[{gid}] '{hw}' definition too short: '{defn}'")
                if not ex.endswith((".", "?", "!", ".'", '."', "?'", '?"', "!'", '!"')):
                    errors.append(f"[{gid}] '{hw}' example lacks terminal punctuation: '{ex}'")
                if len(ex.split()) < 6:
                    errors.append(f"[{gid}] '{hw}' example too short (<6 words): '{ex}'")

                check_text_hygiene(f"[{gid}] '{hw}'.headword", hw, errors)
                check_text_hygiene(f"[{gid}] '{hw}'.definition", defn, errors)
                check_text_hygiene(f"[{gid}] '{hw}'.meaningBn", bn, errors, check_bn=True)
                check_text_hygiene(f"[{gid}] '{hw}'.example", ex, errors)

                exact_key = hw.lower()
                if exact_key in seen_exact:
                    errors.append(f"Duplicate exact headword '{hw}' in '{gid}' and '{seen_exact[exact_key]}'")
                seen_exact[exact_key] = gid

                norm_key = re.sub(r"\s+", " ", re.sub(r"[()]", "", exact_key)).strip()
                if norm_key in seen_norm:
                    errors.append(f"Duplicate normalized headword '{hw}' in '{gid}' and '{seen_norm[norm_key]}'")
                seen_norm[norm_key] = gid

                for v in expand_headword_variants(hw):
                    if v not in variant_to_entry or v == exact_key:
                        variant_to_entry[v] = entry

                if entry["isCoreExam"]:
                    core_entries += 1

        elif g["layout"] == "pair_table":
            subsections = g.get("subsections", [])
            if not subsections:
                errors.append(f"Pair-table group '{gid}' missing subsections")
                continue
            seen_rows: set[tuple[str, str]] = set()
            for s_idx, sub in enumerate(subsections, 1):
                for key in ("title", "col1Header", "col2Header", "rows"):
                    if not sub.get(key):
                        errors.append(f"[{gid}] subsection #{s_idx} missing '{key}'")
                for r_idx, row in enumerate(sub.get("rows", []), 1):
                    for key in ("subjectEn", "subjectBn", "termEn", "termBn", "isCoreExam"):
                        if key not in row:
                            errors.append(f"[{gid}] sub#{s_idx} row#{r_idx} missing '{key}'")
                    subj_en = row["subjectEn"].strip()
                    subj_bn = row["subjectBn"].strip()
                    term_en = row["termEn"].strip()
                    term_bn = row["termBn"].strip()
                    pair_key = (subj_en.lower(), term_en.lower())
                    if pair_key in seen_rows:
                        errors.append(f"[{gid}] duplicate pair row: {pair_key}")
                    seen_rows.add(pair_key)
                    check_text_hygiene(f"[{gid}] row({subj_en}).subjectEn", subj_en, errors)
                    check_text_hygiene(f"[{gid}] row({subj_en}).subjectBn", subj_bn, errors, check_bn=True)
                    check_text_hygiene(f"[{gid}] row({subj_en}).termEn", term_en, errors)
                    check_text_hygiene(f"[{gid}] row({subj_en}).termBn", term_bn, errors, check_bn=True)
                    total_table += 1
                    if row["isCoreExam"]:
                        core_entries += 1
        else:
            errors.append(f"Unknown layout '{g['layout']}' in group '{gid}'")

    # Roots appendix checks
    if not roots_appendix:
        errors.append("Missing rootsAppendix")
    seen_roots: set[str] = set()
    for idx, r in enumerate(roots_appendix, 1):
        for key in ("root", "origin", "meaningEn", "meaningBn", "examples", "isCoreExam"):
            if key not in r:
                errors.append(f"Root #{idx} missing '{key}'")
        rk = r["root"].strip().lower()
        if rk in seen_roots:
            errors.append(f"Duplicate root '{r['root']}'")
        seen_roots.add(rk)
        check_text_hygiene(f"root[{r['root']}].meaningEn", r["meaningEn"], errors)
        check_text_hygiene(f"root[{r['root']}].meaningBn", r["meaningBn"], errors, check_bn=True)
        check_text_hygiene(f"root[{r['root']}].examples", r["examples"], errors)

    # Core Standard Coverage Check
    missing_core = []
    non_core_flag = []
    for req in CORE_STANDARD_REQUIRED:
        ent = variant_to_entry.get(req)
        if not ent:
            missing_core.append(req)
        elif not ent["isCoreExam"]:
            non_core_flag.append(f"{req} ({ent['headword']})")
    if missing_core:
        errors.append(f"Missing {len(missing_core)} Core Exam standard items: {missing_core}")
    if non_core_flag:
        errors.append(f"{len(non_core_flag)} Core items have isCoreExam=false: {non_core_flag}")

    # Core Sounds Check
    sounds_group = groups_by_id.get("sounds", {})
    sound_rows = [
        (r["subjectEn"].lower(), r["termEn"].lower(), r["isCoreExam"])
        for sub in sounds_group.get("subsections", [])
        for r in sub.get("rows", [])
    ]
    for subj_req, term_req in CORE_SOUNDS_REQUIRED:
        matched = any(subj_req in s and term_req in t and is_c for s, t, is_c in sound_rows)
        if not matched:
            errors.append(f"Missing Core sound pair ({subj_req} -> {term_req})")

    # Core Young Ones Check
    young_group = groups_by_id.get("young_and_collective", {})
    young_rows = [
        (r["subjectEn"].lower(), r["termEn"].lower(), r["isCoreExam"])
        for sub in young_group.get("subsections", [])[:1]
        for r in sub.get("rows", [])
    ]
    for subj_req, term_req in CORE_YOUNG_REQUIRED:
        matched = any(subj_req in s and term_req in t and is_c for s, t, is_c in young_rows)
        if not matched:
            errors.append(f"Missing Core young-one pair ({subj_req} -> {term_req})")

    # Core Roots Check
    root_strings = [r["root"].lower() for r in roots_appendix if r.get("isCoreExam")]
    for r_req in CORE_ROOTS_REQUIRED:
        if not any(r_req in rs for rs in root_strings):
            errors.append(f"Missing Core root '{r_req}' (with isCoreExam=true)")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for e in errors[:50]:
            print("  -", e)
        return 1

    total_entries = total_standard + total_table
    merged = {
        "metadata": {
            "title": "One Word Substitution — Enhanced Edition",
            "totalEntries": total_entries,
            "totalStandardEntries": total_standard,
            "totalTableEntries": total_table,
            "coreExamEntries": core_entries,
            "newlyAddedEntries": total_entries - core_entries,
            "totalGroups": len(groups),
            "totalRoots": len(roots_appendix),
            "totalNotes": total_notes,
        },
        "groups": groups,
        "rootsAppendix": roots_appendix,
    }
    OUTPUT_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("VALIDATION PASSED: 0 errors")
    print(f"  Total entries          : {total_entries}")
    print(f"  Standard entries       : {total_standard}")
    print(f"  Pair-table entries     : {total_table}")
    print(f"  Core exam entries      : {core_entries}")
    print(f"  Newly added entries    : {total_entries - core_entries}")
    print(f"  Thematic groups        : {len(groups)}")
    print(f"  Contrast & exam notes  : {total_notes}")
    print(f"  Bonus roots (Appendix) : {len(roots_appendix)}")
    print(f"  Output written to      : {OUTPUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
