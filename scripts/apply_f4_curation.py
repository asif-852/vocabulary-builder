#!/usr/bin/env python3
"""Validate and apply hand-curated F4 (Multi-Synonym) patches.

Modes:
  1. --used-distractors --source <gre333|wordsmart1|wordsmart2> --patch-dir <dir>
     Scans all <source>_sets_*.json patch files in <dir>, tallies
     case-insensitive isSynonym=false distractor counts across that library,
     and prints hard-banned (count >= 3), parallel-avoid (count == 2), and
     single-use (count == 1) summaries.

  2. --glossary --words <w1,w2,...>
     Looks up corpus meaningBn values by headword or multiSynonyms option word
     across src/data/{gre333,wordsmart1,wordsmart2}.json (ASCII-safe JSON).

  3. --validate-patch <patch.json> [--patch-dir <dir>]
     Validates a single F4 patch file against all 3 vocab corpora and peer
     <source>_sets_*.json patches in <dir> for the same source.

  4. --apply --source <gre333|wordsmart1|wordsmart2|all> --patch-dir <dir>
     Loads all approved patches for target source(s), verifies 100% coverage,
     re-validates every entry and enforces library-wide distractor reuse <= 3,
     and writes ONLY entry["multiSynonyms"] = {"options": clean_options}
     while preserving exact field order, indentation, line endings, and
     trailing-newline absence.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from apply_f1_curation import (
    CORE_SOURCES,
    DATA_DIR,
    DUAL_POS_ALLOWLIST,
    PATCH_FILENAME_RE,
    REPO_ROOT,
    check_option_hygiene,
    load_corpora,
)
from validate_vocab_books import (
    BENGALI_CHAR_RE,
    BIJOY_SUSPICIOUS_RE,
    BN_DECOMPOSED_O_RE,
    BN_DOUBLE_HASANTA_RE,
    BN_DOUBLE_NUKTA_RE,
    BN_DOUBLE_VOWEL_RE,
    BN_WORD_START_SIGN_RE,
    CTRL_RE,
    LATIN_LETTER_RE,
    MOJIBAKE_RE,
    UNEXPECTED_SCRIPT_RE,
    is_obvious_derivative,
)

ALLOWED_ENTRY_PATCH_KEYS = {"word", "partOfSpeech", "hasTrap", "options"}
ALLOWED_OPTION_KEYS = {"word", "isSynonym", "meaningBn"}
MAX_LIBRARY_DISTRACTOR_REUSE = 3


def ascii_safe(text: str) -> str:
    """Replace Bengali and other non-ASCII characters for safe terminal output."""
    s = re.sub(r"[\u0980-\u09FF]+", "<bn>", str(text))
    out: list[str] = []
    for ch in s:
        if ord(ch) < 128:
            out.append(ch)
        else:
            out.append(f"\\u{ord(ch):04X}")
    return "".join(out)


class F4CorpusIndex:
    """Global and POS-aware cross-corpus graph matching validate_vocab_books.py."""

    def __init__(self, sources: dict[str, list[dict[str, Any]]]) -> None:
        self.sources = sources
        self.entries_by_id: dict[str, dict[str, Any]] = {}
        self.global_headwords: set[str] = set()
        self.source_headwords: dict[str, set[str]] = {s: set() for s in CORE_SOURCES}
        self.headword_pos: dict[str, set[str]] = defaultdict(set)

        # Global symmetric graphs matching scripts/validate_vocab_books.py
        self.corp_direct_syns: dict[str, set[str]] = defaultdict(set)
        self.corp_direct_ants: dict[str, set[str]] = defaultdict(set)
        self.corp_multi_syns: dict[str, set[str]] = defaultdict(set)

        # Provenance maps: (term_a, term_b) -> list[str]
        self.direct_syn_prov: dict[tuple[str, str], list[str]] = defaultdict(list)
        self.direct_ant_prov: dict[tuple[str, str], list[str]] = defaultdict(list)
        self.multi_syn_prov: dict[tuple[str, str], list[str]] = defaultdict(list)

        # POS-aware graphs (excluding contronyms on reverse edges)
        self.fwd_syns_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.fwd_multi_syns_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.fwd_ants_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.rev_syns_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.rev_multi_syns_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.rev_ants_pos: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.pos_syn_prov: dict[tuple[str, str, str], list[str]] = defaultdict(list)
        self.pos_ant_prov: dict[tuple[str, str, str], list[str]] = defaultdict(list)

        # Glossary lookups
        self.glossary_by_word: dict[str, list[dict[str, str]]] = defaultdict(list)

        for src, entries in sources.items():
            for e in entries:
                eid = e["id"]
                eword = e["word"]
                wl = eword.lower().strip()
                pos_l = e["partOfSpeech"].lower().strip()
                is_contra = bool(e.get("isContronym"))
                self.entries_by_id[eid] = e
                self.global_headwords.add(wl)
                self.source_headwords[src].add(wl)
                self.headword_pos[wl].add(pos_l)

                self.glossary_by_word[wl].append(
                    {
                        "word": eword,
                        "source": src,
                        "id": eid,
                        "partOfSpeech": pos_l,
                        "meaningBn": e.get("meaningBn", ""),
                        "matchType": "headword",
                    }
                )

                for s in e.get("synonyms", []):
                    sl = s.lower().strip()
                    if not sl:
                        continue
                    self.corp_direct_syns[wl].add(sl)
                    self.corp_direct_syns[sl].add(wl)
                    self.direct_syn_prov[(wl, sl)].append(f"{eid}.synonyms")
                    self.direct_syn_prov[(sl, wl)].append(f"{eid}.word<-synonyms")
                    self.fwd_syns_pos[(wl, pos_l)].add(sl)
                    self.pos_syn_prov[(wl, pos_l, sl)].append(f"{eid}.synonyms")
                    if not is_contra:
                        self.rev_syns_pos[(sl, pos_l)].add(wl)
                        self.pos_syn_prov[(sl, pos_l, wl)].append(f"{eid}.word<-synonyms")

                for a in e.get("antonyms", []):
                    al = a.lower().strip()
                    if not al:
                        continue
                    self.corp_direct_ants[wl].add(al)
                    self.corp_direct_ants[al].add(wl)
                    self.direct_ant_prov[(wl, al)].append(f"{eid}.antonyms")
                    self.direct_ant_prov[(al, wl)].append(f"{eid}.word<-antonyms")
                    self.fwd_ants_pos[(wl, pos_l)].add(al)
                    self.pos_ant_prov[(wl, pos_l, al)].append(f"{eid}.antonyms")
                    if not is_contra:
                        self.rev_ants_pos[(al, pos_l)].add(wl)
                        self.pos_ant_prov[(al, pos_l, wl)].append(f"{eid}.word<-antonyms")

                ms = e.get("multiSynonyms")
                if isinstance(ms, dict) and isinstance(ms.get("options"), list):
                    for opt in ms["options"]:
                        if not isinstance(opt, dict):
                            continue
                        ow = str(opt.get("word", "")).strip()
                        ol = ow.lower()
                        if not ol:
                            continue
                        if isinstance(opt.get("meaningBn"), str) and opt.get("meaningBn", "").strip():
                            self.glossary_by_word[ol].append(
                                {
                                    "word": ow,
                                    "source": src,
                                    "id": eid,
                                    "partOfSpeech": pos_l,
                                    "meaningBn": opt["meaningBn"],
                                    "matchType": "option",
                                }
                            )
                        if opt.get("isSynonym") is True:
                            self.corp_multi_syns[wl].add(ol)
                            self.corp_multi_syns[ol].add(wl)
                            self.multi_syn_prov[(wl, ol)].append(f"{eid}.multiSynonyms")
                            self.multi_syn_prov[(ol, wl)].append(f"{eid}.word<-multiSynonyms")
                            self.fwd_multi_syns_pos[(wl, pos_l)].add(ol)
                            self.pos_syn_prov[(wl, pos_l, ol)].append(f"{eid}.multiSynonyms")
                            if not is_contra:
                                self.rev_multi_syns_pos[(ol, pos_l)].add(wl)
                                self.pos_syn_prov[(ol, pos_l, wl)].append(f"{eid}.word<-multiSynonyms")

    def same_pos_synonyms(self, wl: str, pos_l: str) -> set[str]:
        k = (wl.lower().strip(), pos_l.lower().strip())
        out = (
            self.fwd_syns_pos[k]
            | self.fwd_multi_syns_pos[k]
            | self.rev_syns_pos[k]
            | self.rev_multi_syns_pos[k]
        )
        out.discard(k[0])
        return out

    def same_pos_antonyms(self, wl: str, pos_l: str) -> set[str]:
        k = (wl.lower().strip(), pos_l.lower().strip())
        out = self.fwd_ants_pos[k] | self.rev_ants_pos[k]
        out.discard(k[0])
        return out

    @staticmethod
    def _fmt_prov(items: list[str]) -> str:
        if not items:
            return "corpus graph"
        uniq = sorted(set(items))
        if len(uniq) > 4:
            return ", ".join(uniq[:4]) + f" (+{len(uniq) - 4} more)"
        return ", ".join(uniq)

    def desc_direct_syn(self, wl: str, term: str) -> str:
        return self._fmt_prov(self.direct_syn_prov.get((wl, term), []))

    def desc_direct_ant(self, wl: str, term: str) -> str:
        return self._fmt_prov(self.direct_ant_prov.get((wl, term), []))

    def desc_multi_syn(self, wl: str, term: str) -> str:
        return self._fmt_prov(self.multi_syn_prov.get((wl, term), []))

    def desc_pos_syn(self, wl: str, pos_l: str, term: str) -> str:
        return self._fmt_prov(self.pos_syn_prov.get((wl, pos_l, term), []))

    def desc_pos_ant(self, wl: str, pos_l: str, term: str) -> str:
        return self._fmt_prov(self.pos_ant_prov.get((wl, pos_l, term), []))


def check_bengali_meaning(val: Any, label: str, errors: list[str]) -> str | None:
    """Validate option meaningBn strictly with ASCII-safe error messages."""
    if not isinstance(val, str):
        errors.append(f"{label}: meaningBn must be a string, got {type(val).__name__}")
        return None
    if not val:
        errors.append(f"{label}: meaningBn is empty")
        return None
    if val != val.strip():
        errors.append(f"{label}: meaningBn has leading/trailing whitespace: {ascii_safe(repr(val))}")
    stripped = val.strip()
    if not stripped:
        errors.append(f"{label}: meaningBn is whitespace-only")
        return None
    if (stripped.startswith("(") and stripped.endswith(")")) or (
        stripped.startswith("\uFF08") and stripped.endswith("\uFF09")
    ):
        errors.append(f"{label}: meaningBn must not have outer wrapping parentheses: {ascii_safe(stripped)}")
    if "\u2014" in stripped:
        errors.append(f"{label}: meaningBn contains em dash (U+2014)")
    if "\u200B" in stripped or "\uFEFF" in stripped:
        errors.append(f"{label}: meaningBn contains zero-width space or BOM")
    ctrl_m = CTRL_RE.search(stripped)
    if ctrl_m:
        errors.append(f"{label}: meaningBn contains control char U+{ord(ctrl_m.group(0)):04X}")
    moj_m = MOJIBAKE_RE.search(stripped)
    if moj_m:
        errors.append(f"{label}: meaningBn contains mojibake sequence: {ascii_safe(repr(moj_m.group(0)))}")
    script_m = UNEXPECTED_SCRIPT_RE.search(stripped)
    if script_m:
        errors.append(f"{label}: meaningBn contains unexpected script char U+{ord(script_m.group(0)):04X}")
    latin_matches = LATIN_LETTER_RE.findall(stripped)
    if latin_matches:
        tokens = re.findall(r"[A-Za-z]+", stripped)
        errors.append(f"{label}: meaningBn contains Latin letters: {tokens}")
    if not BENGALI_CHAR_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains no Bengali Unicode characters: {ascii_safe(stripped)}")
    bijoy_m = BIJOY_SUSPICIOUS_RE.search(stripped)
    if bijoy_m:
        errors.append(f"{label}: meaningBn contains suspicious Bijoy/legacy char U+{ord(bijoy_m.group(0)):04X}")
    if BN_DOUBLE_VOWEL_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains consecutive Bengali vowel signs")
    if BN_DOUBLE_HASANTA_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains consecutive double hasanta")
    if BN_DOUBLE_NUKTA_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains consecutive double nukta")
    if BN_WORD_START_SIGN_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains Bengali combining sign at word start")
    if BN_DECOMPOSED_O_RE.search(stripped):
        errors.append(f"{label}: meaningBn contains decomposed O/AU-kar (use precomposed U+09CB/U+09CC)")
    return stripped


def infer_expected_range(patch_path: Path, corpus: F4CorpusIndex) -> tuple[str | None, set[str] | None]:
    m = PATCH_FILENAME_RE.match(patch_path.name)
    if not m:
        return None, None
    src = m.group(1)
    s_start = int(m.group(2))
    s_end = int(m.group(3))
    expected_ids = {e["id"] for e in corpus.sources[src] if s_start <= e["setNumber"] <= s_end}
    return src, expected_ids


def load_source_patch_files(
    source: str,
    patch_dir: Path,
    skip_path: Path | None = None,
) -> tuple[list[Path], dict[str, dict[str, Any]], list[str]]:
    """Load <source>_sets_*.json files in patch_dir, returning (paths, merged_entries, errors)."""
    if not patch_dir.exists() or not patch_dir.is_dir():
        return [], {}, [f"Patch directory does not exist: {patch_dir}"]
    skip_resolved = skip_path.resolve() if skip_path else None
    paths: list[Path] = []
    merged: dict[str, dict[str, Any]] = {}
    errors: list[str] = []
    id_origin: dict[str, str] = {}

    for p in sorted(patch_dir.glob(f"{source}_sets_*.json")):
        if skip_resolved and p.resolve() == skip_resolved:
            continue
        paths.append(p)
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"{p.name}: failed to parse JSON: {exc}")
            continue
        if not isinstance(data, dict):
            errors.append(f"{p.name}: root JSON must be an object")
            continue
        for eid, val in data.items():
            if not isinstance(eid, str):
                errors.append(f"{p.name}: entry key must be string")
                continue
            if eid in id_origin:
                errors.append(f"{p.name}: duplicate id {eid} already defined in {id_origin[eid]}")
                continue
            id_origin[eid] = p.name
            merged[eid] = val
    return paths, merged, errors


def tally_distractors(entries_map: dict[str, Any]) -> tuple[Counter[str], dict[str, list[str]], int]:
    """Count case-insensitive isSynonym=false distractors across a dict of patch entries."""
    counts: Counter[str] = Counter()
    origins: dict[str, list[str]] = defaultdict(list)
    slots = 0
    for eid, item in entries_map.items():
        if not isinstance(item, dict):
            continue
        opts = item.get("options")
        if not isinstance(opts, list):
            continue
        for opt in opts:
            if not isinstance(opt, dict):
                continue
            if opt.get("isSynonym") is False:
                ow = opt.get("word")
                if isinstance(ow, str) and ow.strip():
                    ol = ow.strip().lower()
                    counts[ol] += 1
                    origins[ol].append(str(eid))
                    slots += 1
    return counts, origins, slots


def run_used_distractors(source: str, patch_dir: Path) -> int:
    paths, merged, load_errs = load_source_patch_files(source, patch_dir)
    if load_errs:
        for err in load_errs:
            print(f"[ERR] {err}")
        return 1

    counts, _origins, slots = tally_distractors(merged)
    banned = sorted(w for w, c in counts.items() if c >= MAX_LIBRARY_DISTRACTOR_REUSE)
    avoid = sorted(w for w, c in counts.items() if c == 2)
    single_count = sum(1 for c in counts.values() if c == 1)
    over3 = sorted((w, c) for w, c in counts.items() if c > MAX_LIBRARY_DISTRACTOR_REUSE)

    print(f"=== F4 Used Distractors: {source} ({patch_dir}) ===")
    print(f"  Batches scanned:     {len(paths)}")
    print(f"  Total entries:       {len(merged)}")
    print(f"  Distractor slots:    {slots}")
    print(f"  Unique distractors:  {len(counts)}")
    print(f"  Count > 3 (OVERCAP): {len(over3)}")
    if over3:
        print("    " + ", ".join(f"{w}({c})" for w, c in over3))
    print(f"  Count >= 3 (HARD BANNED, {len(banned)}):")
    print("    " + (", ".join(banned) if banned else "(none)"))
    print(f"  Count == 2 (AVOID IN PARALLEL, {len(avoid)}):")
    print("    " + (", ".join(avoid) if avoid else "(none)"))
    print(f"  Count == 1:          {single_count}")
    return 0


def run_glossary(words_csv: str) -> int:
    raw_words = [w.strip() for w in words_csv.split(",") if w.strip()]
    if not raw_words:
        print("[ERR] --glossary requires at least one word in --words")
        return 1
    sources, _ = load_corpora()
    corpus = F4CorpusIndex(sources)

    result: dict[str, Any] = {}
    for w in raw_words:
        wl = w.lower()
        hits = corpus.glossary_by_word.get(wl, [])
        # Prefer headword entries first, then deduplicate identical (meaningBn, partOfSpeech)
        head_hits = [h for h in hits if h["matchType"] == "headword"]
        opt_hits = [h for h in hits if h["matchType"] == "option"]
        ordered = head_hits + opt_hits
        seen_mb: set[tuple[str, str]] = set()
        deduped: list[dict[str, str]] = []
        for h in ordered:
            key = (h["partOfSpeech"], h["meaningBn"])
            if key in seen_mb:
                continue
            seen_mb.add(key)
            deduped.append(h)
        result[w] = deduped

    print(json.dumps(result, ensure_ascii=True, indent=2))
    return 0


def validate_f4_patch(
    patch_data: Any,
    patch_label: str,
    corpus: F4CorpusIndex,
    *,
    expected_source: str | None = None,
    expected_ids: set[str] | None = None,
    peer_entries: dict[str, dict[str, Any]] | None = None,
    is_full_library: bool = False,
) -> tuple[list[str], list[str], dict[str, Any]]:
    """Validate an F4 patch dict. Returns (errors, warnings, stats)."""
    errors: list[str] = []
    warnings: list[str] = []

    if not isinstance(patch_data, dict):
        return [f"{patch_label}: root JSON value must be an object keyed by VocabWord.id"], [], {}
    if not patch_data:
        return [f"{patch_label}: patch object is empty"], [], {}

    patch_ids = set(patch_data.keys())
    if expected_ids is not None:
        missing = sorted(expected_ids - patch_ids)
        extra = sorted(patch_ids - expected_ids)
        if missing:
            errors.append(
                f"{patch_label}: missing {len(missing)} expected IDs: {missing[:15]}"
                f"{'...' if len(missing) > 15 else ''}"
            )
        if extra:
            errors.append(
                f"{patch_label}: unexpected {len(extra)} extra IDs: {extra[:15]}"
                f"{'...' if len(extra) > 15 else ''}"
            )

    sources_seen: set[str] = set()
    non_contra_count = 0
    trap_flagged = 0
    trap_explicit_ant = 0
    trap_semantic_nearmiss = 0

    true_slots = 0
    dist_slots = 0
    true_same_init = 0
    dist_same_init = 0
    true_in_same_lib = 0
    dist_in_same_lib = 0
    true_in_all_corp = 0
    dist_in_all_corp = 0

    batch_dist_freq: Counter[str] = Counter()
    batch_dist_entries: dict[str, list[str]] = defaultdict(list)

    for eid, item in patch_data.items():
        if eid not in corpus.entries_by_id:
            errors.append(f"{eid}: unknown VocabWord.id (not in gre333/wordsmart1/wordsmart2)")
            continue
        entry = corpus.entries_by_id[eid]
        src = entry["source"]
        sources_seen.add(src)
        if expected_source and src != expected_source:
            errors.append(f"{eid}: belongs to {src}, expected {expected_source}")

        if not isinstance(item, dict):
            errors.append(f"{eid}: patch entry must be a JSON object")
            continue

        keys = set(item.keys())
        missing_k = ALLOWED_ENTRY_PATCH_KEYS - keys
        extra_k = keys - ALLOWED_ENTRY_PATCH_KEYS
        if missing_k:
            errors.append(f"{eid}: missing keys {sorted(missing_k)}")
        if extra_k:
            errors.append(f"{eid}: unexpected extra keys {sorted(extra_k)}")

        eword = entry["word"]
        wl = eword.lower().strip()
        epos = entry["partOfSpeech"].lower().strip()
        is_contra = bool(entry.get("isContronym"))
        if not is_contra:
            non_contra_count += 1

        if item.get("word") != eword:
            errors.append(f"{eid}: word mismatch: patch={item.get('word')!r} vs canonical={eword!r}")
        if item.get("partOfSpeech") != entry["partOfSpeech"]:
            errors.append(
                f"{eid}: partOfSpeech mismatch: patch={item.get('partOfSpeech')!r} vs canonical={entry['partOfSpeech']!r}"
            )

        has_trap = item.get("hasTrap")
        if not isinstance(has_trap, bool):
            errors.append(f"{eid}.hasTrap: must be boolean, got {type(has_trap).__name__}")
            has_trap_bool = None
        else:
            has_trap_bool = has_trap

        opts = item.get("options")
        if not isinstance(opts, list):
            errors.append(f"{eid}.options: must be a list of 6 option objects")
            continue
        if len(opts) != 6:
            errors.append(f"{eid}.options: expected exactly 6 options, got {len(opts)}")

        entry_syns_lower = {s.lower().strip() for s in entry.get("synonyms", [])}
        entry_ants_lower = {a.lower().strip() for a in entry.get("antonyms", [])}
        corp_direct_syns_wl = corpus.corp_direct_syns.get(wl, set())
        corp_multi_syns_wl = corpus.corp_multi_syns.get(wl, set())
        corp_direct_ants_wl = corpus.corp_direct_ants.get(wl, set())
        pos_corp_syns = corpus.same_pos_synonyms(wl, epos)
        pos_corp_ants = corpus.same_pos_antonyms(wl, epos)

        seen_opts: set[str] = set()
        entry_ant_dist_hits: list[str] = []
        pos_ant_dist_hits: list[str] = []
        contra_hits: list[str] = []
        order_ok = len(opts) == 6

        for oi, opt in enumerate(opts):
            olabel = f"{eid}.options[{oi}]"
            if not isinstance(opt, dict):
                errors.append(f"{olabel}: option must be a JSON object")
                order_ok = False
                continue

            okeys = set(opt.keys())
            if okeys != ALLOWED_OPTION_KEYS:
                miss_o = sorted(ALLOWED_OPTION_KEYS - okeys)
                extra_o = sorted(okeys - ALLOWED_OPTION_KEYS)
                detail = []
                if miss_o:
                    detail.append(f"missing={miss_o}")
                if extra_o:
                    detail.append(f"extra={extra_o}")
                errors.append(f"{olabel}: invalid option keys ({', '.join(detail)})")

            is_syn = opt.get("isSynonym")
            if not isinstance(is_syn, bool):
                errors.append(f"{olabel}.isSynonym: must be boolean, got {type(is_syn).__name__}")
                order_ok = False
                continue

            if oi < 3 and is_syn is not True:
                order_ok = False
            elif oi >= 3 and is_syn is not False:
                order_ok = False

            ow = check_option_hygiene(opt.get("word"), f"{olabel}.word", errors)
            check_bengali_meaning(opt.get("meaningBn"), f"{olabel}.meaningBn", errors)
            if ow is None:
                continue

            owl = ow.lower()
            if owl == wl:
                errors.append(f"{olabel}.word: equals headword {eword!r}")
            if owl in seen_opts:
                errors.append(f"{olabel}.word: duplicate option {ow!r} within entry")
            seen_opts.add(owl)

            # Derivative warning (both true and false options)
            if owl != wl and is_obvious_derivative(wl, owl):
                warnings.append(
                    f"{olabel} ({eword}, isSynonym={is_syn}): {ow!r} appears to be a derivative of headword"
                )

            # POS mismatch warning against single-POS corpus headwords
            if owl in corpus.headword_pos and epos not in corpus.headword_pos[owl] and owl not in DUAL_POS_ALLOWLIST:
                warnings.append(
                    f"{olabel} ({eword}, {epos}, isSynonym={is_syn}): {ow!r} is corpus headword with POS {sorted(corpus.headword_pos[owl])}"
                )

            if is_syn:
                true_slots += 1
                if ow[0].upper() == eword[0].upper():
                    true_same_init += 1
                if owl in corpus.source_headwords[src]:
                    true_in_same_lib += 1
                if owl in corpus.global_headwords:
                    true_in_all_corp += 1

                if owl in entry_ants_lower:
                    errors.append(
                        f"{olabel} ({eword}): isSynonym=true option {ow!r} is in entry.antonyms"
                    )
                elif (not is_contra) and owl in corp_direct_ants_wl:
                    errors.append(
                        f"{olabel} ({eword}): isSynonym=true option {ow!r} collides with global corp_direct_ants "
                        f"({corpus.desc_direct_ant(wl, owl)})"
                    )
            else:
                dist_slots += 1
                if ow[0].upper() == eword[0].upper():
                    dist_same_init += 1
                if owl in corpus.source_headwords[src]:
                    dist_in_same_lib += 1
                if owl in corpus.global_headwords:
                    dist_in_all_corp += 1

                batch_dist_freq[owl] += 1
                batch_dist_entries[owl].append(eid)

                # Cross-corpus synonym collisions (matching validate_vocab_books.py)
                if owl in entry_syns_lower:
                    errors.append(
                        f"{olabel} ({eword}): isSynonym=false distractor {ow!r} is in entry.synonyms"
                    )
                elif owl in corp_direct_syns_wl:
                    errors.append(
                        f"{olabel} ({eword}): isSynonym=false distractor {ow!r} collides with global corp_direct_syns "
                        f"({corpus.desc_direct_syn(wl, owl)})"
                    )
                elif owl in corp_multi_syns_wl:
                    errors.append(
                        f"{olabel} ({eword}): isSynonym=false distractor {ow!r} collides with global corp_multi_syns "
                        f"({corpus.desc_multi_syn(wl, owl)})"
                    )

                if is_contra:
                    if owl in entry_ants_lower:
                        contra_hits.append(f"{ow} (entry.antonyms)")
                    elif owl in pos_corp_syns:
                        contra_hits.append(f"{ow} (same-POS syn: {corpus.desc_pos_syn(wl, epos, owl)})")
                    elif owl in pos_corp_ants:
                        contra_hits.append(f"{ow} (same-POS ant: {corpus.desc_pos_ant(wl, epos, owl)})")
                else:
                    if owl in entry_ants_lower:
                        entry_ant_dist_hits.append(ow)
                    elif owl in pos_corp_ants:
                        pos_ant_dist_hits.append(f"{ow} ({corpus.desc_pos_ant(wl, epos, owl)})")

        if len(opts) == 6 and not order_ok:
            errors.append(
                f"{eid}.options: must have exactly 3 isSynonym=true at indices 0..2 and 3 isSynonym=false at indices 3..5"
            )

        # Contronym & hasTrap checks
        if is_contra:
            if has_trap_bool is True:
                errors.append(f"{eid} ({eword}) [CONTRONYM]: hasTrap must be false on contronym")
            if contra_hits:
                errors.append(
                    f"{eid} ({eword}) [CONTRONYM]: distractor syn/ant forbidden on contronym: {'; '.join(contra_hits)}"
                )
        elif has_trap_bool is not None:
            if len(entry_ant_dist_hits) > 1:
                errors.append(
                    f"{eid} ({eword}): multiple opposite traps in entry.antonyms: {entry_ant_dist_hits}"
                )
            all_ant_hits = entry_ant_dist_hits + pos_ant_dist_hits
            if (not has_trap_bool) and all_ant_hits:
                errors.append(
                    f"{eid} ({eword}): unflagged opposite trap (hasTrap=false but antonym distractor(s) found): "
                    f"{'; '.join(all_ant_hits)}"
                )
            if has_trap_bool:
                trap_flagged += 1
                if all_ant_hits:
                    trap_explicit_ant += 1
                else:
                    trap_semantic_nearmiss += 1

    if len(sources_seen) > 1 and expected_source is None and expected_ids is None:
        errors.append(f"{patch_label}: patch mixes multiple sources: {sorted(sources_seen)}")

    # Reuse cap checks
    if not is_full_library:
        # In-batch distractor repeat check (> 1 is hard error)
        for w, c in sorted(batch_dist_freq.items()):
            if c > 1:
                errors.append(
                    f"{patch_label}: in-batch distractor repeat '{w}' appears {c} times ({', '.join(batch_dist_entries[w])})"
                )

    # Library-wide reuse tally (current patch + peers for same source)
    target_src = expected_source or (next(iter(sources_seen)) if len(sources_seen) == 1 else None)
    lib_freq: Counter[str] = Counter(batch_dist_freq)
    lib_origins: dict[str, list[str]] = defaultdict(list)
    for w, eids in batch_dist_entries.items():
        lib_origins[w].extend(eids)

    if peer_entries and target_src:
        for pid, pval in peer_entries.items():
            if pid in patch_ids:
                continue
            pe = corpus.entries_by_id.get(pid)
            if pe and pe["source"] != target_src:
                continue
            if not isinstance(pval, dict) or not isinstance(pval.get("options"), list):
                continue
            for opt in pval["options"]:
                if isinstance(opt, dict) and opt.get("isSynonym") is False:
                    ow = opt.get("word")
                    if isinstance(ow, str) and ow.strip():
                        ol = ow.strip().lower()
                        lib_freq[ol] += 1
                        lib_origins[ol].append(pid)

    over_cap = [(w, c) for w, c in sorted(lib_freq.items()) if c > MAX_LIBRARY_DISTRACTOR_REUSE]
    for w, c in over_cap:
        ids_sample = ", ".join(lib_origins[w][:6])
        if len(lib_origins[w]) > 6:
            ids_sample += f" (+{len(lib_origins[w]) - 6} more)"
        errors.append(
            f"{patch_label}: library-wide distractor reuse cap exceeded: '{w}' count={c} > {MAX_LIBRARY_DISTRACTOR_REUSE} ({ids_sample})"
        )

    # Warnings & metrics
    trap_pct = (trap_flagged * 100.0 / non_contra_count) if non_contra_count else 0.0
    true_si_pct = (true_same_init * 100.0 / true_slots) if true_slots else 0.0
    dist_si_pct = (dist_same_init * 100.0 / dist_slots) if dist_slots else 0.0
    true_sl_pct = (true_in_same_lib * 100.0 / true_slots) if true_slots else 0.0
    dist_sl_pct = (dist_in_same_lib * 100.0 / dist_slots) if dist_slots else 0.0
    true_ac_pct = (true_in_all_corp * 100.0 / true_slots) if true_slots else 0.0
    dist_ac_pct = (dist_in_all_corp * 100.0 / dist_slots) if dist_slots else 0.0

    if non_contra_count >= 10 and not (10.0 <= trap_pct <= 20.0):
        warnings.append(
            f"Trap rate {trap_pct:.1f}% ({trap_flagged}/{non_contra_count}) outside target 10%-20%"
        )
    if dist_slots >= 30 and not (10.0 <= dist_si_pct <= 20.0):
        warnings.append(
            f"Same-initial distractor rate {dist_si_pct:.1f}% ({dist_same_init}/{dist_slots}) outside target 10%-20% (true={true_si_pct:.1f}%)"
        )
    if dist_slots >= 30:
        if dist_sl_pct > 30.0:
            warnings.append(
                f"Distractor same-lib headword % {dist_sl_pct:.1f}% > 30% (true={true_sl_pct:.1f}%)"
            )
        if abs(dist_sl_pct - true_sl_pct) > 20.0:
            warnings.append(
                f"Same-lib corpus-membership skew {abs(dist_sl_pct - true_sl_pct):.1f}pp > 20pp (true={true_sl_pct:.1f}% vs dist={dist_sl_pct:.1f}%)"
            )
        if abs(dist_ac_pct - true_ac_pct) > 20.0:
            warnings.append(
                f"3-corpus membership skew {abs(dist_ac_pct - true_ac_pct):.1f}pp > 20pp (true={true_ac_pct:.1f}% vs dist={dist_ac_pct:.1f}%)"
            )

    count_at_2 = sum(1 for c in lib_freq.values() if c == 2)
    count_at_3 = sum(1 for c in lib_freq.values() if c == 3)
    count_gt_3 = sum(1 for c in lib_freq.values() if c > 3)
    max_reuse = max(lib_freq.values()) if lib_freq else 0

    stats = {
        "entries": len(patch_data),
        "nonContronymEntries": non_contra_count,
        "trapTotal": trap_flagged,
        "trapPct": round(trap_pct, 2),
        "trapExplicitAnt": trap_explicit_ant,
        "trapSemanticNearMiss": trap_semantic_nearmiss,
        "trueSameInit": f"{true_same_init}/{true_slots} ({true_si_pct:.1f}%)",
        "distSameInit": f"{dist_same_init}/{dist_slots} ({dist_si_pct:.1f}%)",
        "sameLibTruePct": round(true_sl_pct, 1),
        "sameLibDistPct": round(dist_sl_pct, 1),
        "allCorpTruePct": round(true_ac_pct, 1),
        "allCorpDistPct": round(dist_ac_pct, 1),
        "libUniqueDistractors": len(lib_freq),
        "libCountAt2": count_at_2,
        "libCountAt3": count_at_3,
        "libCountGt3": count_gt_3,
        "libMaxReuse": max_reuse,
        "libTopDistractors": lib_freq.most_common(10),
    }
    return errors, warnings, stats


def print_validation_summary(label: str, errors: list[str], warnings: list[str], stats: dict[str, Any]) -> None:
    print(f"=== F4 Validation: {label} ===")
    if stats:
        print(f"  Entries: {stats['entries']} (non-contronym: {stats['nonContronymEntries']})")
        print(
            f"  Traps: {stats['trapTotal']}/{stats['nonContronymEntries']} ({stats['trapPct']:.1f}%) "
            f"[explicit_ant={stats['trapExplicitAnt']}, semantic_nearmiss={stats['trapSemanticNearMiss']}]"
        )
        print(f"  Same-initial: true={stats['trueSameInit']} | dist={stats['distSameInit']}")
        print(
            f"  Corpus membership: same-lib [true={stats['sameLibTruePct']:.1f}% vs dist={stats['sameLibDistPct']:.1f}%] "
            f"| 3-corpus [true={stats['allCorpTruePct']:.1f}% vs dist={stats['allCorpDistPct']:.1f}%]"
        )
        print(
            f"  Library reuse: unique={stats['libUniqueDistractors']} | count==2: {stats['libCountAt2']} "
            f"| count==3: {stats['libCountAt3']} | count>3: {stats['libCountGt3']} | max={stats['libMaxReuse']}"
        )
        if stats["libTopDistractors"]:
            print("  Top distractors: " + ", ".join(f"{w}({c})" for w, c in stats["libTopDistractors"]))
    print(f"  Errors: {len(errors)} | Warnings: {len(warnings)}")
    if errors:
        print("  --- ERRORS ---")
        for err in errors:
            print(f"  [ERR] {ascii_safe(err)}")
    if warnings:
        print("  --- WARNINGS ---")
        for wrn in warnings:
            print(f"  [WRN] {ascii_safe(wrn)}")


def apply_sources(target_sources: list[str], patch_dir: Path) -> int:
    if not patch_dir.exists() or not patch_dir.is_dir():
        print(f"[ERR] Patch directory does not exist: {patch_dir}")
        return 1

    sources, formats = load_corpora()
    corpus = F4CorpusIndex(sources)

    validated_patches: dict[str, dict[str, dict[str, Any]]] = {}
    any_error = False

    for src in target_sources:
        paths, merged, load_errs = load_source_patch_files(src, patch_dir)
        if load_errs:
            for err in load_errs:
                print(f"[ERR] {ascii_safe(err)}")
            any_error = True
            continue
        if not paths:
            print(f"[ERR] No {src}_sets_*.json files found in {patch_dir}")
            any_error = True
            continue

        expected_ids = {e["id"] for e in sources[src]}
        errors, warnings, stats = validate_f4_patch(
            merged,
            f"{src} ({len(paths)} patch files from {patch_dir.name})",
            corpus,
            expected_source=src,
            expected_ids=expected_ids,
            peer_entries=None,
            is_full_library=True,
        )
        print_validation_summary(f"{src} [pre-apply]", errors, warnings, stats)
        if errors:
            any_error = True
        else:
            validated_patches[src] = merged

    if any_error:
        print("[ABORT] Validation failed; no dataset files were modified.")
        return 1

    for src in target_sources:
        entries = sources[src]
        merged = validated_patches[src]
        updated_entries: list[dict[str, Any]] = []

        for e in entries:
            eid = e["id"]
            pitem = merged[eid]
            clean_options = [
                {
                    "word": opt["word"],
                    "isSynonym": opt["isSynonym"],
                    "meaningBn": opt["meaningBn"],
                }
                for opt in pitem["options"]
            ]
            # Preserve exact existing field order, replacing ONLY entry["multiSynonyms"]
            new_e: dict[str, Any] = {}
            replaced = False
            for k, v in e.items():
                if k == "multiSynonyms":
                    new_e[k] = {"options": clean_options}
                    replaced = True
                else:
                    new_e[k] = v
            if not replaced:
                new_e["multiSynonyms"] = {"options": clean_options}
            updated_entries.append(new_e)

        newline, has_trailing_nl = formats[src]
        serialized = json.dumps(updated_entries, ensure_ascii=False, indent=2)
        if newline == "\r\n":
            serialized = serialized.replace("\n", "\r\n")
        if has_trailing_nl:
            serialized += newline

        out_path = DATA_DIR / f"{src}.json"
        out_path.write_bytes(serialized.encode("utf-8"))
        eol_label = "CRLF" if newline == "\r\n" else "LF"
        print(
            f"[APPLIED] {out_path.relative_to(REPO_ROOT)} ({len(updated_entries)} entries, "
            f"eol={eol_label}, trailing_nl={has_trailing_nl})"
        )

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate and apply F4 Multi-Synonym hand-curated patches.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--used-distractors", action="store_true", help="Tally distractor reuse across <source>_sets_*.json patches.")
    group.add_argument("--glossary", action="store_true", help="Look up corpus meaningBn values for comma-separated words.")
    group.add_argument("--validate-patch", type=Path, help="Validate a single patch JSON file.")
    group.add_argument("--apply", action="store_true", help="Apply approved patches from --patch-dir onto src/data JSON files.")
    parser.add_argument("--source", choices=[*CORE_SOURCES, "all"], default=None, help="Target source (or 'all' for --apply).")
    parser.add_argument("--patch-dir", type=Path, default=None, help="Directory containing <source>_sets_*.json patch files.")
    parser.add_argument("--words", type=str, default=None, help="Comma-separated words for --glossary.")
    args = parser.parse_args()

    if args.used_distractors:
        if args.source not in CORE_SOURCES:
            print("[ERR] --used-distractors requires --source <gre333|wordsmart1|wordsmart2>")
            return 1
        if args.patch_dir is None:
            print("[ERR] --used-distractors requires --patch-dir <dir>")
            return 1
        return run_used_distractors(args.source, args.patch_dir)

    if args.glossary:
        if not args.words:
            print("[ERR] --glossary requires --words <w1,w2,...>")
            return 1
        return run_glossary(args.words)

    if args.validate_patch is not None:
        patch_path: Path = args.validate_patch
        if not patch_path.exists():
            print(f"[ERR] Patch file not found: {patch_path}")
            return 1
        try:
            patch_data = json.loads(patch_path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[ERR] Invalid JSON in {patch_path}: {exc}")
            return 1

        sources, _ = load_corpora()
        corpus = F4CorpusIndex(sources)
        expected_source, expected_ids = infer_expected_range(patch_path, corpus)
        peer_entries: dict[str, dict[str, Any]] | None = None
        if args.patch_dir is not None:
            inferred_src = expected_source
            if inferred_src is None and isinstance(patch_data, dict):
                srcs = {
                    corpus.entries_by_id[k]["source"]
                    for k in patch_data.keys()
                    if isinstance(k, str) and k in corpus.entries_by_id
                }
                if len(srcs) == 1:
                    inferred_src = next(iter(srcs))
            if inferred_src is not None:
                _paths, peer_entries, load_errs = load_source_patch_files(
                    inferred_src, args.patch_dir, skip_path=patch_path
                )
                if load_errs:
                    for err in load_errs:
                        print(f"[ERR] {ascii_safe(err)}")
                    return 1
        errors, warnings, stats = validate_f4_patch(
            patch_data,
            patch_path.name,
            corpus,
            expected_source=expected_source,
            expected_ids=expected_ids,
            peer_entries=peer_entries,
            is_full_library=False,
        )
        print_validation_summary(patch_path.name, errors, warnings, stats)
        return 1 if errors else 0

    # --apply
    if args.patch_dir is None:
        print("[ERR] --apply requires --patch-dir <dir>")
        return 1
    if args.source is None:
        print("[ERR] --apply requires --source <gre333|wordsmart1|wordsmart2|all>")
        return 1
    targets = list(CORE_SOURCES) if args.source == "all" else [args.source]
    return apply_sources(targets, args.patch_dir)


if __name__ == "__main__":
    sys.exit(main())
