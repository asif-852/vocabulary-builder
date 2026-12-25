#!/usr/bin/env python3
"""Comprehensive mechanical integrity validator for the three core vocab JSON datasets.

Validates:
  - src/data/gre333.json     (333 entries, 20/set, 17 sets)
  - src/data/wordsmart1.json (833 entries, 25/set, 34 sets)
  - src/data/wordsmart2.json (848 entries, 25/set, 34 sets)

Checks:
  1. Schema, required/optional fields, types, ID continuity, setNumber/indexInSource,
     duplicate headwords (within and across sources).
  2. partOfSpeech against allowed standard set.
  3. pronunciationEn and pronunciationBn presence, encoding, and sanity.
  4. Exactly 2 examples with non-empty en/bn; headword/inflection present in each en;
     no outer wrapping parentheses in examples[*].bn.
  5. sentenceCompletion: exact single '_____' blank, 5 unique options, valid correctIndex,
     per-source correctIndex balance, headword/inflection match on correct option,
     optionMeaningsBn length/content, explanationEn, sentenceTranslationBn.
  6. synonyms/antonyms: 3-4 each, internal uniqueness, no syn/ant overlap, no headword
     or obvious derivative in synonyms/antonyms/meaningEn, cross-entry duplicate/conflict audit.
  7. multiSynonyms: option counts, unique options, true synonym count consistency,
     isSynonym consistency against synonyms/antonyms and corpus synonym graph.
  8. Bengali & English text hygiene: Bijoy/mojibake markers, unexpected Latin letters in
     Bengali fields, em dashes (U+2014), outer parens in examples[*].bn, length bounds,
     stray whitespace, broken combining sequences.
  9. Exact Python port of src/data/index.ts distractor & question generators
     (hashString, deterministicShuffle, selectDiverseDistractors, getMeaningDistractors,
     getSingleSynonymQuestion, getSingleAntonymQuestion, getMultiSynonymOptions)
     simulated across every entry with cross-corpus conflict detection.

Read-only with respect to repository files; writes reports only to --report-dir.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from apply_f1_curation import DUAL_POS_ALLOWLIST

DATA_DIR = REPO_ROOT / "src" / "data"
DEFAULT_REPORT_DIR = Path(
    r"C:\Users\asifa\.gemini\antigravity-cli\brain\e23e5a16-3e66-470c-97ed-09345ea99a96\scratch"
)

SOURCES_SPEC: dict[str, dict[str, Any]] = {
    "gre333": {
        "file": DATA_DIR / "gre333.json",
        "expected_count": 333,
        "words_per_set": 20,
        "total_sets": 17,
        "last_set_words": 13,
    },
    "wordsmart1": {
        "file": DATA_DIR / "wordsmart1.json",
        "expected_count": 833,
        "words_per_set": 25,
        "total_sets": 34,
        "last_set_words": 8,
    },
    "wordsmart2": {
        "file": DATA_DIR / "wordsmart2.json",
        "expected_count": 848,
        "words_per_set": 25,
        "total_sets": 34,
        "last_set_words": 23,
    },
}

REQUIRED_ENTRY_KEYS = {
    "id",
    "source",
    "setNumber",
    "indexInSource",
    "word",
    "partOfSpeech",
    "pronunciationEn",
    "pronunciationBn",
    "meaningBn",
    "meaningEn",
    "synonyms",
    "antonyms",
    "examples",
    "sentenceCompletion",
    "multiSynonyms",
}
OPTIONAL_ENTRY_KEYS = {
    "isContronym",
    "contronymNote",
    "singleSynonymQuestion",
    "singleAntonymQuestion",
}
ALLOWED_ENTRY_KEYS = REQUIRED_ENTRY_KEYS | OPTIONAL_ENTRY_KEYS
ALLOWED_SINGLE_CHOICE_KEYS = {"options", "correctIndex", "optionMeaningsBn"}

REQUIRED_SC_KEYS = {
    "sentenceWithBlank",
    "options",
    "correctIndex",
    "optionMeaningsBn",
    "explanationEn",
    "sentenceTranslationBn",
}

STANDARD_POS = {"noun", "verb", "adjective", "adverb"}

# Exact port of RARE_POS_POOLS from src/data/index.ts
RARE_POS_POOLS: dict[str, list[dict[str, str]]] = {
    "adverb": [
        {"word": "Ostensibly", "meaningEn": "apparently or purportedly, though not necessarily actually", "meaningBn": "আপাতদৃষ্টিতে বা বাহ্যত"},
        {"word": "Invariably", "meaningEn": "in every case or on every occasion; without exception", "meaningBn": "সর্বদাই বা অপরিবর্তনীয়ভাবে"},
        {"word": "Vehemently", "meaningEn": "in a forceful, passionate, or intensely emotional manner", "meaningBn": "তীব্রভাবে বা প্রবল আবেগের সাথে"},
        {"word": "Deliberately", "meaningEn": "consciously and intentionally; in a careful, unhurried way", "meaningBn": "ইচ্ছাকৃতভাবে বা উদ্দেশ্যপ্রণোদিতভাবে"},
        {"word": "Candidly", "meaningEn": "in an honest, frank, and straightforward manner", "meaningBn": "অকপটে বা স্পষ্টভাবে"},
        {"word": "Reluctantly", "meaningEn": "in an unwilling, hesitant, or disinclined manner", "meaningBn": "অনিচ্ছার সাথে বা দ্বিধাভরে"},
        {"word": "Furtively", "meaningEn": "in a secretive, stealthy way to avoid being noticed", "meaningBn": "গোপনে বা চুপিসারে"},
        {"word": "Lavishly", "meaningEn": "in a rich, extravagant, or overly generous manner", "meaningBn": "অপব্যয়ীভাবে বা বিপুলভাবে"},
        {"word": "Meticulously", "meaningEn": "with extreme care and close attention to every detail", "meaningBn": "খুঁটিনাটিসহ অত্যন্ত যত্নভাবে"},
        {"word": "Abruptly", "meaningEn": "suddenly and unexpectedly; in a curt or brusque manner", "meaningBn": "হঠাৎ করে বা আকস্মিকভাবে"},
        {"word": "Inexorably", "meaningEn": "in a way that cannot be stopped, altered, or resisted", "meaningBn": "অনিবার্যভাবে বা অপ্রতিরোধ্যভাবে"},
        {"word": "Tacitly", "meaningEn": "in a manner understood or implied without being spoken", "meaningBn": "নীরবে বা মৌন সম্মতিতে"},
        {"word": "Begrudgingly", "meaningEn": "in a resentful, envious, or unwilling manner", "meaningBn": "ক্ষোভের সাথে বা অনিচ্ছাকৃতভাবে"},
        {"word": "Scarcely", "meaningEn": "only just; almost not at all; by a narrow margin", "meaningBn": "কদাচিৎ বা প্রায় না বললেই চলে"},
    ],
    "preposition": [
        {"word": "Beneath", "meaningEn": "extending or situated directly under something else", "meaningBn": "নিচে বা তলদেশে"},
        {"word": "Throughout", "meaningEn": "in every part of a place; from start to finish of time", "meaningBn": "সর্বত্র বা সমগ্র সময় জুড়ে"},
        {"word": "Despite", "meaningEn": "without being affected by; in spite of an obstacle", "meaningBn": "সত্ত্বেও বা উপেক্ষা করে"},
        {"word": "Toward", "meaningEn": "in the direction of; approaching a place, time, or goal", "meaningBn": "দিকে বা অভিমুখে"},
        {"word": "Notwithstanding", "meaningEn": "in spite of; without being prevented by a circumstance", "meaningBn": "তথাপি বা সত্ত্বেও"},
        {"word": "Underneath", "meaningEn": "situated directly below or concealed beneath another surface", "meaningBn": "তলায় বা নিচে আবৃত অবস্থায়"},
        {"word": "Alongside", "meaningEn": "close to the side of; together and in cooperation with", "meaningBn": "পাশাপাশি বা সংলগ্ন হয়ে"},
        {"word": "Via", "meaningEn": "traveling through a place; by means of or using a method", "meaningBn": "মাধ্যমে বা হয়ে"},
    ],
}

# Common irregular verb/word forms for inflection matching in examples & blanks
IRREGULAR_FORMS: dict[str, set[str]] = {
    "abide": {"abode", "abided"},
    "arise": {"arose", "arisen"},
    "be": {"am", "is", "are", "was", "were", "been", "being"},
    "bear": {"bore", "borne", "born"},
    "beat": {"beaten"},
    "become": {"became"},
    "befall": {"befell", "befallen"},
    "beget": {"begot", "begat", "begotten"},
    "begin": {"began", "begun"},
    "behold": {"beheld"},
    "bend": {"bent"},
    "beseech": {"besought"},
    "beset": {"beset"},
    "bet": {"bet"},
    "bid": {"bade", "bid", "bidden"},
    "bind": {"bound"},
    "bite": {"bit", "bitten"},
    "bleed": {"bled"},
    "blow": {"blew", "blown"},
    "break": {"broke", "broken"},
    "breed": {"bred"},
    "bring": {"brought"},
    "build": {"built"},
    "burn": {"burnt", "burned"},
    "burst": {"burst"},
    "buy": {"bought"},
    "cast": {"cast"},
    "catch": {"caught"},
    "chide": {"chid", "chidden", "chided"},
    "choose": {"chose", "chosen"},
    "cleave": {"clove", "cleft", "cloven", "cleaved"},
    "cling": {"clung"},
    "come": {"came"},
    "creep": {"crept"},
    "cut": {"cut"},
    "deal": {"dealt"},
    "dig": {"dug"},
    "dive": {"dove", "dived"},
    "do": {"did", "done"},
    "draw": {"drew", "drawn"},
    "drink": {"drank", "drunk"},
    "drive": {"drove", "driven"},
    "dwell": {"dwelt", "dwelled"},
    "eat": {"ate", "eaten"},
    "fall": {"fell", "fallen"},
    "feed": {"fed"},
    "feel": {"felt"},
    "fight": {"fought"},
    "find": {"found"},
    "flee": {"fled"},
    "fling": {"flung"},
    "fly": {"flew", "flown"},
    "forbear": {"forbore", "forborne"},
    "forbid": {"forbade", "forbidden"},
    "forego": {"forewent", "foregone"},
    "forgo": {"forwent", "forgone"},
    "forsake": {"forsook", "forsaken"},
    "freeze": {"froze", "frozen"},
    "get": {"got", "gotten"},
    "give": {"gave", "given"},
    "go": {"went", "gone"},
    "grind": {"ground"},
    "grow": {"grew", "grown"},
    "hang": {"hung", "hanged"},
    "have": {"has", "had"},
    "hear": {"heard"},
    "hew": {"hewn", "hewed"},
    "hide": {"hid", "hidden"},
    "hold": {"held"},
    "keep": {"kept"},
    "kneel": {"knelt"},
    "know": {"knew", "known"},
    "lay": {"laid"},
    "lead": {"led"},
    "lean": {"leant", "leaned"},
    "leap": {"leapt", "leaped"},
    "leave": {"left"},
    "lend": {"lent"},
    "lie": {"lay", "lain", "lied", "lying"},
    "lose": {"lost"},
    "make": {"made"},
    "mean": {"meant"},
    "meet": {"met"},
    "mow": {"mown", "mowed"},
    "pay": {"paid"},
    "plead": {"pled", "pleaded"},
    "prove": {"proven", "proved"},
    "put": {"put"},
    "quit": {"quit"},
    "read": {"read"},
    "rend": {"rent"},
    "rid": {"rid"},
    "ride": {"rode", "ridden"},
    "ring": {"rang", "rung"},
    "rise": {"rose", "risen"},
    "run": {"ran"},
    "say": {"said"},
    "see": {"saw", "seen"},
    "seek": {"sought"},
    "sell": {"sold"},
    "send": {"sent"},
    "set": {"set"},
    "sew": {"sewn", "sewed"},
    "shake": {"shook", "shaken"},
    "shear": {"shorn", "sheared"},
    "shed": {"shed"},
    "shine": {"shone", "shined"},
    "shoot": {"shot"},
    "show": {"shown", "showed"},
    "shrink": {"shrank", "shrunk", "shrunken"},
    "shut": {"shut"},
    "sing": {"sang", "sung"},
    "sink": {"sank", "sunk", "sunken"},
    "sit": {"sat"},
    "slay": {"slew", "slain"},
    "sleep": {"slept"},
    "slide": {"slid"},
    "sling": {"slung"},
    "slink": {"slunk"},
    "smell": {"smelt", "smelled"},
    "smite": {"smote", "smitten"},
    "sow": {"sown", "sowed"},
    "speak": {"spoke", "spoken"},
    "spell": {"spelt", "spelled"},
    "spend": {"spent"},
    "spill": {"spilt", "spilled"},
    "spin": {"spun"},
    "spit": {"spat", "spit"},
    "split": {"split"},
    "spoil": {"spoilt", "spoiled"},
    "spread": {"spread"},
    "spring": {"sprang", "sprung"},
    "stand": {"stood"},
    "steal": {"stole", "stolen"},
    "stick": {"stuck"},
    "sting": {"stung"},
    "stink": {"stank", "stunk"},
    "strew": {"strewn", "strewed"},
    "stride": {"strode", "stridden"},
    "strike": {"struck", "stricken"},
    "string": {"strung"},
    "strive": {"strove", "striven"},
    "swear": {"swore", "sworn"},
    "sweep": {"swept"},
    "swell": {"swollen", "swelled"},
    "swim": {"swam", "swum"},
    "swing": {"swung"},
    "take": {"took", "taken"},
    "teach": {"taught"},
    "tear": {"tore", "torn"},
    "tell": {"told"},
    "think": {"thought"},
    "thrive": {"throve", "thriven", "thrived"},
    "throw": {"threw", "thrown"},
    "thrust": {"thrust"},
    "tread": {"trod", "trodden"},
    "undergo": {"underwent", "undergone"},
    "undertake": {"undertook", "undertaken"},
    "undo": {"undid", "undone"},
    "uphold": {"upheld"},
    "wake": {"woke", "woken"},
    "wear": {"wore", "worn"},
    "weave": {"wove", "woven"},
    "weep": {"wept"},
    "win": {"won"},
    "wind": {"wound"},
    "withhold": {"withheld"},
    "withstand": {"withstood"},
    "wring": {"wrung"},
    "write": {"wrote", "written"},
    # Irregular noun/adj/adv stems occasionally seen
    "abstemious": {"abstemiously", "abstemiousness"},
    "allege": {"alleged", "allegedly", "allegation", "allegations"},
    "anomaly": {"anomalies", "anomalous"},
    "apathy": {"apathetic", "apathetically"},
    "arbitrary": {"arbitrarily", "arbitrariness"},
    "asymmetry": {"asymmetric", "asymmetrical"},
    "atrophy": {"atrophied", "atrophies", "atrophying"},
    "audacity": {"audacious", "audaciously"},
    "autumn": {"autumnal"},
    "bureaucracy": {"bureaucratic", "bureaucrat", "bureaucrats"},
    "cynic": {"cynical", "cynicism"},
    "dogma": {"dogmatic", "dogmatically", "dogmatism"},
    "enigma": {"enigmatic", "enigmatically", "enigmas"},
    "ephemeral": {"ephemerally", "ephemera"},
    "euphemism": {"euphemistic", "euphemistically"},
    "exorbitance": {"exorbitant"},
    "hierarchy": {"hierarchical", "hierarchies"},
    "hubris": {"hubristic"},
    "hypothesis": {"hypotheses", "hypothesize", "hypothesized", "hypothetical"},
    "idiosyncrasy": {"idiosyncratic", "idiosyncrasies"},
    "irony": {"ironic", "ironically", "ironies"},
    "labyrinth": {"labyrinthine"},
    "lethargy": {"lethargic"},
    "mendacity": {"mendacious"},
    "misogyny": {"misogynist", "misogynistic"},
    "nemesis": {"nemeses"},
    "nostalgia": {"nostalgic"},
    "paradigm": {"paradigmatic", "paradigms"},
    "paradox": {"paradoxical", "paradoxically", "paradoxes"},
    "paragon": {"paragons"},
    "pathos": {"pathetic"},
    "pedantry": {"pedantic", "pedant", "pedants"},
    "perfidy": {"perfidious"},
    "phenomenon": {"phenomena", "phenomenal"},
    "philanthropy": {"philanthropic", "philanthropist", "philanthropists"},
    "plethora": {"plethoric"},
    "polemic": {"polemical", "polemics", "polemicist"},
    "pragmatism": {"pragmatic", "pragmatist"},
    "prophecy": {"prophetic", "prophesy", "prophesied", "prophecies"},
    "satire": {"satirical", "satirize", "satirized", "satirist"},
    "sycophant": {"sycophantic", "sycophancy"},
    "synthesis": {"syntheses", "synthesize", "synthesized"},
    "thesis": {"theses"},
    "vertex": {"vertices"},
    "vortex": {"vortices"},
    "zealot": {"zealous", "zealotry"},
}

BIJOY_SUSPICIOUS_RE = re.compile(
    r"[†‡•šœžŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³µ¶¸¹º»¼½¾¿ÒÓÔÕÖ×ØÙÚÛÜÝÞßæçêëìíîïðñòóôõöøùúûüýþÿ]"
)
MOJIBAKE_RE = re.compile(r"(?:Ã[\x80-\xBF]|Â[\x80-\xBF]|à¦|à§|ï¿½|\uFFFD)")
CTRL_RE = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]")
UNEXPECTED_SCRIPT_RE = re.compile(r"[\u0370-\u03FF\u0400-\u04FF\u0530-\u058F\u0590-\u05FF\u0600-\u06FF\u0900-\u0963\u0966-\u097F\u0A00-\u0DFF\u0E00-\u0E7F\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]")
BENGALI_CHAR_RE = re.compile(r"[\u0980-\u09FF]")
LATIN_LETTER_RE = re.compile(r"[A-Za-z]")
BLANK_EXACT_RE = re.compile(r"(?<!_)_____(?!_)")
ANY_UNDERSCORE_RUN_RE = re.compile(r"_+")

# Broken Bengali combining mark patterns
BN_VOWEL_SIGNS = "\u09BE\u09BF\u09C0\u09C1\u09C2\u09C3\u09C4\u09C7\u09C8\u09CB\u09CC\u09D7"
BN_DOUBLE_VOWEL_RE = re.compile(f"[{BN_VOWEL_SIGNS}]{{2,}}")
BN_DOUBLE_HASANTA_RE = re.compile(r"\u09CD\u09CD")
BN_DOUBLE_NUKTA_RE = re.compile(r"\u09BC\u09BC")
BN_WORD_START_SIGN_RE = re.compile(rf"(?:^|[\s(\[\"“‘।,;:\-])[{BN_VOWEL_SIGNS}\u09CD\u09BC]")
BN_DECOMPOSED_O_RE = re.compile(r"\u09C7\u09BE|\u09C7\u09D7")


class Collector:
    def __init__(self) -> None:
        self.issues: list[dict[str, Any]] = []
        self.stats: dict[str, Any] = defaultdict(dict)

    def add(
        self,
        severity: str,
        source: str,
        entry_id: str,
        category: str,
        field: str,
        message: str,
        word: str = "",
    ) -> None:
        self.issues.append(
            {
                "severity": severity,  # "error" or "warning"
                "source": source,
                "id": entry_id,
                "word": word,
                "category": category,
                "field": field,
                "message": message,
            }
        )

    def error(
        self,
        source: str,
        entry_id: str,
        category: str,
        field: str,
        message: str,
        word: str = "",
    ) -> None:
        self.add("error", source, entry_id, category, field, message, word)

    def warn(
        self,
        source: str,
        entry_id: str,
        category: str,
        field: str,
        message: str,
        word: str = "",
    ) -> None:
        self.add("warning", source, entry_id, category, field, message, word)


# ---------------------------------------------------------------------------
# Exact JS PRNG / shuffle / generator ports (from src/data/index.ts)
# ---------------------------------------------------------------------------

def _u32(x: int) -> int:
    return x & 0xFFFFFFFF


def _i32(x: int) -> int:
    return ctypes.c_int32(x).value


def _imul(a: int, b: int) -> int:
    return ctypes.c_int32((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)).value


def hash_string(s: str, seed: int = 0) -> int:
    h = _u32(seed ^ 0x811C9DC5)
    for ch in s:
        h = _u32(h ^ ord(ch))
        h = _u32(_imul(h, 0x01000193))
    return h


def deterministic_shuffle(arr: list[Any], seed: int) -> list[Any]:
    result = list(arr)
    s = _u32(seed ^ 0x9E3779B9)

    def rng() -> float:
        nonlocal s
        s = _i32(s + 0x6D2B79F5)
        t = _imul(s ^ _u32(s) >> 15, 1 | s)
        t = _i32((t + _imul(t ^ (_u32(t) >> 7), 61 | t)) ^ t)
        return _u32(t ^ (_u32(t) >> 14)) / 4294967296.0

    for i in range(len(result) - 1, 0, -1):
        j = math.floor(rng() * (i + 1))
        result[i], result[j] = result[j], result[i]
    return result


def select_diverse_distractors(
    candidates: list[dict[str, Any]],
    count: int,
    seed: int,
    exclude_initial_letters: set[str] | None = None,
) -> list[dict[str, Any]]:
    shuffled = deterministic_shuffle(candidates, seed)
    selected: list[dict[str, Any]] = []
    used_letters = set(exclude_initial_letters or set())

    for c in shuffled:
        if len(selected) >= count:
            break
        initial = c["word"][:1].upper()
        if initial not in used_letters:
            used_letters.add(initial)
            selected.append(c)

    if len(selected) < count:
        selected_ids = {id(x) for x in selected}
        for c in shuffled:
            if len(selected) >= count:
                break
            if id(c) not in selected_ids:
                selected.append(c)

    return selected


def capitalize_word(s: str) -> str:
    return (s[0].upper() + s[1:].lower()) if s else s


def get_meaning_distractors(
    target_word: dict[str, Any],
    sources_by_id: dict[str, list[dict[str, Any]]],
    all_words: list[dict[str, Any]],
    count: int = 3,
) -> tuple[list[dict[str, Any]], bool]:
    corpus = sources_by_id[target_word["source"]]
    target_lower = target_word["word"].lower()
    target_word_start_re = re.compile(r"\b" + re.escape(target_lower))
    target_meaning_en = target_word["meaningEn"].lower().strip()
    target_meaning_bn = target_word["meaningBn"].lower().strip()
    lower_syns = {
        target_lower,
        *(s.lower() for s in target_word["synonyms"]),
        *(a.lower() for a in target_word.get("antonyms", [])),
    }

    def is_valid(w: dict[str, Any]) -> bool:
        if w["id"] == target_word["id"]:
            return False
        w_lower = w["word"].lower()
        if w_lower == target_lower or w_lower in lower_syns:
            return False
        if any(s.lower() in lower_syns for s in w["synonyms"]):
            return False
        w_meaning_en = w["meaningEn"].lower().strip()
        if w_meaning_en == target_meaning_en or w["meaningBn"].lower().strip() == target_meaning_bn:
            return False
        if target_word_start_re.search(w_meaning_en):
            return False
        return True

    same_pos = [
        w for w in corpus
        if w.get("partOfSpeech") == target_word.get("partOfSpeech") and is_valid(w)
    ]
    used_cross_corpus = False
    if len(same_pos) >= count:
        pool = same_pos
    else:
        used_cross_corpus = True
        pool = [
            w for w in all_words
            if w.get("partOfSpeech") == target_word.get("partOfSpeech") and is_valid(w)
        ]

    seed = hash_string(target_word["word"], target_word["indexInSource"] + 47)
    target_initial = target_word["word"][:1].upper()
    selected = select_diverse_distractors(pool, count, seed, {target_initial})

    pos = target_word.get("partOfSpeech")
    if len(selected) < count and pos in RARE_POS_POOLS:
        excluded_words = set(lower_syns) | {w["word"].lower() for w in selected}
        fallback_pool = deterministic_shuffle(
            RARE_POS_POOLS[pos],
            hash_string(target_word["word"], target_word["indexInSource"] + 409),
        )
        n = 1
        for item in fallback_pool:
            if len(selected) >= count:
                break
            lower = item["word"].lower()
            if lower in excluded_words:
                continue
            excluded_words.add(lower)
            selected.append(
                {
                    "id": f"fallback-{pos}-{n}",
                    "source": target_word["source"],
                    "setNumber": 0,
                    "indexInSource": 0,
                    "word": item["word"],
                    "partOfSpeech": pos,
                    "meaningEn": item["meaningEn"],
                    "meaningBn": item["meaningBn"],
                    "synonyms": [],
                    "antonyms": [],
                    "examples": [],
                }
            )
            n += 1

    return selected, used_cross_corpus


def _is_valid_curated_single_choice(curated: Any) -> bool:
    if not isinstance(curated, dict):
        return False
    opts = curated.get("options")
    cidx = curated.get("correctIndex")
    return (
        isinstance(opts, list)
        and len(opts) == 4
        and type(cidx) is int
        and 0 <= cidx < 4
    )


def get_single_synonym_question(
    target_word: dict[str, Any],
    sources_by_id: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    curated = target_word.get("singleSynonymQuestion")
    if _is_valid_curated_single_choice(curated):
        opts = curated["options"]
        cidx = curated["correctIndex"]
        meanings = curated.get("optionMeaningsBn")
        return {
            "correctSynonym": opts[cidx],
            "options": [
                {
                    "word": w,
                    "meaningBn": meanings[i] if isinstance(meanings, list) and i < len(meanings) else "",
                    "isCorrect": i == cidx,
                    "isTrap": False,
                }
                for i, w in enumerate(opts)
            ],
            "trapWord": None,
            "trapFoundInCorpus": True,
            "usedAdverbPool": False,
            "isCurated": True,
        }

    corpus = sources_by_id[target_word["source"]]
    syns = target_word.get("synonyms", [])
    ants = target_word.get("antonyms", [])
    is_contronym = bool(target_word.get("isContronym"))
    correct_syn = capitalize_word(syns[0]) if syns else capitalize_word(target_word["word"])

    def lookup_bn(term: str, fallback: str) -> tuple[str, bool]:
        tl = term.lower()
        for c in corpus:
            if c["word"].lower() == tl:
                return c["meaningBn"], True
        return fallback, False

    distractors: list[dict[str, Any]] = []
    lower_syns = {s.lower() for s in syns}
    lower_syns.add(target_word["word"].lower())
    lower_syns.add(correct_syn.lower())
    lower_ants = {a.lower() for a in ants}

    trap_word: str | None = None
    trap_found_in_corpus = True
    if ants and not is_contronym:
        trap_word = ants[0]
        bn, trap_found_in_corpus = lookup_bn(trap_word, target_word["meaningBn"])
        distractors.append({"word": capitalize_word(trap_word), "meaningBn": bn, "isTrap": True})

    used_adverb_pool = False
    pos = target_word.get("partOfSpeech")
    if pos not in RARE_POS_POOLS:
        candidates = []
        for w in corpus:
            c_name = w["word"].lower()
            if c_name in lower_syns or c_name in lower_ants:
                continue
            if any(d["word"].lower() == c_name for d in distractors):
                continue
            if w.get("partOfSpeech") != pos:
                continue
            c_syns = {s.lower() for s in w.get("synonyms", [])}
            c_ants = {a.lower() for a in w.get("antonyms", [])}
            twl = target_word["word"].lower()
            if twl in c_syns or twl in c_ants:
                continue
            if any(s.lower() in c_syns for s in syns):
                continue
            candidates.append(w)

        exclude_initials = {target_word["word"][:1].upper()}
        if distractors:
            exclude_initials.add(distractors[0]["word"][:1].upper())
        elif is_contronym:
            exclude_initials.add(correct_syn[:1].upper())
        seed = hash_string(target_word["word"], target_word["indexInSource"] + 101)
        diverse = select_diverse_distractors(candidates, 3 - len(distractors), seed, exclude_initials)
        for c in diverse:
            distractors.append({"word": capitalize_word(c["word"]), "meaningBn": c["meaningBn"], "isTrap": False})

    if len(distractors) < 3 and pos in RARE_POS_POOLS:
        used_adverb_pool = True
        excluded_words = set(lower_syns) | set(lower_ants) | {d["word"].lower() for d in distractors}
        pool = deterministic_shuffle(
            RARE_POS_POOLS[pos],
            hash_string(target_word["word"], target_word["indexInSource"] + 109),
        )
        for item in pool:
            if len(distractors) >= 3:
                break
            al = item["word"].lower()
            if al in excluded_words:
                continue
            excluded_words.add(al)
            distractors.append({"word": item["word"], "meaningBn": item["meaningBn"], "isTrap": False})

    options = [
        {"word": correct_syn, "meaningBn": target_word["meaningBn"], "isCorrect": True, "isTrap": False},
        *[{"word": d["word"], "meaningBn": d["meaningBn"], "isCorrect": False, "isTrap": d["isTrap"]} for d in distractors[:3]],
    ]
    shuffle_seed = hash_string(target_word["word"], target_word["indexInSource"] + 777)
    return {
        "correctSynonym": correct_syn,
        "options": deterministic_shuffle(options, shuffle_seed),
        "trapWord": trap_word,
        "trapFoundInCorpus": trap_found_in_corpus,
        "usedAdverbPool": used_adverb_pool,
        "isCurated": False,
    }


def get_single_antonym_question(
    target_word: dict[str, Any],
    sources_by_id: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    curated = target_word.get("singleAntonymQuestion")
    if _is_valid_curated_single_choice(curated):
        opts = curated["options"]
        cidx = curated["correctIndex"]
        meanings = curated.get("optionMeaningsBn")
        return {
            "correctAntonym": opts[cidx],
            "correctFoundInCorpus": True,
            "options": [
                {
                    "word": w,
                    "meaningBn": meanings[i] if isinstance(meanings, list) and i < len(meanings) else "",
                    "isCorrect": i == cidx,
                    "isTrap": False,
                }
                for i, w in enumerate(opts)
            ],
            "trapWord": None,
            "trapFoundInCorpus": True,
            "usedAdverbPool": False,
            "isCurated": True,
        }

    corpus = sources_by_id[target_word["source"]]
    syns = target_word.get("synonyms", [])
    ants = target_word.get("antonyms", [])
    is_contronym = bool(target_word.get("isContronym"))
    correct_ant = capitalize_word(ants[0]) if ants else capitalize_word(target_word["word"])

    def lookup_bn(term: str, fallback: str) -> tuple[str, bool]:
        tl = term.lower()
        for c in corpus:
            if c["word"].lower() == tl:
                return c["meaningBn"], True
        return fallback, False

    distractors: list[dict[str, Any]] = []
    lower_ants = {a.lower() for a in ants}
    lower_ants.add(target_word["word"].lower())
    lower_ants.add(correct_ant.lower())
    lower_syns = {s.lower() for s in syns}

    trap_word: str | None = None
    trap_found_in_corpus = True
    if syns and not is_contronym:
        trap_word = syns[0]
        bn, trap_found_in_corpus = lookup_bn(trap_word, target_word["meaningBn"])
        distractors.append({"word": capitalize_word(trap_word), "meaningBn": bn, "isTrap": True})

    used_adverb_pool = False
    pos = target_word.get("partOfSpeech")
    if pos not in RARE_POS_POOLS:
        candidates = []
        for w in corpus:
            c_name = w["word"].lower()
            if c_name in lower_ants or c_name in lower_syns:
                continue
            if any(d["word"].lower() == c_name for d in distractors):
                continue
            if w.get("partOfSpeech") != pos:
                continue
            c_ants = {a.lower() for a in w.get("antonyms", [])}
            c_syns = {s.lower() for s in w.get("synonyms", [])}
            twl = target_word["word"].lower()
            if twl in c_ants or twl in c_syns:
                continue
            if any(a.lower() in c_ants or a.lower() in c_syns for a in ants):
                continue
            if any(s.lower() in c_ants for s in syns):
                continue
            candidates.append(w)

        exclude_initials = {target_word["word"][:1].upper()}
        if distractors:
            exclude_initials.add(distractors[0]["word"][:1].upper())
        elif is_contronym:
            exclude_initials.add(correct_ant[:1].upper())
        seed = hash_string(target_word["word"], target_word["indexInSource"] + 203)
        diverse = select_diverse_distractors(candidates, 3 - len(distractors), seed, exclude_initials)
        for c in diverse:
            distractors.append({"word": capitalize_word(c["word"]), "meaningBn": c["meaningBn"], "isTrap": False})

    if len(distractors) < 3 and pos in RARE_POS_POOLS:
        used_adverb_pool = True
        excluded_words = set(lower_ants) | set(lower_syns) | {d["word"].lower() for d in distractors}
        pool = deterministic_shuffle(
            RARE_POS_POOLS[pos],
            hash_string(target_word["word"], target_word["indexInSource"] + 211),
        )
        for item in pool:
            if len(distractors) >= 3:
                break
            al = item["word"].lower()
            if al in excluded_words:
                continue
            excluded_words.add(al)
            distractors.append({"word": item["word"], "meaningBn": item["meaningBn"], "isTrap": False})

    correct_bn, correct_found_in_corpus = lookup_bn(correct_ant, target_word["meaningBn"])
    options = [
        {"word": correct_ant, "meaningBn": correct_bn, "isCorrect": True, "isTrap": False},
        *[{"word": d["word"], "meaningBn": d["meaningBn"], "isCorrect": False, "isTrap": d["isTrap"]} for d in distractors[:3]],
    ]
    shuffle_seed = hash_string(target_word["word"], target_word["indexInSource"] + 888)
    return {
        "correctAntonym": correct_ant,
        "correctFoundInCorpus": correct_found_in_corpus,
        "options": deterministic_shuffle(options, shuffle_seed),
        "trapWord": trap_word,
        "trapFoundInCorpus": trap_found_in_corpus,
        "usedAdverbPool": used_adverb_pool,
    }


def get_multi_synonym_options(
    target_word: dict[str, Any],
    sources_by_id: dict[str, list[dict[str, Any]]],
) -> tuple[list[dict[str, Any]], bool]:
    ms = target_word.get("multiSynonyms")
    if isinstance(ms, dict) and isinstance(ms.get("options"), list) and len(ms["options"]) > 0:
        seed = hash_string(target_word["word"], target_word["indexInSource"] + 333)
        shuffled = deterministic_shuffle(ms["options"], seed)
        return (
            [
                {
                    "id": f"opt-{str(opt.get('word', '')).lower()}",
                    "word": capitalize_word(str(opt.get("word", ""))),
                    "isSynonym": opt.get("isSynonym"),
                    "meaningBn": opt.get("meaningBn", ""),
                }
                for opt in shuffled
                if isinstance(opt, dict)
            ],
            False,
        )

    corpus = sources_by_id[target_word["source"]]
    true_syns = target_word["synonyms"][:3]
    lower_syns = {s.lower() for s in target_word["synonyms"]}
    lower_syns.add(target_word["word"].lower())
    lower_ants = {a.lower() for a in target_word.get("antonyms", [])}

    def lookup_bn(term: str, fallback: str) -> str:
        tl = term.lower()
        for c in corpus:
            if c["word"].lower() == tl:
                return c["meaningBn"]
        return fallback

    same_pos = [
        w for w in corpus
        if w.get("partOfSpeech") == target_word.get("partOfSpeech")
        and w["word"].lower() not in lower_syns
        and w["word"].lower() not in lower_ants
        and not any(s.lower() in lower_syns for s in w.get("synonyms", []))
    ]
    exclude_initials = {s[:1].upper() for s in true_syns}
    exclude_initials.add(target_word["word"][:1].upper())
    seed = hash_string(target_word["word"], target_word["indexInSource"] + 509)
    selected = select_diverse_distractors(same_pos, 3, seed, exclude_initials)

    all_items = [
        {
            "id": f"syn-{s.lower()}",
            "word": capitalize_word(s),
            "isSynonym": True,
            "meaningBn": lookup_bn(s, target_word["meaningBn"]),
        }
        for s in true_syns
    ] + [
        {
            "id": f"dist-{d['word'].lower()}",
            "word": capitalize_word(d["word"]),
            "isSynonym": False,
            "meaningBn": d["meaningBn"],
        }
        for d in selected
    ]
    shuffle_seed = hash_string(target_word["word"], target_word["indexInSource"] + 999)
    return deterministic_shuffle(all_items, shuffle_seed), True


# ---------------------------------------------------------------------------
# Inflection & derivative helpers
# ---------------------------------------------------------------------------

def _tokenize_words(text: str) -> list[str]:
    return re.findall(r"[A-Za-z\u00C0-\u00FF]+(?:['-][A-Za-z\u00C0-\u00FF]+)*", text.lower())


def build_variant_forms(word: str) -> set[str]:
    """Generate exact + common English inflected/derived forms for matching."""
    w = word.lower().strip()
    forms: set[str] = {w}
    if not w:
        return forms

    # British/American spelling variants
    spelling_bases = {w}
    if "ize" in w:
        spelling_bases.add(w.replace("ize", "ise"))
    if "ise" in w:
        spelling_bases.add(w.replace("ise", "ize"))
    if "ization" in w:
        spelling_bases.add(w.replace("ization", "isation"))
    if "our" in w:
        spelling_bases.add(w.replace("our", "or"))
    if w.endswith("re"):
        spelling_bases.add(w[:-2] + "er")
    if "ae" in w:
        spelling_bases.add(w.replace("ae", "e"))
    if "oe" in w:
        spelling_bases.add(w.replace("oe", "e"))

    for b in list(spelling_bases):
        forms.add(b)
        if b in IRREGULAR_FORMS:
            forms.update(IRREGULAR_FORMS[b])

        # Regular suffixes
        forms.update({b + "s", b + "es", b + "ed", b + "d", b + "ing", b + "er", b + "ers", b + "est", b + "ly", b + "ness", b + "ment"})
        if b.endswith("e"):
            stem = b[:-1]
            forms.update({
                stem + "ed", stem + "ing", stem + "er", stem + "ers", stem + "est",
                stem + "es", stem + "ation", stem + "ations", stem + "ative",
                stem + "able", stem + "ible", stem + "ily", stem + "y",
                stem + "ism", stem + "ist", stem + "ity", stem + "ize", stem + "ise",
                stem + "or", stem + "ion", stem + "ions",
                b + "d", b + "r", b + "rs", b + "ly", b + "ment", b + "ness",
            })
            if b.endswith("le"):
                forms.update({b[:-1] + "y", b[:-2] + "ility"})
            if b.endswith("te"):
                forms.update({b[:-2] + "tion", b[:-2] + "tions", b[:-2] + "cy", b[:-2] + "tly", b[:-2] + "tness"})
            if b.endswith("de"):
                forms.update({b[:-2] + "sion", b[:-2] + "sions", b[:-2] + "sive"})
            if b.endswith("se"):
                forms.update({b[:-1] + "ion", b[:-1] + "ive"})
            if b.endswith("ce"):
                forms.update({b[:-2] + "t", b[:-2] + "tly", b[:-2] + "tial", b[:-1] + "ion"})
        elif b.endswith("y") and len(b) >= 3 and b[-2] not in "aeiou":
            stem = b[:-1]
            forms.update({
                stem + "ies", stem + "ied", stem + "ier", stem + "iest",
                stem + "ily", stem + "iness", stem + "ier", stem + "iing",
                stem + "ical", stem + "ically", stem + "ic", stem + "ify",
                stem + "ification", stem + "ism", stem + "ist", stem + "ists",
            })
        elif len(b) >= 3 and b[-1] not in "aeiouwxy" and b[-2] in "aeiou":
            doubled = b + b[-1]
            forms.update({doubled + "ed", doubled + "ing", doubled + "er", doubled + "ers", doubled + "est", doubled + "y"})
        if b.endswith("ic"):
            forms.update({b + "al", b + "ally", b + "ism", b + "ist", b + "ists", b + "ize"})
        if b.endswith("ous"):
            stem = b[:-3]
            forms.update({b + "ly", b + "ness", stem + "osity", stem + "y"})
        if b.endswith("al"):
            forms.update({b + "ly", b + "ity", b + "ize", b + "ism", b + "ist"})
        if b.endswith("ive"):
            forms.update({b + "ly", b + "ness", b[:-1] + "ity"})
        if b.endswith("nt"):
            forms.update({b[:-1] + "ce", b[:-1] + "cy", b + "ly", b + "s"})
        if b.endswith("nce"):
            forms.update({b[:-2] + "t", b[:-2] + "tly"})
        if b.endswith("ncy"):
            forms.update({b[:-2] + "t", b[:-2] + "tly"})
        if b.endswith("ity") and len(b) > 5:
            forms.update({b[:-3] + "e", b[:-3] + "ous", b[:-3] + "ious"})
        if b.endswith("ion") and len(b) > 5:
            forms.update({b[:-3] + "e", b[:-3] + "ed", b[:-3] + "ing", b[:-3] + "ive", b[:-3] + "al"})
        if b.endswith("ism") and len(b) > 5:
            forms.update({b[:-3] + "ist", b[:-3] + "istic", b[:-3] + "ize"})
        if b.endswith("ist") and len(b) > 5:
            forms.update({b[:-3] + "ism", b[:-3] + "istic", b + "ic"})
        if b.endswith("l"):
            forms.update({b + "ly", b + "ling", b + "led"})
        if b.endswith("s"):
            forms.add(b + "es")
        if b.endswith("f"):
            forms.add(b[:-1] + "ves")
        if b.endswith("fe"):
            forms.add(b[:-2] + "ves")
        if b.endswith("us") and len(b) > 4:
            forms.add(b[:-2] + "i")
        if b.endswith("um") and len(b) > 4:
            forms.add(b[:-2] + "a")

    return forms


def matches_word_in_text(headword: str, text: str) -> tuple[bool, str]:
    """Return (matched, match_kind) where match_kind in {'exact', 'inflected', 'none'}."""
    hw = headword.lower().strip()
    if not hw or not text:
        return False, "none"

    # Handle multi-word or hyphenated headwords
    exact_pat = re.compile(rf"(?<![A-Za-z\u00C0-\u00FF]){re.escape(hw)}(?![A-Za-z\u00C0-\u00FF])", re.IGNORECASE)
    if exact_pat.search(text):
        return True, "exact"

    # Inflected forms (token-based)
    variants = build_variant_forms(hw)
    tokens = set(_tokenize_words(text))
    # Also strip possessive 's
    stripped_tokens = set()
    for t in tokens:
        stripped_tokens.add(t)
        if t.endswith("'s"):
            stripped_tokens.add(t[:-2])
        if "-" in t:
            stripped_tokens.update(t.split("-"))

    if variants & stripped_tokens:
        return True, "inflected"

    # Multi-word headword inflection on final token
    if " " in hw:
        parts = hw.split()
        prefix = " ".join(parts[:-1])
        for v in build_variant_forms(parts[-1]):
            phrase = f"{prefix} {v}"
            if re.search(rf"(?<![A-Za-z\u00C0-\u00FF]){re.escape(phrase)}(?![A-Za-z\u00C0-\u00FF])", text, re.IGNORECASE):
                return True, "inflected"

    return False, "none"


def is_obvious_derivative(headword: str, candidate: str) -> bool:
    """Heuristic check for obvious morphological derivative (for giveaway/syn/ant checks)."""
    hw = headword.lower().strip()
    cand = candidate.lower().strip()
    if hw == cand:
        return False  # handled separately as exact match
    if len(hw) < 4 or len(cand) < 4:
        return False

    # Avoid matching very generic prefixes/words like 'able', 'arch', 'cast', 'mark', 'part', 'play', 'base', 'line'
    if cand in build_variant_forms(hw) or hw in build_variant_forms(cand):
        return True

    # Shared long stem check (>= 6 chars and >= 70% of shorter word)
    # Exclude misleading shared Latinate prefixes like 'aberr'/'abhor' or 'impec'/'imped'
    if len(hw) >= 6 and len(cand) >= 6:
        shorter = min(len(hw), len(cand))
        prefix_len = 0
        for a, b in zip(hw, cand):
            if a == b:
                prefix_len += 1
            else:
                break
        if prefix_len >= 6 and prefix_len / shorter >= 0.78:
            # Verify remainder looks like an inflectional/derivational suffix
            rem_h = hw[prefix_len:]
            rem_c = cand[prefix_len:]
            common_tails = {
                "", "s", "es", "ed", "d", "ing", "er", "ers", "est", "or", "ors",
                "ly", "ily", "ally", "y", "ty", "ity", "ness", "ment", "tion", "ation",
                "sion", "ion", "ive", "ative", "able", "ible", "al", "ial", "ic", "ical",
                "ize", "ise", "ous", "ious", "ful", "less", "ant", "ent", "ance", "ence",
                "ancy", "ency", "ism", "ist", "ize", "ate", "e", "ry", "ary", "ory",
            }
            if rem_h in common_tails and rem_c in common_tails:
                return True
    return False


# ---------------------------------------------------------------------------
# Hygiene validators
# ---------------------------------------------------------------------------

def check_common_text(
    collector: Collector,
    source: str,
    entry_id: str,
    word: str,
    field: str,
    val: str,
    *,
    is_bengali: bool,
    is_prose: bool,
    min_len: int = 1,
    max_len: int = 500,
    allow_latin_in_bn: bool = False,
) -> None:
    if val != val.strip():
        collector.warn(source, entry_id, "text_hygiene", field, "Leading or trailing whitespace", word)
    if "  " in val:
        collector.warn(source, entry_id, "text_hygiene", field, "Consecutive double spaces found", word)
    if CTRL_RE.search(val):
        collector.error(source, entry_id, "encoding", field, "Control character found", word)
    if MOJIBAKE_RE.search(val):
        collector.error(source, entry_id, "encoding", field, f"Mojibake/replacement sequence found: {MOJIBAKE_RE.search(val).group(0)!r}", word)
    script_match = UNEXPECTED_SCRIPT_RE.search(val)
    if script_match:
        ch = script_match.group(0)
        sname = unicodedata.name(ch, f"U+{ord(ch):04X}")
        collector.error(source, entry_id, "foreign_script", field, f"Unexpected non-Bengali/non-Latin script char U+{ord(ch):04X} ({sname})", word)
    if "\u2014" in val:
        if is_prose:
            collector.warn(source, entry_id, "style_em_dash", field, "Em dash (U+2014) found in prose field", word)
        else:
            collector.error(source, entry_id, "style_em_dash", field, "Em dash (U+2014) found in structured field", word)
    if "\u200B" in val or "\uFEFF" in val:
        collector.warn(source, entry_id, "encoding", field, "Zero-width space or BOM character found", word)

    stripped = val.strip()
    if len(stripped) < min_len:
        collector.warn(source, entry_id, "length", field, f"Very short value ({len(stripped)} chars): {stripped!r}", word)
    if len(stripped) > max_len:
        collector.warn(source, entry_id, "length", field, f"Very long value ({len(stripped)} chars > {max_len})", word)

    if is_bengali:
        if not BENGALI_CHAR_RE.search(stripped):
            collector.error(source, entry_id, "bengali_hygiene", field, f"No Bengali Unicode characters in Bengali field: {stripped!r}", word)
        bijoy_match = BIJOY_SUSPICIOUS_RE.search(stripped)
        if bijoy_match:
            collector.error(source, entry_id, "bengali_bijoy", field, f"Suspicious Bijoy/legacy char {bijoy_match.group(0)!r} (U+{ord(bijoy_match.group(0)):04X})", word)
        if BN_DOUBLE_VOWEL_RE.search(stripped):
            collector.error(source, entry_id, "bengali_sequence", field, f"Consecutive Bengali vowel signs in: {stripped[:60]!r}", word)
        if BN_DOUBLE_HASANTA_RE.search(stripped):
            collector.error(source, entry_id, "bengali_sequence", field, "Consecutive double hasanta (virama) found", word)
        if BN_DOUBLE_NUKTA_RE.search(stripped):
            collector.error(source, entry_id, "bengali_sequence", field, "Consecutive double nukta found", word)
        if BN_WORD_START_SIGN_RE.search(stripped):
            collector.warn(source, entry_id, "bengali_sequence", field, f"Bengali combining sign at word start in: {stripped[:80]!r}", word)
        if BN_DECOMPOSED_O_RE.search(stripped):
            collector.warn(source, entry_id, "bengali_sequence", field, "Decomposed vowel sign sequence (e-kar + aa-kar/au-length) instead of precomposed O/AU-kar", word)
        latin_matches = re.findall(r"[A-Za-z]+", stripped)
        if latin_matches:
            if allow_latin_in_bn:
                collector.warn(source, entry_id, "bengali_latin", field, f"Latin text inside Bengali field: {latin_matches}", word)
            else:
                collector.error(source, entry_id, "bengali_latin", field, f"Unexpected Latin text inside Bengali field: {latin_matches}", word)
    else:
        if BENGALI_CHAR_RE.search(stripped):
            collector.error(source, entry_id, "encoding", field, "Unexpected Bengali characters inside English field", word)


# ---------------------------------------------------------------------------
# Main validation pipeline
# ---------------------------------------------------------------------------

def validate_all(report_dir: Path, strict_f4_sources: set[str] | None = None) -> int:
    strict_f4 = strict_f4_sources or set()
    collector = Collector()
    sources_by_id: dict[str, list[dict[str, Any]]] = {}
    all_words: list[dict[str, Any]] = []

    # Load all datasets
    for source_id, spec in SOURCES_SPEC.items():
        path: Path = spec["file"]
        if not path.exists():
            collector.error(source_id, source_id, "file", "file", f"Missing file: {path}")
            return 1
        raw = path.read_text(encoding="utf-8")
        if raw.startswith("\ufeff"):
            collector.warn(source_id, source_id, "encoding", "file", "UTF-8 BOM detected at start of file")
            raw = raw.lstrip("\ufeff")
        data = json.loads(raw)
        if not isinstance(data, list):
            collector.error(source_id, source_id, "schema", "root", "Root JSON value is not a list")
            return 1
        sources_by_id[source_id] = data
        all_words.extend(data)

    # Track duplicate headwords and cross-corpus semantic graph
    seen_ids: dict[str, str] = {}
    headwords_by_source: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))
    headwords_global: dict[str, list[dict[str, Any]]] = defaultdict(list)

    # Semantic maps across ALL 3 corpora (direct entry-level only, plus multiSynonyms)
    corp_direct_syns: dict[str, set[str]] = defaultdict(set)
    corp_direct_ants: dict[str, set[str]] = defaultdict(set)
    corp_multi_syns: dict[str, set[str]] = defaultdict(set)
    corp_multi_non_syns: dict[str, set[str]] = defaultdict(set)
    syn_usage_count: Counter[str] = Counter()
    ant_usage_count: Counter[str] = Counter()
    syn_usage_entries: dict[str, list[str]] = defaultdict(list)

    # POS-aware maps for F1 curated singleSynonymQuestion / singleAntonymQuestion validation
    f1_fwd_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_fwd_multi_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_fwd_ants: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_rev_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_rev_multi_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_rev_ants: dict[tuple[str, str], set[str]] = defaultdict(set)
    f1_global_hw: set[str] = set()
    f1_source_hw: dict[str, set[str]] = defaultdict(set)
    f1_headword_pos: dict[str, set[str]] = defaultdict(set)

    for source_id, entries in sources_by_id.items():
        for w in entries:
            if not isinstance(w, dict):
                continue
            wl = str(w.get("word", "")).lower().strip()
            pos_l = str(w.get("partOfSpeech", "")).lower().strip()
            is_contra = bool(w.get("isContronym"))
            eid = str(w.get("id", "?"))
            if wl:
                headwords_by_source[source_id][wl].append(w)
                headwords_global[wl].append(w)
                f1_global_hw.add(wl)
                f1_source_hw[source_id].add(wl)
                if pos_l:
                    f1_headword_pos[wl].add(pos_l)
            for s in w.get("synonyms", []) if isinstance(w.get("synonyms"), list) else []:
                if isinstance(s, str):
                    sl = s.lower().strip()
                    if wl and sl:
                        corp_direct_syns[wl].add(sl)
                        corp_direct_syns[sl].add(wl)
                        syn_usage_count[sl] += 1
                        syn_usage_entries[sl].append(eid)
                        if pos_l:
                            f1_fwd_syns[(wl, pos_l)].add(sl)
                            if not is_contra:
                                f1_rev_syns[(sl, pos_l)].add(wl)
            for a in w.get("antonyms", []) if isinstance(w.get("antonyms"), list) else []:
                if isinstance(a, str):
                    al = a.lower().strip()
                    if wl and al:
                        corp_direct_ants[wl].add(al)
                        corp_direct_ants[al].add(wl)
                        ant_usage_count[al] += 1
                        if pos_l:
                            f1_fwd_ants[(wl, pos_l)].add(al)
                            if not is_contra:
                                f1_rev_ants[(al, pos_l)].add(wl)
            ms = w.get("multiSynonyms")
            if isinstance(ms, dict) and isinstance(ms.get("options"), list):
                for opt in ms["options"]:
                    if isinstance(opt, dict) and isinstance(opt.get("word"), str) and isinstance(opt.get("isSynonym"), bool):
                        ol = opt["word"].lower().strip()
                        if wl and ol:
                            if opt["isSynonym"]:
                                corp_multi_syns[wl].add(ol)
                                corp_multi_syns[ol].add(wl)
                                if pos_l:
                                    f1_fwd_multi_syns[(wl, pos_l)].add(ol)
                                    if not is_contra:
                                        f1_rev_multi_syns[(ol, pos_l)].add(wl)
                            else:
                                corp_multi_non_syns[wl].add(ol)

    def f1_same_pos_syns(wl: str, pos_l: str) -> set[str]:
        k = (wl, pos_l)
        out = f1_fwd_syns[k] | f1_fwd_multi_syns[k] | f1_rev_syns[k] | f1_rev_multi_syns[k]
        out.discard(wl)
        return out

    def f1_same_pos_ants(wl: str, pos_l: str) -> set[str]:
        k = (wl, pos_l)
        out = f1_fwd_ants[k] | f1_rev_ants[k]
        out.discard(wl)
        return out

    # Report per-source stats containers
    source_summaries: dict[str, dict[str, Any]] = {}

    # 1..8: Per-source entry validation
    for source_id, spec in SOURCES_SPEC.items():
        entries = sources_by_id[source_id]
        expected_count = spec["expected_count"]
        wps = spec["words_per_set"]
        pos_counter: Counter[str] = Counter()
        correct_idx_counter: Counter[int] = Counter()
        sc_match_kinds: Counter[str] = Counter()
        ex_match_kinds: Counter[str] = Counter()
        syn_lens: Counter[int] = Counter()
        ant_lens: Counter[int] = Counter()
        multi_opt_lens: Counter[int] = Counter()
        multi_true_counts: Counter[int] = Counter()
        multi_true_not_in_syns = 0
        multi_true_total = 0
        contronyms: list[str] = []

        # F4 multiSynonyms trackers
        f4_true_slots = 0
        f4_dist_slots = 0
        f4_true_same_init = 0
        f4_dist_same_init = 0
        f4_true_same_lib = 0
        f4_dist_same_lib = 0
        f4_true_all_corp = 0
        f4_dist_all_corp = 0
        f4_dist_freq: Counter[str] = Counter()
        f4_dist_entries: dict[str, list[str]] = defaultdict(list)

        # F1 curated singleSynonymQuestion / singleAntonymQuestion trackers
        f1_stats: dict[str, dict[str, Any]] = {
            "syn": {
                "count": 0,
                "non_contra": 0,
                "traps": 0,
                "same_initial": 0,
                "dist_slots": 0,
                "corr_global_hw": 0,
                "corr_same_hw": 0,
                "dist_global_hw": 0,
                "dist_same_hw": 0,
                "dist_freq": Counter(),
                "correct_idx": Counter(),
                "set_correct_idx": defaultdict(Counter),
            },
            "ant": {
                "count": 0,
                "non_contra": 0,
                "traps": 0,
                "same_initial": 0,
                "dist_slots": 0,
                "corr_global_hw": 0,
                "corr_same_hw": 0,
                "dist_global_hw": 0,
                "dist_same_hw": 0,
                "dist_freq": Counter(),
                "correct_idx": Counter(),
                "set_correct_idx": defaultdict(Counter),
            },
        }

        if len(entries) != expected_count:
            collector.error(
                source_id, source_id, "schema_count", "root",
                f"Expected {expected_count} entries, found {len(entries)}"
            )

        for pos_idx, w in enumerate(entries, start=1):
            if not isinstance(w, dict):
                collector.error(source_id, f"idx-{pos_idx}", "schema", "entry", "Entry is not a JSON object")
                continue

            eid = str(w.get("id", f"<missing-{pos_idx}>"))
            word = str(w.get("word", ""))

            # Required / unexpected keys
            keys = set(w.keys())
            missing = REQUIRED_ENTRY_KEYS - keys
            extra = keys - ALLOWED_ENTRY_KEYS
            if missing:
                collector.error(source_id, eid, "schema_keys", "entry", f"Missing required keys: {sorted(missing)}", word)
            if extra:
                collector.warn(source_id, eid, "schema_keys", "entry", f"Unexpected extra keys: {sorted(extra)}", word)

            # Optional isContronym & contronymNote
            if "isContronym" in w:
                if not isinstance(w["isContronym"], bool):
                    collector.error(source_id, eid, "schema_type", "isContronym", "isContronym must be boolean", word)
                elif w["isContronym"]:
                    contronyms.append(f"{eid}:{word}")
                    cnote = w.get("contronymNote")
                    if not isinstance(cnote, str) or not cnote.strip():
                        collector.error(source_id, eid, "contronym_note_missing", "contronymNote", "isContronym is true but contronymNote is missing or empty", word)
                    else:
                        check_common_text(collector, source_id, eid, word, "contronymNote", cnote, is_bengali=False, is_prose=True, min_len=10, max_len=240)
                else:
                    collector.warn(source_id, eid, "schema_style", "isContronym", "isContronym is explicitly false (usually omitted)", word)
            elif "contronymNote" in w:
                cnote = w.get("contronymNote")
                if not isinstance(cnote, str) or not cnote.strip():
                    collector.warn(source_id, eid, "schema_style", "contronymNote", "contronymNote present without isContronym=true and is empty", word)
                else:
                    check_common_text(collector, source_id, eid, word, "contronymNote", cnote, is_bengali=False, is_prose=True, min_len=10, max_len=240)

            # ID uniqueness and format
            expected_id = f"{source_id}-{pos_idx:03d}"
            if eid in seen_ids:
                collector.error(source_id, eid, "id_duplicate", "id", f"Duplicate id already used in {seen_ids[eid]}", word)
            else:
                seen_ids[eid] = source_id
            if eid != expected_id:
                collector.error(source_id, eid, "id_continuity", "id", f"Expected id {expected_id!r}, got {eid!r}", word)

            # source / indexInSource / setNumber
            if w.get("source") != source_id:
                collector.error(source_id, eid, "source_mismatch", "source", f"Expected source {source_id!r}, got {w.get('source')!r}", word)
            idx_in_src = w.get("indexInSource")
            if type(idx_in_src) is not int or idx_in_src != pos_idx:
                collector.error(source_id, eid, "index_continuity", "indexInSource", f"Expected indexInSource={pos_idx}, got {idx_in_src!r}", word)
            set_num = w.get("setNumber")
            expected_set = ((pos_idx - 1) // wps) + 1
            if type(set_num) is not int or set_num != expected_set:
                collector.error(source_id, eid, "set_number", "setNumber", f"Expected setNumber={expected_set}, got {set_num!r}", word)

            # word
            if not isinstance(word, str) or not word.strip():
                collector.error(source_id, eid, "schema_type", "word", "word must be non-empty string", word)
            else:
                check_common_text(collector, source_id, eid, word, "word", word, is_bengali=False, is_prose=False, min_len=2, max_len=40)
                if not word[0].isupper():
                    collector.warn(source_id, eid, "word_case", "word", f"Headword does not start with uppercase: {word!r}", word)
                if not re.fullmatch(r"[A-Za-z\u00C0-\u00FF][A-Za-z\u00C0-\u00FF\- ]*", word.strip()):
                    collector.warn(source_id, eid, "word_chars", "word", f"Headword contains unexpected characters: {word!r}", word)

            wl = word.lower().strip()

            # 2. partOfSpeech
            pos = w.get("partOfSpeech")
            if not isinstance(pos, str) or not pos.strip():
                collector.error(source_id, eid, "pos", "partOfSpeech", "partOfSpeech missing or empty", word)
            else:
                pos_counter[pos] += 1
                if pos not in STANDARD_POS:
                    collector.warn(source_id, eid, "pos_unexpected", "partOfSpeech", f"Non-standard partOfSpeech: {pos!r}", word)
                if pos != pos.strip().lower():
                    collector.warn(source_id, eid, "pos_format", "partOfSpeech", f"partOfSpeech should be lowercase/trimmed: {pos!r}", word)

            # 3. pronunciationEn & pronunciationBn
            pron_en = w.get("pronunciationEn")
            if not isinstance(pron_en, str) or not pron_en.strip():
                collector.error(source_id, eid, "pronunciation", "pronunciationEn", "pronunciationEn missing or empty", word)
            else:
                check_common_text(collector, source_id, eid, word, "pronunciationEn", pron_en, is_bengali=False, is_prose=False, min_len=2, max_len=60)
                if not re.search(r"[A-Za-z]", pron_en):
                    collector.error(source_id, eid, "pronunciation", "pronunciationEn", f"No ASCII letters in pronunciationEn: {pron_en!r}", word)
                if re.search(r"[0-9/\\\[\]{}]", pron_en):
                    collector.warn(source_id, eid, "pronunciation", "pronunciationEn", f"Unexpected symbol/digit in pronunciationEn: {pron_en!r}", word)

            pron_bn = w.get("pronunciationBn")
            if not isinstance(pron_bn, str) or not pron_bn.strip():
                collector.error(source_id, eid, "pronunciation", "pronunciationBn", "pronunciationBn missing or empty", word)
            else:
                check_common_text(collector, source_id, eid, word, "pronunciationBn", pron_bn, is_bengali=True, is_prose=False, min_len=2, max_len=60)

            # meanings
            meaning_en = w.get("meaningEn")
            if not isinstance(meaning_en, str) or not meaning_en.strip():
                collector.error(source_id, eid, "meaning", "meaningEn", "meaningEn missing or empty", word)
            else:
                check_common_text(collector, source_id, eid, word, "meaningEn", meaning_en, is_bengali=False, is_prose=False, min_len=4, max_len=220)
                # Find-the-Meaning giveaway check
                matched, mkind = matches_word_in_text(wl, meaning_en)
                if matched:
                    if mkind == "exact":
                        collector.error(source_id, eid, "meaning_giveaway", "meaningEn", f"meaningEn contains exact headword {word!r}: {meaning_en!r}", word)
                    else:
                        collector.warn(source_id, eid, "meaning_giveaway", "meaningEn", f"meaningEn contains inflected/derived form of {word!r}: {meaning_en!r}", word)
                else:
                    for tok in _tokenize_words(meaning_en):
                        if is_obvious_derivative(wl, tok):
                            collector.warn(source_id, eid, "meaning_giveaway", "meaningEn", f"meaningEn contains possible derivative {tok!r} of {word!r}: {meaning_en!r}", word)
                            break

            meaning_bn = w.get("meaningBn")
            if not isinstance(meaning_bn, str) or not meaning_bn.strip():
                collector.error(source_id, eid, "meaning", "meaningBn", "meaningBn missing or empty", word)
            else:
                check_common_text(collector, source_id, eid, word, "meaningBn", meaning_bn, is_bengali=True, is_prose=False, min_len=2, max_len=160)

            # 4. examples
            examples = w.get("examples")
            if not isinstance(examples, list):
                collector.error(source_id, eid, "examples", "examples", "examples must be a list", word)
            else:
                if len(examples) != 2:
                    collector.error(source_id, eid, "examples_count", "examples", f"Expected exactly 2 examples, got {len(examples)}", word)
                for ex_i, ex in enumerate(examples):
                    ef = f"examples[{ex_i}]"
                    if not isinstance(ex, dict):
                        collector.error(source_id, eid, "examples", ef, "Example item must be object", word)
                        continue
                    ex_keys = set(ex.keys())
                    if ex_keys != {"en", "bn"}:
                        collector.error(source_id, eid, "examples_keys", ef, f"Expected keys {{'en','bn'}}, got {sorted(ex_keys)}", word)
                    ex_en = ex.get("en")
                    if not isinstance(ex_en, str) or not ex_en.strip():
                        collector.error(source_id, eid, "examples", f"{ef}.en", "Example en missing or empty", word)
                    else:
                        check_common_text(collector, source_id, eid, word, f"{ef}.en", ex_en, is_bengali=False, is_prose=True, min_len=15, max_len=350)
                        matched, mkind = matches_word_in_text(wl, ex_en)
                        ex_match_kinds[mkind] += 1
                        if not matched:
                            collector.error(source_id, eid, "example_missing_headword", f"{ef}.en", f"Headword/inflection {word!r} not found in example: {ex_en!r}", word)
                        if not re.search(r"[.!?][\"'”’)]*$", ex_en.strip()):
                            collector.warn(source_id, eid, "example_punctuation", f"{ef}.en", f"Example en missing terminal punctuation: {ex_en[-30:]!r}", word)
                    ex_bn = ex.get("bn")
                    if not isinstance(ex_bn, str) or not ex_bn.strip():
                        collector.error(source_id, eid, "examples", f"{ef}.bn", "Example bn missing or empty", word)
                    else:
                        check_common_text(collector, source_id, eid, word, f"{ef}.bn", ex_bn, is_bengali=True, is_prose=True, min_len=8, max_len=400, allow_latin_in_bn=True)
                        sbn = ex_bn.strip()
                        if (sbn.startswith("(") and sbn.endswith(")")) or (sbn.startswith("（") and sbn.endswith("）")):
                            collector.error(source_id, eid, "example_outer_parens", f"{ef}.bn", "examples[*].bn has outer wrapping parentheses", word)

            # 5. sentenceCompletion
            sc = w.get("sentenceCompletion")
            if not isinstance(sc, dict):
                collector.error(source_id, eid, "sentence_completion", "sentenceCompletion", "sentenceCompletion must be an object", word)
            else:
                sc_keys = set(sc.keys())
                sc_missing = REQUIRED_SC_KEYS - sc_keys
                sc_extra = sc_keys - REQUIRED_SC_KEYS
                if sc_missing:
                    collector.error(source_id, eid, "sc_keys", "sentenceCompletion", f"Missing keys: {sorted(sc_missing)}", word)
                if sc_extra:
                    collector.warn(source_id, eid, "sc_keys", "sentenceCompletion", f"Unexpected extra keys: {sorted(sc_extra)}", word)

                swb = sc.get("sentenceWithBlank")
                if not isinstance(swb, str) or not swb.strip():
                    collector.error(source_id, eid, "sc_blank", "sentenceCompletion.sentenceWithBlank", "sentenceWithBlank missing or empty", word)
                else:
                    check_common_text(collector, source_id, eid, word, "sentenceCompletion.sentenceWithBlank", swb, is_bengali=False, is_prose=True, min_len=20, max_len=450)
                    blanks = BLANK_EXACT_RE.findall(swb)
                    runs = ANY_UNDERSCORE_RUN_RE.findall(swb)
                    bad_runs = [r for r in runs if len(r) != 5]
                    if len(blanks) != 1:
                        collector.error(source_id, eid, "sc_blank", "sentenceCompletion.sentenceWithBlank", f"Expected exact '_____' once, found {len(blanks)} (all underscore runs: {[len(r) for r in runs]})", word)
                    elif bad_runs:
                        collector.warn(source_id, eid, "sc_blank_stray", "sentenceCompletion.sentenceWithBlank", f"Stray underscore runs of length {[len(r) for r in bad_runs]}", word)

                opts = sc.get("options")
                cidx = sc.get("correctIndex")
                if not isinstance(opts, list) or len(opts) != 5:
                    collector.error(source_id, eid, "sc_options", "sentenceCompletion.options", f"Expected 5 options, got {len(opts) if isinstance(opts, list) else type(opts).__name__}", word)
                else:
                    seen_opts: set[str] = set()
                    for oi, opt in enumerate(opts):
                        if not isinstance(opt, str) or not opt.strip():
                            collector.error(source_id, eid, "sc_options", f"sentenceCompletion.options[{oi}]", "Option must be non-empty string", word)
                            continue
                        check_common_text(collector, source_id, eid, word, f"sentenceCompletion.options[{oi}]", opt, is_bengali=False, is_prose=False, min_len=2, max_len=50)
                        if not opt.strip()[0].isupper():
                            collector.error(source_id, eid, "sc_option_case", f"sentenceCompletion.options[{oi}]", f"Option does not start with uppercase letter: {opt!r}", word)
                        ol = opt.strip().lower()
                        if ol in seen_opts:
                            collector.error(source_id, eid, "sc_duplicate_option", "sentenceCompletion.options", f"Duplicate option {opt!r}", word)
                        seen_opts.add(ol)

                    if type(cidx) is not int or not (0 <= cidx <= 4):
                        collector.error(source_id, eid, "sc_correct_index", "sentenceCompletion.correctIndex", f"correctIndex must be int in 0..4, got {cidx!r}", word)
                    else:
                        correct_idx_counter[cidx] += 1
                        correct_opt = opts[cidx]
                        if isinstance(correct_opt, str):
                            cl = correct_opt.strip().lower()
                            if cl == wl:
                                sc_match_kinds["exact"] += 1
                            else:
                                matched, mkind = matches_word_in_text(wl, correct_opt)
                                if matched:
                                    sc_match_kinds["inflected"] += 1
                                else:
                                    sc_match_kinds["mismatch"] += 1
                                    collector.error(source_id, eid, "sc_answer_mismatch", "sentenceCompletion.options", f"Correct option {correct_opt!r} does not match headword/inflection {word!r}", word)
                    # Check if any non-correct option also matches headword literally
                    if isinstance(cidx, int) and 0 <= cidx < len(opts):
                        for oi, opt in enumerate(opts):
                            if oi != cidx and isinstance(opt, str) and opt.strip().lower() == wl:
                                collector.error(source_id, eid, "sc_answer_duplicate_hw", "sentenceCompletion.options", f"Incorrect option[{oi}] equals headword {word!r}", word)

                ombn = sc.get("optionMeaningsBn")
                if not isinstance(ombn, list) or len(ombn) != 5:
                    collector.error(source_id, eid, "sc_option_meanings", "sentenceCompletion.optionMeaningsBn", f"Expected 5 optionMeaningsBn, got {len(ombn) if isinstance(ombn, list) else type(ombn).__name__}", word)
                else:
                    seen_mbn: list[str] = []
                    for oi, m in enumerate(ombn):
                        if not isinstance(m, str) or not m.strip():
                            collector.error(source_id, eid, "sc_option_meanings", f"sentenceCompletion.optionMeaningsBn[{oi}]", "optionMeaningsBn item missing or empty", word)
                        else:
                            check_common_text(collector, source_id, eid, word, f"sentenceCompletion.optionMeaningsBn[{oi}]", m, is_bengali=True, is_prose=False, min_len=2, max_len=160)
                            norm_m = unicodedata.normalize("NFC", m.strip())
                            if norm_m in seen_mbn:
                                collector.warn(source_id, eid, "sc_duplicate_meaning_bn", "sentenceCompletion.optionMeaningsBn", f"Duplicate optionMeaningsBn text: {norm_m[:40]!r}", word)
                            seen_mbn.append(norm_m)

                exp_en = sc.get("explanationEn")
                if not isinstance(exp_en, str) or not exp_en.strip():
                    collector.error(source_id, eid, "sc_explanation", "sentenceCompletion.explanationEn", "explanationEn missing or empty", word)
                else:
                    check_common_text(collector, source_id, eid, word, "sentenceCompletion.explanationEn", exp_en, is_bengali=False, is_prose=True, min_len=25, max_len=700)
                    if isinstance(opts, list) and type(cidx) is int and 0 <= cidx < len(opts) and isinstance(opts[cidx], str):
                        if not matches_word_in_text(wl, exp_en)[0] and opts[cidx].lower() not in exp_en.lower():
                            collector.warn(source_id, eid, "sc_explanation_missing_answer", "sentenceCompletion.explanationEn", f"explanationEn does not mention headword {word!r} or answer {opts[cidx]!r}", word)

                st_bn = sc.get("sentenceTranslationBn")
                if not isinstance(st_bn, str) or not st_bn.strip():
                    collector.error(source_id, eid, "sc_translation", "sentenceCompletion.sentenceTranslationBn", "sentenceTranslationBn missing or empty", word)
                else:
                    check_common_text(collector, source_id, eid, word, "sentenceCompletion.sentenceTranslationBn", st_bn, is_bengali=True, is_prose=True, min_len=15, max_len=600, allow_latin_in_bn=True)
                    if "_____" in st_bn or "___" in st_bn:
                        collector.error(source_id, eid, "sc_translation_blank", "sentenceCompletion.sentenceTranslationBn", "Untranslated blank underscores left in sentenceTranslationBn", word)

            # 6. synonyms / antonyms
            syns = w.get("synonyms")
            ants = w.get("antonyms")
            syn_lowers: list[str] = []
            ant_lowers: list[str] = []

            if not isinstance(syns, list):
                collector.error(source_id, eid, "synonyms", "synonyms", "synonyms must be a list", word)
            else:
                syn_lens[len(syns)] += 1
                if not (3 <= len(syns) <= 4):
                    collector.error(source_id, eid, "synonyms_count", "synonyms", f"Expected 3-4 synonyms, got {len(syns)}", word)
                seen_s: set[str] = set()
                for si, s in enumerate(syns):
                    if not isinstance(s, str) or not s.strip():
                        collector.error(source_id, eid, "synonyms", f"synonyms[{si}]", "Synonym must be non-empty string", word)
                        continue
                    check_common_text(collector, source_id, eid, word, f"synonyms[{si}]", s, is_bengali=False, is_prose=False, min_len=2, max_len=45)
                    sl = s.strip().lower()
                    if sl in seen_s:
                        collector.error(source_id, eid, "synonyms_duplicate", "synonyms", f"Duplicate synonym {s!r}", word)
                    seen_s.add(sl)
                    syn_lowers.append(sl)
                    if sl == wl:
                        collector.error(source_id, eid, "synonyms_self", "synonyms", f"Headword {word!r} listed as its own synonym", word)
                    elif is_obvious_derivative(wl, sl):
                        collector.warn(source_id, eid, "synonyms_derivative", "synonyms", f"Synonym {s!r} appears to be a derivative of headword {word!r}", word)

            if not isinstance(ants, list):
                collector.error(source_id, eid, "antonyms", "antonyms", "antonyms must be a list", word)
            else:
                ant_lens[len(ants)] += 1
                if not (3 <= len(ants) <= 4):
                    collector.error(source_id, eid, "antonyms_count", "antonyms", f"Expected 3-4 antonyms, got {len(ants)}", word)
                seen_a: set[str] = set()
                for ai, a in enumerate(ants):
                    if not isinstance(a, str) or not a.strip():
                        collector.error(source_id, eid, "antonyms", f"antonyms[{ai}]", "Antonym must be non-empty string", word)
                        continue
                    check_common_text(collector, source_id, eid, word, f"antonyms[{ai}]", a, is_bengali=False, is_prose=False, min_len=2, max_len=45)
                    al = a.strip().lower()
                    if al in seen_a:
                        collector.error(source_id, eid, "antonyms_duplicate", "antonyms", f"Duplicate antonym {a!r}", word)
                    seen_a.add(al)
                    ant_lowers.append(al)
                    if al == wl:
                        collector.error(source_id, eid, "antonyms_self", "antonyms", f"Headword {word!r} listed as its own antonym", word)
                    elif is_obvious_derivative(wl, al):
                        # Intentional negation prefixes (e.g., happy/unhappy) do not share prefix so won't trigger here
                        collector.warn(source_id, eid, "antonyms_derivative", "antonyms", f"Antonym {a!r} appears to be a derivative of headword {word!r}", word)

            overlap = set(syn_lowers) & set(ant_lowers)
            if overlap:
                collector.error(source_id, eid, "syn_ant_overlap", "synonyms/antonyms", f"Terms appear in both synonyms and antonyms: {sorted(overlap)}", word)

            # Check cross-corpus syn/ant contradiction for this word (unless contronym)
            if not w.get("isContronym"):
                cross_conflict = (set(syn_lowers) & corp_direct_ants.get(wl, set())) | (set(ant_lowers) & corp_direct_syns.get(wl, set()))
                if cross_conflict:
                    collector.warn(
                        source_id, eid, "cross_corpus_syn_ant_conflict", "synonyms/antonyms",
                        f"Terms conflict between synonym/antonym across corpus entries (contronym candidate?): {sorted(cross_conflict)}",
                        word,
                    )

            # 7. multiSynonyms
            ms = w.get("multiSynonyms")
            if not isinstance(ms, dict):
                collector.error(source_id, eid, "multi_synonyms", "multiSynonyms", "multiSynonyms must be an object", word)
            else:
                if set(ms.keys()) != {"options"}:
                    collector.warn(source_id, eid, "multi_synonyms_keys", "multiSynonyms", f"Expected keys {{'options'}}, got {sorted(ms.keys())}", word)
                mopts = ms.get("options")
                if not isinstance(mopts, list):
                    collector.error(source_id, eid, "multi_synonyms", "multiSynonyms.options", "multiSynonyms.options must be a list", word)
                else:
                    multi_opt_lens[len(mopts)] += 1
                    if len(mopts) < 4 or len(mopts) > 8:
                        collector.error(source_id, eid, "multi_synonyms_count", "multiSynonyms.options", f"Invalid option count {len(mopts)}", word)
                    elif len(mopts) != 6:
                        collector.warn(source_id, eid, "multi_synonyms_count", "multiSynonyms.options", f"Non-standard option count {len(mopts)} (expected 6)", word)
                    seen_m: set[str] = set()
                    true_count = 0
                    for mi, opt in enumerate(mopts):
                        mf = f"multiSynonyms.options[{mi}]"
                        if not isinstance(opt, dict):
                            collector.error(source_id, eid, "multi_synonyms", mf, "Option must be an object", word)
                            continue
                        if set(opt.keys()) != {"word", "isSynonym", "meaningBn"}:
                            collector.error(source_id, eid, "multi_synonyms_keys", mf, f"Expected keys {{'word','isSynonym','meaningBn'}}, got {sorted(opt.keys())}", word)
                        ow = opt.get("word")
                        is_syn = opt.get("isSynonym")
                        omb = opt.get("meaningBn")
                        if not isinstance(ow, str) or not ow.strip():
                            collector.error(source_id, eid, "multi_synonyms", f"{mf}.word", "word missing or empty", word)
                            continue
                        check_common_text(collector, source_id, eid, word, f"{mf}.word", ow, is_bengali=False, is_prose=False, min_len=2, max_len=45)
                        if not ow.strip()[0].isupper():
                            collector.error(source_id, eid, "multi_syn_option_case", f"{mf}.word", f"Option word does not start with uppercase letter: {ow!r}", word)
                        if not isinstance(is_syn, bool):
                            collector.error(source_id, eid, "multi_synonyms", f"{mf}.isSynonym", "isSynonym must be boolean", word)
                            continue
                        if not isinstance(omb, str) or not omb.strip():
                            collector.error(source_id, eid, "multi_synonyms", f"{mf}.meaningBn", "meaningBn missing or empty", word)
                        else:
                            check_common_text(collector, source_id, eid, word, f"{mf}.meaningBn", omb, is_bengali=True, is_prose=False, min_len=2, max_len=160)
                            omb_s = omb.strip()
                            if (omb_s.startswith("(") and omb_s.endswith(")")) or (omb_s.startswith("\uFF08") and omb_s.endswith("\uFF09")):
                                collector.error(source_id, eid, "f4_meaning_outer_parens", f"{mf}.meaningBn", "multiSynonyms option meaningBn has outer wrapping parentheses", word)

                        owl = ow.strip().lower()
                        if owl in seen_m:
                            collector.error(source_id, eid, "multi_syn_duplicate", "multiSynonyms.options", f"Duplicate option {ow!r}", word)
                        seen_m.add(owl)
                        if owl == wl:
                            collector.error(source_id, eid, "multi_syn_self", mf, f"Headword {word!r} appears inside multiSynonyms options", word)

                        if is_syn:
                            true_count += 1
                            multi_true_total += 1
                            f4_true_slots += 1
                            if word and ow.strip()[:1].upper() == word[:1].upper():
                                f4_true_same_init += 1
                            if owl in f1_source_hw[source_id]:
                                f4_true_same_lib += 1
                            if owl in f1_global_hw:
                                f4_true_all_corp += 1
                            if owl in ant_lowers:
                                collector.error(source_id, eid, "multi_syn_true_in_antonyms", mf, f"Option {ow!r} marked isSynonym=true but is in entry.antonyms", word)
                            elif owl in corp_direct_ants.get(wl, set()) and not w.get("isContronym"):
                                collector.warn(source_id, eid, "multi_syn_true_corpus_ant", mf, f"Option {ow!r} marked isSynonym=true but listed as antonym of {word!r} in another entry", word)
                            if owl not in syn_lowers:
                                multi_true_not_in_syns += 1
                        else:
                            f4_dist_slots += 1
                            if word and ow.strip()[:1].upper() == word[:1].upper():
                                f4_dist_same_init += 1
                            if owl in f1_source_hw[source_id]:
                                f4_dist_same_lib += 1
                            if owl in f1_global_hw:
                                f4_dist_all_corp += 1
                            f4_dist_freq[owl] += 1
                            f4_dist_entries[owl].append(eid)
                            if w.get("isContronym") and owl in ant_lowers:
                                collector.error(source_id, eid, "f4_contronym_antonym_distractor", mf, f"Contronym {word!r} has antonym {ow!r} as multiSynonyms distractor", word)
                            pos_l_ms = str(pos or "").lower().strip()
                            if pos_l_ms and owl in f1_headword_pos and pos_l_ms not in f1_headword_pos[owl] and owl not in DUAL_POS_ALLOWLIST:
                                collector.warn(source_id, eid, "f4_pos_mismatch", mf, f"Distractor {ow!r} ({word}, {pos_l_ms}) is single/other-POS headword {sorted(f1_headword_pos[owl])}", word)
                            if owl in syn_lowers:
                                collector.error(source_id, eid, "multi_syn_false_in_synonyms", mf, f"Option {ow!r} marked isSynonym=false but is in entry.synonyms", word)
                            elif owl in corp_direct_syns.get(wl, set()):
                                collector.error(source_id, eid, "multi_syn_false_corpus_syn", mf, f"Option {ow!r} marked isSynonym=false but listed as synonym of {word!r} in corpus", word)
                            elif owl in corp_multi_syns.get(wl, set()):
                                collector.warn(source_id, eid, "multi_syn_false_corpus_multisyn", mf, f"Option {ow!r} marked isSynonym=false but marked isSynonym=true for {word!r} in another entry", word)

                    multi_true_counts[true_count] += 1
                    if true_count == 0 or true_count == len(mopts):
                        collector.error(source_id, eid, "multi_syn_true_count", "multiSynonyms.options", f"Degenerate true synonym count: {true_count}/{len(mopts)}", word)
                    elif true_count != 3:
                        collector.warn(source_id, eid, "multi_syn_true_count", "multiSynonyms.options", f"True synonym count is {true_count} (expected 3)", word)

            # 7b. Optional curated F1 singleSynonymQuestion / singleAntonymQuestion
            pos_l = str(pos or "").lower().strip()
            is_contra_entry = bool(w.get("isContronym"))
            f1_corp_syns = f1_same_pos_syns(wl, pos_l) if pos_l else set()
            f1_corp_ants = f1_same_pos_ants(wl, pos_l) if pos_l else set()
            for short_m, field_name, allowed_correct, same_pool, opp_pool, same_label in (
                ("syn", "singleSynonymQuestion", set(syn_lowers), f1_corp_syns, f1_corp_ants, "synonym"),
                ("ant", "singleAntonymQuestion", set(ant_lowers), f1_corp_ants, f1_corp_syns, "antonym"),
            ):
                if field_name not in w:
                    continue
                fq = w[field_name]
                fs = f1_stats[short_m]
                if not isinstance(fq, dict):
                    collector.error(source_id, eid, "f1_schema", field_name, f"{field_name} must be an object", word)
                    continue
                fq_keys = set(fq.keys())
                fq_miss = {"options", "correctIndex"} - fq_keys
                fq_extra = fq_keys - ALLOWED_SINGLE_CHOICE_KEYS
                if fq_miss:
                    collector.error(source_id, eid, "f1_schema", field_name, f"Missing keys: {sorted(fq_miss)}", word)
                if fq_extra:
                    collector.error(source_id, eid, "f1_schema", field_name, f"Unexpected extra keys: {sorted(fq_extra)}", word)

                fopts = fq.get("options")
                fcidx = fq.get("correctIndex")
                if "optionMeaningsBn" in fq:
                    fmbn = fq["optionMeaningsBn"]
                    if not isinstance(fmbn, list) or len(fmbn) != 4:
                        collector.error(source_id, eid, "f1_schema", f"{field_name}.optionMeaningsBn", "optionMeaningsBn must be a list of 4 strings", word)
                    else:
                        for oi, m in enumerate(fmbn):
                            if not isinstance(m, str) or not m.strip():
                                collector.error(source_id, eid, "f1_schema", f"{field_name}.optionMeaningsBn[{oi}]", "optionMeaningsBn item must be non-empty string", word)
                            else:
                                check_common_text(collector, source_id, eid, word, f"{field_name}.optionMeaningsBn[{oi}]", m, is_bengali=True, is_prose=False, min_len=2, max_len=160)

                if not isinstance(fopts, list) or len(fopts) != 4:
                    collector.error(source_id, eid, "f1_options", f"{field_name}.options", "Expected exactly 4 options", word)
                    continue
                if type(fcidx) is not int or not (0 <= fcidx <= 3):
                    collector.error(source_id, eid, "f1_correct_index", f"{field_name}.correctIndex", f"correctIndex must be int in 0..3, got {fcidx!r}", word)
                    continue

                seen_fopts: set[str] = set()
                opp_hits: list[str] = []
                valid_fopts = True
                for oi, opt in enumerate(fopts):
                    of = f"{field_name}.options[{oi}]"
                    if not isinstance(opt, str) or not opt:
                        collector.error(source_id, eid, "f1_options", of, "Option must be non-empty string", word)
                        valid_fopts = False
                        continue
                    if opt != opt.strip():
                        collector.error(source_id, eid, "f1_option_hygiene", of, f"Leading/trailing whitespace: {opt!r}", word)
                    if "  " in opt:
                        collector.error(source_id, eid, "f1_option_hygiene", of, f"Consecutive double spaces: {opt!r}", word)
                    if "\u2014" in opt:
                        collector.error(source_id, eid, "f1_option_hygiene", of, f"Em dash (U+2014) found: {opt!r}", word)
                    if not opt.isascii():
                        collector.error(source_id, eid, "f1_option_hygiene", of, f"Non-ASCII character in option: {opt!r}", word)
                    os_ = opt.strip()
                    if os_ and not os_[0].isupper():
                        collector.error(source_id, eid, "f1_option_case", of, f"Option must start with uppercase: {opt!r}", word)
                    if os_ and len(os_) >= 2 and os_.isupper():
                        collector.error(source_id, eid, "f1_option_case", of, f"Option must not be ALL-CAPS: {opt!r}", word)
                    if os_ and not re.fullmatch(r"[A-Za-z][A-Za-z'\-]*(?: [A-Za-z][A-Za-z'\-]*)*", os_):
                        collector.error(source_id, eid, "f1_option_hygiene", of, f"Disallowed characters in option: {opt!r}", word)
                    ol = os_.lower()
                    if ol in seen_fopts:
                        collector.error(source_id, eid, "f1_duplicate_option", f"{field_name}.options", f"Duplicate option {opt!r}", word)
                    seen_fopts.add(ol)
                    if ol == wl:
                        collector.error(source_id, eid, "f1_self_option", of, f"Option equals headword {word!r}", word)

                    if oi == fcidx:
                        if ol not in allowed_correct:
                            collector.error(source_id, eid, "f1_answer_mismatch", of, f"Correct option {opt!r} not in entry.{same_label}s", word)
                    else:
                        if ol in same_pool:
                            collector.error(source_id, eid, "f1_distractor_collision", of, f"Distractor {opt!r} collides with same-POS {same_label} in corpus", word)
                        elif ol in opp_pool:
                            opp_hits.append(opt)

                if not valid_fopts:
                    continue

                if is_contra_entry:
                    if opp_hits:
                        collector.error(source_id, eid, "f1_contronym_trap", field_name, f"Opposite-sense trap forbidden on contronym: {opp_hits}", word)
                else:
                    if len(opp_hits) > 1:
                        collector.error(source_id, eid, "f1_multiple_traps", field_name, f"Found {len(opp_hits)} opposite-sense traps (max 1): {opp_hits}", word)

                fs["count"] += 1
                fs["correct_idx"][fcidx] += 1
                if type(set_num) is int:
                    fs["set_correct_idx"][set_num][fcidx] += 1
                if not is_contra_entry:
                    fs["non_contra"] += 1
                    if len(opp_hits) == 1:
                        fs["traps"] += 1
                for oi, opt in enumerate(fopts):
                    ol = opt.strip().lower()
                    if oi == fcidx:
                        if ol in f1_global_hw:
                            fs["corr_global_hw"] += 1
                        if ol in f1_source_hw[source_id]:
                            fs["corr_same_hw"] += 1
                    else:
                        fs["dist_slots"] += 1
                        if word and opt.strip()[:1].upper() == word[:1].upper():
                            fs["same_initial"] += 1
                        if ol in f1_global_hw:
                            fs["dist_global_hw"] += 1
                        if ol in f1_source_hw[source_id]:
                            fs["dist_same_hw"] += 1
                        fs["dist_freq"][ol] += 1

        # Duplicate headwords within source -> ERROR
        for wl, items in sorted(headwords_by_source[source_id].items()):
            if len(items) > 1:
                ids = [x.get("id") for x in items]
                collector.error(source_id, str(ids[0]), "duplicate_headword_within_source", "word", f"Duplicate headword {wl!r} within {source_id}: {ids}", items[0].get("word", ""))

        # correctIndex balance warning
        n = len(entries)
        if n > 0:
            pcts = {i: round(correct_idx_counter[i] * 100.0 / n, 1) for i in range(5)}
            spread = max(pcts.values()) - min(pcts.values())
            if spread > 10.0:
                collector.warn(source_id, source_id, "sc_index_imbalance", "sentenceCompletion.correctIndex", f"correctIndex spread {spread:.1f}pp: {pcts}")

        # F1 curated balance checks & summary payload
        f1_summary: dict[str, Any] = {}
        for short_m, field_name in (("syn", "singleSynonymQuestion"), ("ant", "singleAntonymQuestion")):
            fs = f1_stats[short_m]
            cnt = fs["count"]
            if cnt == 0:
                continue
            c_counts = {i: fs["correct_idx"][i] for i in range(4)}
            c_pcts = {i: round(c_counts[i] * 100.0 / cnt, 2) for i in range(4)}
            spread = max(c_pcts.values()) - min(c_pcts.values())
            if spread > 4.0:
                collector.warn(
                    source_id, source_id, "f1_index_imbalance", f"{field_name}.correctIndex",
                    f"{field_name} library correctIndex spread {spread:.2f}pp > 4pp: {c_counts} ({c_pcts}%)"
                )
            for snum, scnt in sorted(fs["set_correct_idx"].items()):
                vals = [scnt[i] for i in range(4)]
                if max(vals) - min(vals) > 2:
                    collector.warn(
                        source_id, f"{source_id}-set{snum}", "f1_set_index_imbalance", f"{field_name}.correctIndex",
                        f"Set {snum} correctIndex max-min={max(vals)-min(vals)} > 2: {vals}"
                    )
            non_c = fs["non_contra"]
            dslots = fs["dist_slots"]
            f1_summary[short_m] = {
                "coverage": f"{cnt}/{n}",
                "count": cnt,
                "correctIndex": {str(i): c_counts[i] for i in range(4)},
                "correctIndexPct": {str(i): c_pcts[i] for i in range(4)},
                "correctIndexSpreadPp": round(spread, 2),
                "trapRatePct": round(fs["traps"] * 100.0 / non_c, 2) if non_c else 0.0,
                "traps": f"{fs['traps']}/{non_c}",
                "sameInitialPct": round(fs["same_initial"] * 100.0 / dslots, 2) if dslots else 0.0,
                "sameInitial": f"{fs['same_initial']}/{dslots}",
                "correctIn3CorpusPct": round(fs["corr_global_hw"] * 100.0 / cnt, 2),
                "correctInSameLibPct": round(fs["corr_same_hw"] * 100.0 / cnt, 2),
                "distractorsIn3CorpusPct": round(fs["dist_global_hw"] * 100.0 / dslots, 2) if dslots else 0.0,
                "distractorsInSameLibPct": round(fs["dist_same_hw"] * 100.0 / dslots, 2) if dslots else 0.0,
                "topRepeatedDistractors": fs["dist_freq"].most_common(12),
            }

        # F4 multiSynonyms library-wide checks & metrics
        f4_reused_over_3 = [(dw, c) for dw, c in f4_dist_freq.most_common() if c > 3]
        f4_max_reuse = max(f4_dist_freq.values()) if f4_dist_freq else 0
        f4_si_true_pct = round(f4_true_same_init * 100.0 / f4_true_slots, 2) if f4_true_slots else 0.0
        f4_si_dist_pct = round(f4_dist_same_init * 100.0 / f4_dist_slots, 2) if f4_dist_slots else 0.0
        f4_sl_true_pct = round(f4_true_same_lib * 100.0 / f4_true_slots, 2) if f4_true_slots else 0.0
        f4_sl_dist_pct = round(f4_dist_same_lib * 100.0 / f4_dist_slots, 2) if f4_dist_slots else 0.0
        f4_ac_true_pct = round(f4_true_all_corp * 100.0 / f4_true_slots, 2) if f4_true_slots else 0.0
        f4_ac_dist_pct = round(f4_dist_all_corp * 100.0 / f4_dist_slots, 2) if f4_dist_slots else 0.0

        f4_is_strict = source_id in strict_f4
        for dw, c in f4_reused_over_3:
            sample_ids = ", ".join(f4_dist_entries[dw][:6])
            if len(f4_dist_entries[dw]) > 6:
                sample_ids += f" (+{len(f4_dist_entries[dw]) - 6} more)"
            collector.add(
                "error" if f4_is_strict else "warning",
                source_id,
                source_id,
                "f4_distractor_reuse_cap",
                "multiSynonyms.options",
                f"Distractor {dw!r} reused {c} times (> 3 cap): {sample_ids}",
            )
        if f4_dist_slots > 0:
            if f4_si_dist_pct < 8.0:
                collector.warn(
                    source_id,
                    source_id,
                    "f4_same_initial_skew",
                    "multiSynonyms.options",
                    f"Same-initial distractor rate {f4_si_dist_pct:.2f}% < 8% (true={f4_si_true_pct:.2f}%)",
                )
            elif f4_si_true_pct > 0 and (
                f4_si_dist_pct > 2.0 * f4_si_true_pct or f4_si_true_pct > 2.0 * f4_si_dist_pct
            ):
                collector.warn(
                    source_id,
                    source_id,
                    "f4_same_initial_skew",
                    "multiSynonyms.options",
                    f"Same-initial rate diverges >2x (true={f4_si_true_pct:.2f}% vs dist={f4_si_dist_pct:.2f}%)",
                )
        if f4_dist_slots > 0 and f4_true_slots > 0:
            if abs(f4_sl_true_pct - f4_sl_dist_pct) > 25.0:
                collector.warn(
                    source_id,
                    source_id,
                    "f4_corpus_membership_skew",
                    "multiSynonyms.options",
                    f"Same-lib membership skew > 25pp (true={f4_sl_true_pct:.2f}% vs dist={f4_sl_dist_pct:.2f}%)",
                )
            if abs(f4_ac_true_pct - f4_ac_dist_pct) > 25.0:
                collector.warn(
                    source_id,
                    source_id,
                    "f4_corpus_membership_skew",
                    "multiSynonyms.options",
                    f"3-corpus membership skew > 25pp (true={f4_ac_true_pct:.2f}% vs dist={f4_ac_dist_pct:.2f}%)",
                )

        f4_summary: dict[str, Any] = {
            "uniqueDistractors": len(f4_dist_freq),
            "reusedOver3": len(f4_reused_over_3),
            "maxDistractorReuse": f4_max_reuse,
            "topDistractors": f4_dist_freq.most_common(12),
            "sameInitialTruePct": f4_si_true_pct,
            "sameInitialDistPct": f4_si_dist_pct,
            "sameLibTruePct": f4_sl_true_pct,
            "sameLibDistPct": f4_sl_dist_pct,
            "allCorpTruePct": f4_ac_true_pct,
            "allCorpDistPct": f4_ac_dist_pct,
        }

        source_summaries[source_id] = {
            "totalEntries": len(entries),
            "posCounts": dict(sorted(pos_counter.items())),
            "contronyms": contronyms,
            "sentenceCompletionCorrectIndex": {str(i): correct_idx_counter[i] for i in range(5)},
            "sentenceCompletionCorrectIndexPct": {str(i): round(correct_idx_counter[i] * 100.0 / n, 2) if n else 0 for i in range(5)},
            "sentenceCompletionMatchKinds": dict(sc_match_kinds),
            "exampleHeadwordMatchKinds": dict(ex_match_kinds),
            "synonymsLengthDist": dict(sorted(syn_lens.items())),
            "antonymsLengthDist": dict(sorted(ant_lens.items())),
            "multiSynOptionCountDist": dict(sorted(multi_opt_lens.items())),
            "multiSynTrueCountDist": dict(sorted(multi_true_counts.items())),
            "multiSynTrueNotInSynonymsField": multi_true_not_in_syns,
            "multiSynTrueTotal": multi_true_total,
            "f1Curated": f1_summary,
            "f4MultiSynonyms": f4_summary,
        }

    # Duplicate headwords ACROSS sources -> WARNING (with POS/syn/ant conflict check)
    cross_source_dups: list[dict[str, Any]] = []
    for wl, items in sorted(headwords_global.items()):
        srcs = sorted({x.get("source") for x in items})
        if len(srcs) > 1:
            pos_set = {x.get("partOfSpeech") for x in items}
            ids = [x.get("id") for x in items]
            cross_source_dups.append({
                "word": items[0].get("word", wl),
                "sources": srcs,
                "ids": ids,
                "posList": [x.get("partOfSpeech") for x in items],
                "samePos": len(pos_set) == 1,
            })
            if len(pos_set) > 1:
                collector.warn(
                    "cross_corpus", ",".join(ids), "duplicate_headword_pos_mismatch", "word",
                    f"Headword {items[0].get('word')!r} appears across {srcs} with DIFFERENT POS: {[x.get('partOfSpeech') for x in items]}",
                    items[0].get("word", ""),
                )

    # 9. Simulate JS generators from src/data/index.ts for every entry
    sim_stats: dict[str, dict[str, int]] = {s: defaultdict(int) for s in SOURCES_SPEC}
    for source_id, entries in sources_by_id.items():
        for w in entries:
            if not isinstance(w, dict) or "word" not in w or "id" not in w:
                continue
            eid = w["id"]
            word = w["word"]
            wl = word.lower().strip()
            is_contronym = bool(w.get("isContronym"))
            direct_syns = corp_direct_syns.get(wl, set())
            direct_ants = corp_direct_ants.get(wl, set())
            multi_syns_g = corp_multi_syns.get(wl, set())

            # (9a) getMeaningDistractors
            m_dists, used_cross = get_meaning_distractors(w, sources_by_id, all_words, count=3)
            if used_cross:
                sim_stats[source_id]["meaning_used_cross_corpus"] += 1
                collector.warn(source_id, eid, "sim_meaning_cross_corpus", "meaning", f"Meaning distractors fell back to cross-corpus pool (POS={w.get('partOfSpeech')})", word)
            if len(m_dists) < 3:
                sim_stats[source_id]["meaning_too_few"] += 1
                collector.error(source_id, eid, "sim_meaning_count", "meaning", f"Only {len(m_dists)}/3 meaning distractors generated", word)
            seen_mw: set[str] = {wl}
            for d in m_dists:
                dl = d["word"].lower().strip()
                if dl in seen_mw:
                    collector.error(source_id, eid, "sim_meaning_dup", "meaning", f"Duplicate/self meaning distractor: {d['word']!r}", word)
                seen_mw.add(dl)
                if dl in direct_syns:
                    sim_stats[source_id]["meaning_syn_conflict"] += 1
                    collector.error(source_id, eid, "sim_meaning_syn_conflict", "meaning", f"Meaning distractor {d['word']!r} ({d['id']}) is listed as SYNONYM of {word!r} in corpus", word)
                elif dl in direct_ants:
                    sim_stats[source_id]["meaning_ant_conflict"] += 1
                    collector.error(source_id, eid, "sim_meaning_ant_conflict", "meaning", f"Meaning distractor {d['word']!r} ({d['id']}) is listed as ANTONYM of {word!r} in corpus", word)
                elif dl in multi_syns_g:
                    sim_stats[source_id]["meaning_multisyn_conflict"] += 1
                    collector.warn(source_id, eid, "sim_meaning_multisyn_conflict", "meaning", f"Meaning distractor {d['word']!r} ({d['id']}) is marked true multiSynonym of {word!r} in corpus", word)

            # (9b) getSingleSynonymQuestion
            ss_q = get_single_synonym_question(w, sources_by_id)
            ss_opts = ss_q["options"]
            if ss_q.get("isCurated"):
                sim_stats[source_id]["single_syn_curated"] += 1
            else:
                sim_stats[source_id]["single_syn_fallback"] += 1
            if ss_q["usedAdverbPool"]:
                sim_stats[source_id]["single_syn_adverb_pool"] += 1
            if ss_q["trapWord"] and not ss_q["trapFoundInCorpus"]:
                sim_stats[source_id]["single_syn_trap_bn_fallback"] += 1
            if len(ss_opts) < 4:
                sim_stats[source_id]["single_syn_too_few"] += 1
                collector.error(source_id, eid, "sim_single_syn_count", "single_synonym", f"Only {len(ss_opts)}/4 options generated (POS={w.get('partOfSpeech')})", word)
            if not ss_q.get("isCurated"):
                seen_ss: set[str] = set()
                corr_ss = ss_q["correctSynonym"].lower().strip()
                for o in ss_opts:
                    ol = o["word"].lower().strip()
                    if ol in seen_ss:
                        collector.error(source_id, eid, "sim_single_syn_dup", "single_synonym", f"Duplicate option {o['word']!r}", word)
                    seen_ss.add(ol)
                    if not o["isCorrect"]:
                        if ol == corr_ss:
                            collector.error(source_id, eid, "sim_single_syn_eq_correct", "single_synonym", f"Distractor equals correct option {o['word']!r}", word)
                        if ol == wl:
                            collector.error(source_id, eid, "sim_single_syn_self", "single_synonym", f"Distractor equals target headword {word!r}", word)
                        if ol in direct_syns:
                            sim_stats[source_id]["single_syn_distractor_is_syn"] += 1
                            collector.error(source_id, eid, "sim_single_syn_conflict", "single_synonym", f"Distractor {o['word']!r} is listed as SYNONYM of {word!r} in corpus (isTrap={o['isTrap']})", word)
                        elif ol in multi_syns_g:
                            sim_stats[source_id]["single_syn_distractor_is_multisyn"] += 1
                            collector.warn(source_id, eid, "sim_single_syn_multisyn_conflict", "single_synonym", f"Distractor {o['word']!r} is marked true multiSynonym of {word!r} in corpus", word)
                        elif ol in direct_ants and not o["isTrap"]:
                            if is_contronym:
                                collector.warn(source_id, eid, "sim_single_syn_contronym_ant", "single_synonym", f"Distractor {o['word']!r} is corpus antonym of contronym {word!r}", word)
                            else:
                                sim_stats[source_id]["single_syn_extra_ant_distractor"] += 1
                                collector.warn(source_id, eid, "sim_single_syn_extra_ant", "single_synonym", f"Non-trap distractor {o['word']!r} is listed as antonym of {word!r} in corpus", word)

            # (9c) getSingleAntonymQuestion
            sa_q = get_single_antonym_question(w, sources_by_id)
            sa_opts = sa_q["options"]
            if sa_q.get("isCurated"):
                sim_stats[source_id]["single_ant_curated"] += 1
            else:
                sim_stats[source_id]["single_ant_fallback"] += 1
            if sa_q["usedAdverbPool"]:
                sim_stats[source_id]["single_ant_adverb_pool"] += 1
            if sa_q["trapWord"] and not sa_q["trapFoundInCorpus"]:
                sim_stats[source_id]["single_ant_trap_bn_fallback"] += 1
            if not sa_q["correctFoundInCorpus"]:
                sim_stats[source_id]["single_ant_correct_bn_fallback"] += 1
            if len(sa_opts) < 4:
                sim_stats[source_id]["single_ant_too_few"] += 1
                collector.error(source_id, eid, "sim_single_ant_count", "single_antonym", f"Only {len(sa_opts)}/4 options generated (POS={w.get('partOfSpeech')})", word)
            if not sa_q.get("isCurated"):
                seen_sa: set[str] = set()
                corr_sa = sa_q["correctAntonym"].lower().strip()
                for o in sa_opts:
                    ol = o["word"].lower().strip()
                    if ol in seen_sa:
                        collector.error(source_id, eid, "sim_single_ant_dup", "single_antonym", f"Duplicate option {o['word']!r}", word)
                    seen_sa.add(ol)
                    if not o["isCorrect"]:
                        if ol == corr_sa:
                            collector.error(source_id, eid, "sim_single_ant_eq_correct", "single_antonym", f"Distractor equals correct option {o['word']!r}", word)
                        if ol == wl:
                            collector.error(source_id, eid, "sim_single_ant_self", "single_antonym", f"Distractor equals target headword {word!r}", word)
                        if ol in direct_ants:
                            sim_stats[source_id]["single_ant_distractor_is_ant"] += 1
                            collector.error(source_id, eid, "sim_single_ant_conflict", "single_antonym", f"Distractor {o['word']!r} is listed as ANTONYM of {word!r} in corpus (isTrap={o['isTrap']})", word)
                        elif ol in direct_syns and not o["isTrap"]:
                            if is_contronym:
                                collector.warn(source_id, eid, "sim_single_ant_contronym_syn", "single_antonym", f"Distractor {o['word']!r} is corpus synonym of contronym {word!r}", word)
                            else:
                                sim_stats[source_id]["single_ant_extra_syn_distractor"] += 1
                                collector.warn(source_id, eid, "sim_single_ant_extra_syn", "single_antonym", f"Non-trap distractor {o['word']!r} is listed as synonym of {word!r} in corpus", word)
                        elif ol in multi_syns_g and not o["isTrap"]:
                            collector.warn(source_id, eid, "sim_single_ant_multisyn_conflict", "single_antonym", f"Non-trap distractor {o['word']!r} is marked true multiSynonym of {word!r} in corpus", word)

            # (9d) getMultiSynonymOptions
            ms_opts, used_fallback = get_multi_synonym_options(w, sources_by_id)
            if used_fallback:
                sim_stats[source_id]["multi_syn_used_fallback"] += 1
                collector.warn(source_id, eid, "sim_multi_syn_fallback", "multi_synonym", "multiSynonyms fell back to dynamic generator", word)
            if len(ms_opts) < 6:
                sim_stats[source_id]["multi_syn_too_few"] += 1
                collector.error(source_id, eid, "sim_multi_syn_count", "multi_synonym", f"Only {len(ms_opts)}/6 options generated", word)

    # Top repeated synonyms across entries (summary stat, potential overused generic words)
    top_repeated_syns = [(term, cnt) for term, cnt in syn_usage_count.most_common(25) if cnt >= 8]
    top_repeated_ants = [(term, cnt) for term, cnt in ant_usage_count.most_common(25) if cnt >= 8]

    # Summarize counts
    per_source_counts: dict[str, dict[str, Any]] = {}
    for src in [*SOURCES_SPEC.keys(), "cross_corpus"]:
        errs = [i for i in collector.issues if i["source"] == src and i["severity"] == "error"]
        warns = [i for i in collector.issues if i["source"] == src and i["severity"] == "warning"]
        per_source_counts[src] = {
            "errors": len(errs),
            "warnings": len(warns),
            "errorByCategory": dict(Counter(i["category"] for i in errs).most_common()),
            "warningByCategory": dict(Counter(i["category"] for i in warns).most_common()),
        }

    total_errors = sum(1 for i in collector.issues if i["severity"] == "error")
    total_warnings = sum(1 for i in collector.issues if i["severity"] == "warning")

    report_payload = {
        "totalErrors": total_errors,
        "totalWarnings": total_warnings,
        "perSourceCounts": per_source_counts,
        "sourceSummaries": source_summaries,
        "simulationStats": {k: dict(sorted(v.items())) for k, v in sim_stats.items()},
        "crossSourceDuplicateHeadwordsCount": len(cross_source_dups),
        "crossSourceDuplicateHeadwords": cross_source_dups,
        "topRepeatedSynonyms": top_repeated_syns,
        "topRepeatedAntonyms": top_repeated_ants,
        "knownHeuristics": [
            "Inflection matching uses suffix rules plus an irregular table; rare Latinate/Greek derivatives or compound phrases may occasionally false-positive or false-negative.",
            "meaning_giveaway derivative check uses prefix overlap >= 6 chars and >= 78% of shorter word with standard suffix tails; some etymological cognates may trigger warnings.",
            "cross_corpus_syn_ant_conflict and sim_*_conflict build a symmetric graph from entry.synonyms and entry.antonyms across all 3 corpora; polysemous words may legitimately appear as a synonym in one sense and an antonym in another (e.g., contronyms).",
            "Decomposed Bengali O/AU-kar warning checks U+09C7+U+09BE / U+09C7+U+09D7; precomposed U+09DC/U+09DD/U+09DF are NOT flagged.",
            "multiSynTrueNotInSynonymsField is tracked as a summary metric (not an error) because curated multiSynonyms intentionally diversify beyond the 3 study-card synonyms.",
            "single_syn_trap_bn_fallback / single_ant_trap_bn_fallback / single_ant_correct_bn_fallback are tracked as simulation stats because lookupBn falls back to targetWord.meaningBn whenever a term is absent as a corpus headword.",
        ],
        "issues": collector.issues,
    }

    report_dir.mkdir(parents=True, exist_ok=True)
    json_path = report_dir / "validator_report.json"
    txt_path = report_dir / "validator_report.txt"

    json_path.write_text(json.dumps(report_payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Build readable plain-text report (ASCII-safe for terminal output; details in JSON)
    lines: list[str] = []
    lines.append("VOCAB BOOKS MECHANICAL VALIDATION REPORT")
    lines.append("=" * 64)
    lines.append(f"Total errors:   {total_errors}")
    lines.append(f"Total warnings: {total_warnings}")
    lines.append(f"Cross-source duplicate headwords: {len(cross_source_dups)}")
    lines.append("")

    for src in [*SOURCES_SPEC.keys(), "cross_corpus"]:
        c = per_source_counts[src]
        if src == "cross_corpus" and c["errors"] == 0 and c["warnings"] == 0:
            continue
        lines.append(f"--- {src} ---")
        lines.append(f"  Errors: {c['errors']} | Warnings: {c['warnings']}")
        if c["errorByCategory"]:
            lines.append("  Error categories:")
            for k, v in c["errorByCategory"].items():
                lines.append(f"    {k}: {v}")
        if c["warningByCategory"]:
            lines.append("  Warning categories:")
            for k, v in c["warningByCategory"].items():
                lines.append(f"    {k}: {v}")
        if src in source_summaries:
            ss = source_summaries[src]
            lines.append(f"  Entries: {ss['totalEntries']} | POS: {ss['posCounts']}")
            lines.append(f"  Contronyms flagged: {ss['contronyms']}")
            lines.append(f"  SC correctIndex: {ss['sentenceCompletionCorrectIndex']} ({ss['sentenceCompletionCorrectIndexPct']}%)")
            lines.append(f"  SC match kinds: {ss['sentenceCompletionMatchKinds']}")
            lines.append(f"  Example match kinds: {ss['exampleHeadwordMatchKinds']}")
            lines.append(f"  Synonyms len dist: {ss['synonymsLengthDist']} | Antonyms len dist: {ss['antonymsLengthDist']}")
            lines.append(f"  multiSynonyms opt len: {ss['multiSynOptionCountDist']} | true count: {ss['multiSynTrueCountDist']}")
            lines.append(f"  multiSynonyms true not in synonyms[]: {ss['multiSynTrueNotInSynonymsField']}/{ss['multiSynTrueTotal']}")
            f1c = ss.get("f1Curated", {})
            if f1c:
                for sm, label in (("syn", "F1 Single Syn"), ("ant", "F1 Single Ant")):
                    if sm not in f1c:
                        continue
                    fm = f1c[sm]
                    lines.append(
                        f"  {label}: coverage={fm['coverage']} | idx={fm['correctIndex']} (spread={fm['correctIndexSpreadPp']}pp)"
                    )
                    lines.append(
                        f"    trap={fm['traps']} ({fm['trapRatePct']}%) | sameInit={fm['sameInitial']} ({fm['sameInitialPct']}%)"
                    )
                    lines.append(
                        f"    register 3-corpus: corr={fm['correctIn3CorpusPct']}% dist={fm['distractorsIn3CorpusPct']}% | "
                        f"same-lib: corr={fm['correctInSameLibPct']}% dist={fm['distractorsInSameLibPct']}%"
                    )
                    lines.append(
                        f"    top dist: {', '.join(f'{w}({c})' for w, c in fm['topRepeatedDistractors'])}"
                    )
            f4m = ss.get("f4MultiSynonyms", {})
            if f4m:
                lines.append(
                    f"  F4 multiSynonyms: uniqueDist={f4m['uniqueDistractors']} | reused>3={f4m['reusedOver3']} | maxReuse={f4m['maxDistractorReuse']}"
                )
                lines.append(
                    f"    sameInit: true={f4m['sameInitialTruePct']}% dist={f4m['sameInitialDistPct']}% | "
                    f"same-lib: true={f4m['sameLibTruePct']}% dist={f4m['sameLibDistPct']}% | "
                    f"3-corpus: true={f4m['allCorpTruePct']}% dist={f4m['allCorpDistPct']}%"
                )
                lines.append(
                    f"    top dist: {', '.join(f'{w}({c})' for w, c in f4m['topDistractors'])}"
                )
        if src in sim_stats and sim_stats[src]:
            lines.append("  Generator simulation stats:")
            for k, v in sorted(sim_stats[src].items()):
                lines.append(f"    {k}: {v}")
        lines.append("")

    lines.append("CROSS-SOURCE DUPLICATE HEADWORDS (with POS mismatch)")
    pos_mismatches = [d for d in cross_source_dups if not d["samePos"]]
    lines.append(f"  Total shared headwords: {len(cross_source_dups)} | POS mismatches: {len(pos_mismatches)}")
    for d in pos_mismatches:
        lines.append(f"    {d['word']}: {list(zip(d['ids'], d['posList']))}")
    lines.append("")

    lines.append("TOP REPEATED SYNONYMS (>= 8 entries across all 3 corpora)")
    lines.append("  " + ", ".join(f"{t}({n})" for t, n in top_repeated_syns))
    lines.append("TOP REPEATED ANTONYMS (>= 8 entries across all 3 corpora)")
    lines.append("  " + ", ".join(f"{t}({n})" for t, n in top_repeated_ants))
    lines.append("")

    lines.append("DETAILED ERRORS")
    lines.append("-" * 64)
    for iss in collector.issues:
        if iss["severity"] == "error":
            msg = _ascii_safe(iss["message"])
            lines.append(f"[ERR] {iss['source']} | {iss['id']} ({iss['word']}) | {iss['category']} | {iss['field']} | {msg}")
    lines.append("")

    lines.append("DETAILED WARNINGS")
    lines.append("-" * 64)
    for iss in collector.issues:
        if iss["severity"] == "warning":
            msg = _ascii_safe(iss["message"])
            lines.append(f"[WRN] {iss['source']} | {iss['id']} ({iss['word']}) | {iss['category']} | {iss['field']} | {msg}")
    lines.append("")

    txt_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # Print concise ASCII-safe summary to stdout
    print(f"Wrote JSON report: {json_path}")
    print(f"Wrote text report: {txt_path}")
    print(f"TOTAL errors={total_errors} warnings={total_warnings} cross_source_dups={len(cross_source_dups)}")
    for src in [*SOURCES_SPEC.keys(), "cross_corpus"]:
        c = per_source_counts[src]
        if src == "cross_corpus" and c["errors"] == 0 and c["warnings"] == 0:
            continue
        print(f"  {src}: errors={c['errors']} warnings={c['warnings']} errCats={c['errorByCategory']} warnCats={c['warningByCategory']}")

    return 1 if total_errors > 0 else 0


def _ascii_safe(s: str) -> str:
    """Replace Bengali Unicode chars with <bn> marker in plain-text summary for terminal safety."""
    return re.sub(r"[\u0980-\u09FF]+", "<bn>", s)


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate gre333, wordsmart1, and wordsmart2 JSON datasets.")
    parser.add_argument(
        "--report-dir",
        type=Path,
        default=DEFAULT_REPORT_DIR,
        help="Directory to write validator_report.json and validator_report.txt",
    )
    parser.add_argument(
        "--strict-f4-sources",
        type=str,
        default="gre333,wordsmart1,wordsmart2",
        help="Comma-separated sources enforcing F4 distractor reuse <= 3 as error (e.g., gre333,wordsmart1,wordsmart2).",
    )
    parser.add_argument(
        "--no-fail",
        action="store_true",
        help="Exit 0 even when validation errors are found.",
    )
    args = parser.parse_args()
    strict_f4 = {s.strip() for s in args.strict_f4_sources.split(",") if s.strip()}
    rc = validate_all(args.report_dir, strict_f4_sources=strict_f4)
    return 0 if args.no_fail else rc


if __name__ == "__main__":
    sys.exit(main())
