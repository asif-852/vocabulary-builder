#!/usr/bin/env python3
"""Build One Word Substitution app dataset and metadata (Genres 1-16)."""

from __future__ import annotations

import glob
import hashlib
import itertools
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENHANCED_JSON = ROOT / "scripts" / "one_word_enhanced.json"
CANONICAL_IDS_JSON = ROOT / "scripts" / "one_word_canonical_ids.json"
EXAM_MCQS_JSON = ROOT / "scripts" / "one_word_exam_mcqs.json"
CURATION_GLOB = str(ROOT / "scripts" / "one_word_curation" / "genre_*.json")
OUT_JSON = ROOT / "src" / "data" / "oneword.json"
OUT_META = ROOT / "src" / "data" / "oneWordMeta.ts"

CARD_SIZE = 5
PERMS_3 = list(itertools.permutations([0, 1, 2]))

TIER_META = {
    1: ("Most Important", "High-frequency core terms"),
    2: ("Core & Standard", "Frequently tested terms"),
    3: ("Extended Mastery", "Advanced & specialized terms"),
}

GENRE_SUBTITLES = {
    "persons_roles": "Trades, civic roles & skilled practitioners",
    "persons_character": "Traits, habits, attitudes & temperaments",
    "medical_health": "Specialists, disorders & treatments",
    "religion_belief": "Faith, disbelief, rituals & sacred spaces",
    "study_science": "Disciplines, -logy/-graphy & cultivation",
    "government_politics": "Rule systems, legal terms & diplomacy",
    "killing_death": "-cide compounds, forensics & mortality",
    "literary_speech": "Genres, rhetoric, writing & records",
    "places_venues": "Dwellings, enclosures, storage & shelters",
    "marriage_family": "Customs, kinship, inheritance & gender",
    "capability_adjectives": "-able/-ible & in-/un-/ir- ability terms",
    "animals_nature": "Feeding habits, flora, fauna & habitats",
    "phobias_manias": "-phobia fears, -mania urges & mental states",
    "time_numbers_omni": "Periods, age decades & numerical roots",
    "modern_economy_tech": "Finance, markets, digital & climate terms",
    "miscellaneous": "High-yield general & modern exam terms",
}


def card_aligned_chunks(items: list[dict]) -> list[list[dict]]:
    """Chunk entries into sets of 25-30 (5-6 cards) without splitting 5-entry clusters."""
    n = len(items)
    if n == 0:
        return []
    total_cards = math.ceil(n / CARD_SIZE)
    if total_cards <= 6:
        return [items]
    num_sets = math.ceil(total_cards / 5)
    base_cards, rem = divmod(total_cards, num_sets)
    chunks: list[list[dict]] = []
    start = 0
    for i in range(num_sets):
        cards_in_set = base_cards + (1 if i < rem else 0)
        end = n if i == num_sets - 1 else start + cards_in_set * CARD_SIZE
        chunks.append(items[start:end])
        start = end
    return chunks


def rebalance_mcq_options(sc: dict, seed_key: str) -> dict:
    """Deterministically distribute correctIndex across 0..3 via SHA-256."""
    opts = [str(o).strip() for o in sc["options"]]
    correct_idx = int(sc["correctIndex"])
    if len(opts) != 4 or not (0 <= correct_idx <= 3):
        raise ValueError(f"Invalid MCQ options for {seed_key}: {sc}")
    correct_opt = opts[correct_idx]
    distractors = [o for idx, o in enumerate(opts) if idx != correct_idx]

    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    perm = PERMS_3[digest[1] % len(PERMS_3)]
    reordered_distractors = [distractors[i] for i in perm]

    new_opts: list[str] = []
    d_ptr = 0
    for slot in range(4):
        if slot == target_idx:
            new_opts.append(correct_opt)
        else:
            new_opts.append(reordered_distractors[d_ptr])
            d_ptr += 1

    return {
        "sentenceWithBlank": str(sc["sentenceWithBlank"]).strip(),
        "options": new_opts,
        "correctIndex": target_idx,
    }


def main() -> None:
    with open(ENHANCED_JSON, encoding="utf-8") as f:
        enh = json.load(f)

    exam_mcqs: dict[str, dict] = {}
    if EXAM_MCQS_JSON.exists():
        with open(EXAM_MCQS_JSON, encoding="utf-8") as f:
            exam_mcqs = json.load(f)

    groups = [g for g in enh["groups"] if g["order"] <= 16]
    groups.sort(key=lambda g: g["order"])
    if len(groups) != 16:
        raise ValueError(f"Expected 16 standard genres, found {len(groups)}")

    curation_by_genre: dict[str, dict] = {}
    for p in sorted(glob.glob(CURATION_GLOB)):
        with open(p, encoding="utf-8") as f:
            obj = json.load(f)
        gid = obj["genreId"]
        if gid in curation_by_genre:
            raise ValueError(f"Duplicate curation genreId: {gid}")
        curation_by_genre[gid] = obj

    if set(curation_by_genre.keys()) != {g["id"] for g in groups}:
        missing_g = {g["id"] for g in groups} - set(curation_by_genre.keys())
        extra_g = set(curation_by_genre.keys()) - {g["id"] for g in groups}
        raise ValueError(f"Genre mismatch: missing={missing_g}, extra={extra_g}")

    canonical_id: dict[str, str] = {}
    if CANONICAL_IDS_JSON.exists():
        with open(CANONICAL_IDS_JSON, encoding="utf-8") as f:
            canonical_id = json.load(f)
    next_id_num = max((int(v.split("-")[1]) for v in canonical_id.values()), default=0) + 1

    entry_lookup: dict[str, dict] = {}
    for g in groups:
        for raw in g["entries"]:
            hw = raw["headword"].strip()
            if hw in entry_lookup:
                raise ValueError(f"Duplicate canonical headword: {hw}")
            entry_lookup[hw] = raw
            if hw not in canonical_id:
                canonical_id[hw] = f"oneword-{next_id_num:04d}"
                next_id_num += 1

    ordered_canon = dict(sorted(canonical_id.items(), key=lambda kv: int(kv[1].split("-")[1])))
    with open(CANONICAL_IDS_JSON, "w", encoding="utf-8") as f:
        json.dump(ordered_canon, f, ensure_ascii=False, indent=2)
        f.write("\n")

    final_entries: list[dict] = []
    genres_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for g in groups:
        gid = g["id"]
        cur = curation_by_genre[gid]
        expected_genre_hws = {e["headword"].strip() for e in g["entries"]}
        seen_genre_hws: set[str] = set()

        genre_tiers_meta: list[dict] = []
        genre_set_count = 0

        for tier_num in (1, 2, 3):
            tier_raw_list = cur["tiers"].get(str(tier_num), [])
            if not tier_raw_list:
                continue

            for item in tier_raw_list:
                hw = item["headword"].strip()
                if hw in seen_genre_hws:
                    raise ValueError(f"Duplicate headword {hw} inside genre {gid}")
                if hw not in expected_genre_hws:
                    raise ValueError(f"Headword {hw} does not belong to genre {gid}")
                seen_genre_hws.add(hw)

            chunks = card_aligned_chunks(tier_raw_list)
            tier_sets_meta: list[dict] = []

            for t_set_idx, chunk in enumerate(chunks, start=1):
                start_idx = global_index
                set_word_ids: list[str] = []

                for item in chunk:
                    hw = item["headword"].strip()
                    raw = entry_lookup[hw]
                    eid = canonical_id[hw]

                    raw_mcq = exam_mcqs.get(hw) or item.get("mcq")
                    if not raw_mcq:
                        raise ValueError(f"Missing MCQ for {hw}")
                    sc_item = rebalance_mcq_options(raw_mcq, f"oneword|{eid}|{hw}")

                    entry = {
                        "id": eid,
                        "source": "oneword",
                        "genreId": gid,
                        "tier": tier_num,
                        "tierSetNumber": t_set_idx,
                        "setNumber": global_set,
                        "indexInSource": global_index,
                        "word": hw,
                        "meaningBn": raw["meaningBn"].strip(),
                        "meaningEn": raw["definition"].strip(),
                        "synonyms": [],
                        "examples": [],
                        "sentenceCompletion": sc_item,
                    }
                    final_entries.append(entry)
                    set_word_ids.append(eid)
                    global_index += 1

                end_idx = global_index - 1
                set_meta = {
                    "setNumber": global_set,
                    "genreId": gid,
                    "tier": tier_num,
                    "tierSetNumber": t_set_idx,
                    "wordCount": len(chunk),
                    "cardCount": math.ceil(len(chunk) / CARD_SIZE),
                    "startWordIndex": start_idx,
                    "endWordIndex": end_idx,
                    "wordIds": set_word_ids,
                }
                tier_sets_meta.append(set_meta)
                all_sets_meta.append(set_meta)
                global_set += 1
                genre_set_count += 1

            label, description = TIER_META[tier_num]
            genre_tiers_meta.append(
                {
                    "tier": tier_num,
                    "label": label,
                    "description": description,
                    "totalWords": len(tier_raw_list),
                    "sets": tier_sets_meta,
                }
            )

        if seen_genre_hws != expected_genre_hws:
            missing_hw = expected_genre_hws - seen_genre_hws
            raise ValueError(f"Missing headwords in {gid}: {sorted(missing_hw)}")

        genres_meta.append(
            {
                "genreId": gid,
                "order": g["order"],
                "title": g["shortTitle"],
                "shortTitle": g["shortTitle"],
                "subtitle": GENRE_SUBTITLES.get(gid, g["subtitle"]),
                "totalWords": len(g["entries"]),
                "totalTiers": len(genre_tiers_meta),
                "totalSets": genre_set_count,
                "tiers": genre_tiers_meta,
            }
        )

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)
        f.write("\n")

    ts_content = f"""// Auto-generated by scripts/build_one_word_catalog.py. Do not edit by hand.
import type {{ IdiomTier }} from './vocabSchema';

export interface OneWordSetMeta {{
  setNumber: number;
  genreId: string;
  tier: IdiomTier;
  tierSetNumber: number;
  wordCount: number;
  cardCount: number;
  startWordIndex: number;
  endWordIndex: number;
  wordIds: string[];
}}

export interface OneWordTierMeta {{
  tier: IdiomTier;
  label: string;
  description: string;
  totalWords: number;
  sets: OneWordSetMeta[];
}}

export interface OneWordGenreMeta {{
  genreId: string;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  totalWords: number;
  totalTiers: number;
  totalSets: number;
  tiers: OneWordTierMeta[];
}}

export const ONEWORD_TOTAL_WORDS = {len(final_entries)};

export const ONEWORD_GENRES_META: OneWordGenreMeta[] = {json.dumps(genres_meta, ensure_ascii=False, indent=2)};

export const ONEWORD_SETS_META: OneWordSetMeta[] = {json.dumps(all_sets_meta, ensure_ascii=False, indent=2)};
"""
    with open(OUT_META, "w", encoding="utf-8") as f:
        f.write(ts_content)

    print(
        f"Built {len(final_entries)} One Word Substitution entries across {len(all_sets_meta)} sets and {len(genres_meta)} genres."
    )


if __name__ == "__main__":
    main()
