import glob
import hashlib
import json
import os
import re
import sys
from collections import Counter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_somoccharito_catalog import BUCKETS, PREVIOUS_EXAM_MCQS
from somoccharito_mcqs import AUTHORED_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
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

    # Source hygiene and em dash checks across data, meta, and scripts
    raw_json_text = json.dumps(data, ensure_ascii=False)
    check_texts: list[tuple[str, str]] = [
        ("somoccharito.json", raw_json_text),
        ("somoccharitoMeta.ts", meta_raw),
    ]
    for script_path in [os.path.join(SCRIPT_DIR, "build_somoccharito_catalog.py")] + sorted(
        glob.glob(os.path.join(SCRIPT_DIR, "somoccharito_mcqs", "*.py"))
    ):
        with open(script_path, encoding="utf-8") as sf:
            check_texts.append((os.path.relpath(script_path, ROOT), sf.read()))

    for label, text in check_texts:
        if "\u2014" in text:
            errors.append(f"{label}: contains forbidden em dash U+2014")
        lower_t = text.lower()
        if re.search(r"\.p" + "df", lower_t):
            errors.append(f"{label}: contains forbidden document extension")
        for tok in re.findall(r"[a-z]{4,}", lower_t):
            if hashlib.sha256(tok.encode("utf-8")).hexdigest() in FORBIDDEN_TOKEN_HASHES:
                errors.append(f"{label}: contains forbidden confidential token")
        if label.endswith(".py"):
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # Curated MCQ coverage & disjointness checks
    prev_keys = set(PREVIOUS_EXAM_MCQS)
    auth_keys = set(AUTHORED_MCQS)
    if prev_keys & auth_keys:
        errors.append(f"PREVIOUS_EXAM_MCQS & AUTHORED_MCQS overlap: {prev_keys & auth_keys!r}")
    catalog_keys = {(wa, wb) for b in BUCKETS for (wa, _, wb, _) in b["pairs"]}
    missing_curated = catalog_keys - (prev_keys | auth_keys)
    extra_curated = (prev_keys | auth_keys) - catalog_keys
    if missing_curated:
        errors.append(f"Catalog pairs missing from curated MCQs: {missing_curated!r}")
    if extra_curated:
        errors.append(f"Curated MCQ keys not in BUCKETS: {extra_curated!r}")

    syn_groups = [
        {"জল", "পানি", "নীর", "সলিল", "বারি", "জলাশয়", "জলা", "দিঘি", "নদী"},
        {"ভাগ", "খণ্ড", "অংশ", "টুকরা", "টুকরো", "ভগ্নাংশ"},
        {"কাঁধ", "স্কন্ধ"},
        {"কাপড়", "বস্ত্র", "পোশাক", "বসন", "ছিন্নবস্ত্র", "পরিধেয়"},
        {"শব্দ", "ধ্বনি", "আওয়াজ", "নাদ", "স্বর", "রব", "সুর"},
        {"দরিদ্র", "গরিব", "নিঃস্ব", "কাঙাল", "অভাবী", "দুঃখী", "দীন"},
        {"পবিত্র", "শুদ্ধ", "নির্মল", "শুচি", "খাঁটি", "স্বচ্ছ", "পরিষ্কার"},
        {"চাঁদ", "চন্দ্র", "শশী", "ইন্দু"},
        {"সূর্য", "রবি", "ভানু", "দিবাকর", "আলো", "কিরণ", "রশ্মি", "জ্যোতি", "দীপ্তি", "আভা", "প্রভা", "উজ্জ্বল"},
        {"ঘর", "গৃহ", "বাড়ি", "বাসা", "আবাস", "আলয়", "নিবাস", "ভবন", "প্রাসাদ", "দালান", "কুটির", "নিকেতন"},
        {"স্ত্রী", "পত্নী", "বউ", "বধূ", "নারী", "স্ত্রীলোক", "রমণী", "মহিলা", "কন্যা", "মেয়ে"},
        {"স্বামী", "পতি", "প্রভু", "ভর্তা"},
        {"বন্ধু", "মিত্র", "সখা", "প্রিয়জন", "স্বজন", "আপনজন", "বঁধু"},
        {"শত্রু", "অরি", "রিপু", "বৈরী"},
        {"বড়", "বৃহৎ", "বিশাল", "মহৎ", "শ্রেষ্ঠ", "প্রধান", "উন্নত", "উচ্চ", "অধিক", "বেশি", "প্রচুর"},
        {"ছোট", "ক্ষুদ্র", "অল্প", "সামান্য", "তুচ্ছ", "কম", "সূক্ষ্ম", "সংক্ষিপ্ত", "স্বল্প"},
        {"ভালো", "উত্তম", "সৎ", "সুন্দর", "মঙ্গল", "কল্যাণ", "শুভ", "শোভন", "মনোরম", "চমৎকার"},
        {"খারাপ", "মন্দ", "কুৎসিত", "অসৎ", "নিকৃষ্ট", "অধম", "নীচ", "দুষ্ট", "কর্কশ", "কঠোর", "অন্যায়"},
        {"ভয়", "ভীতি", "শঙ্কা", "আতঙ্ক", "ত্রাস", "উদ্বেগ"},
        {"ইচ্ছা", "আকাঙ্ক্ষা", "বাসনা", "কামনা", "সাধ", "অভিপ্রায়", "আগ্রহ", "লোভ", "লালসা"},
        {"কষ্ট", "দুঃখ", "ব্যথা", "বেদনা", "যন্ত্রণা", "পীড়া", "ক্লেশ", "শোক", "তাপ"},
        {"আনন্দ", "সুখ", "হর্ষ", "খুশি", "আমোদ", "তৃপ্তি", "সন্তোষ"},
        {"পথ", "রাস্তা", "মার্গ", "সড়ক"},
        {"সময়", "কাল", "ক্ষণ", "বেলা", "দিন", "দিবস", "বৎসর", "বছর", "যুগ"},
        {"শেষ", "অন্ত", "সমাপ্তি", "প্রান্ত", "সীমা", "কিনারা", "তীর", "কূল", "পাড়"},
        {"শুরু", "আরম্ভ", "আদি", "মূল", "গোড়া", "উৎপত্তি", "সূচনা"},
        {"শক্তি", "বল", "ক্ষমতা", "সামর্থ্য", "বীর্য", "তেজ", "জোর", "দক্ষতা", "যোগ্যতা"},
        {"সকল", "সমস্ত", "সব", "সম্পূর্ণ", "সমগ্র", "পুরো", "অখণ্ড", "সার্বিক"},
        {"খাদ্য", "আহার", "ভোজন", "অন্ন", "ভাত", "খাবার", "অশন"},
        {"মৃত্যু", "মরণ", "বিনাশ", "ধ্বংস", "নাশ", "ক্ষয়", "বিলুপ্তি"},
        {"আকাশ", "গগন", "ব্যোম", "নভ", "অম্বর"},
        {"মাটি", "মৃত্তিকা", "ধূলি", "ধূলা", "পৃথিবী", "ভূমি", "জমি", "ধরণি"},
        {"গাছ", "বৃক্ষ", "তরু", "উদ্ভিদ", "লতা"},
        {"ফুল", "পুষ্প", "কুসুম", "মঞ্জরি"},
        {"পাখি", "বিহগ", "পক্ষী"},
        {"পাহাড়", "পর্বত", "গিরি", "শৈল"},
        {"হাতি", "হস্তী", "গজ", "দ্বিপ", "করী"},
        {"সাপ", "সর্প", "অহি", "নাগ", "ফণী"},
        {"ঘোড়া", "অশ্ব", "তুরগ"},
        {"কাজ", "কর্ম", "ক্রিয়া", "কার্য", "চাকরি", "পেশা"},
        {"কথা", "বাক্য", "উক্তি", "বাণী", "বচন", "কথিত"},
        {"দেখা", "দর্শন", "দৃষ্টি", "তাকানো", "চোখ", "নয়ন", "আঁখি", "চক্ষু"},
        {"শোনা", "শ্রবণ", "কান", "কর্ণ"},
        {"আগুন", "অগ্নি", "অনল", "দহন", "জ্বালা", "অগ্নিশিখা"},
        {"বাতাস", "বায়ু", "পবন", "সমীর", "হাওয়া"},
        {"অলংকার", "গহনা", "ভূষণ", "আভরণ"},
        {"সোনা", "স্বর্ণ", "কাঞ্চন", "কনক", "হেম"},
        {"টাকা", "অর্থ", "ধন", "সম্পদ", "বিত্ত", "মূল্য", "দাম"},
        {"জ্ঞানী", "পণ্ডিত", "বিদ্বান", "বুদ্ধিমান", "বিজ্ঞ", "শিক্ষিত"},
        {"মূর্খ", "অজ্ঞ", "নির্বোধ", "বোকা", "অশিক্ষিত", "জ্ঞানহীন"},
        {"সত্য", "ঠিক", "যথার্থ", "সঠিক", "ন্যায়", "যথাযথ"},
        {"মিথ্যা", "ভুল", "অসত্য", "অলীক", "কাল্পনিক", "ভ্রম"},
        {"নতুন", "নব", "নবীন", "আধুনিক", "সাম্প্রতিক"},
        {"পুরানো", "পুরাতন", "প্রাচীন", "পূর্ব", "অতীত", "চিরন্তন"},
        {"কাছে", "নিকট", "সন্নিকট", "পাশে", "সমীপ", "নৈকট্য"},
        {"দূরে", "দূর", "ব্যবধান", "পৃথক", "আলাদা", "ভিন্ন"},
        {"এক", "অভিন্ন", "সমান", "তুল্য", "সদৃশ", "মিল", "ঐক্য"},
        {"দ্রুত", "বেগ", "গতি", "শীঘ্র", "ত্বরিত", "সত্বর", "তাড়াতাড়ি"},
        {"ধীর", "স্থির", "শান্ত", "নীরব", "নিস্তব্ধ", "নিশ্চল"},
        {"চিহ্ন", "দাগ", "লক্ষণ", "প্রতীক", "সংকেত", "ছাপ"},
        {"দান", "অর্পণ", "প্রদান", "ত্যাগ", "উৎসর্গ", "বিতরণ"},
        {"আঘাত", "প্রহার", "ক্ষত", "চোট", "মার", "চপেটাঘাত", "পদাঘাত"},
        {"রোগ", "ব্যাধি", "অসুখ", "জ্বর", "মহামারী"},
        {"ভাঙন", "ভঙ্গ"},
    ]

    def syn_group_ids(text: str) -> set[int]:
        toks = set(re.sub(r"[,\.\(\)ও/;:'\"]", " ", text).split())
        return {gi for gi, grp in enumerate(syn_groups) if toks & grp}

    verbatim_syn_allowlist = {("নীর", "নীড়"), ("অবিহিত", "অভিহিত")}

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
            else:
                # Option-length / sanity check
                for o in trimmed:
                    if len(o) > 65:
                        errors.append(f"{expected_id}: overly long MCQ option ({len(o)} chars): {o!r}")

                if isinstance(c_idx, int) and 0 <= c_idx <= 3:
                    corr = trimmed[c_idx]
                    is_pair_mcq = " ও " in corr and (
                        "যথাক্রমে" in stem
                        or "শব্দজোড়" in stem
                        or "শব্দগুচ্ছ" in stem
                        or "শব্দ যুগল" in stem
                        or "শব্দযুগল" in stem
                    )
                    is_comma_pair_mcq = (not is_pair_mcq) and "," in corr and (
                        "শব্দদ্বয়ের" in stem
                        or "শব্দযুগলের" in stem
                        or "পার্থক্যের" in stem
                        or "যথাক্রমে" in stem
                        or "শব্দজোড়" in stem
                    )

                    if is_pair_mcq:
                        l_vals: list[str] = []
                        r_vals: list[str] = []
                        for o in trimmed:
                            if o == "কোনোটিই নয়":
                                continue
                            if "," in o:
                                errors.append(
                                    f"{expected_id}: comma not allowed inside ' ও ' pair option: {o!r}"
                                )
                                break
                            sep_cnt = o.count(" ও ")
                            if sep_cnt != 1:
                                errors.append(
                                    f"{expected_id}: pair option must have exactly 1 ' ও ' separator (got {sep_cnt}): {o!r}"
                                )
                                break
                            lhs, rhs = [p.strip() for p in o.split(" ও ", 1)]
                            if not lhs or not rhs:
                                errors.append(f"{expected_id}: empty half in pair option {o!r}")
                                break
                            l_vals.append(lhs)
                            r_vals.append(rhs)
                        else:
                            c_lhs, c_rhs = [p.strip() for p in corr.split(" ও ", 1)]
                            l_counter = Counter(l_vals)
                            r_counter = Counter(r_vals)
                            l_cnt = l_counter[c_lhs]
                            r_cnt = r_counter[c_rhs]
                            is_single_anchor = (l_cnt == 4 and r_cnt == 1) or (l_cnt == 1 and r_cnt == 4)
                            is_grid_2x2 = (
                                len(l_vals) == 4
                                and len(r_vals) == 4
                                and sorted(l_counter.values()) == [2, 2]
                                and sorted(r_counter.values()) == [2, 2]
                            )

                            if (l_cnt >= 2 and r_cnt >= 2) and not (is_single_anchor or is_grid_2x2):
                                errors.append(
                                    f"{expected_id}: majority-vote giveaway in pair MCQ (L_cnt={l_cnt}, R_cnt={r_cnt}): {trimmed!r}"
                                )

                            if (w1, w2) not in prev_keys and len(l_vals) == 4 and len(r_vals) == 4:
                                pair_tuples = list(zip(l_vals, r_vals))
                                has_rev = (c_rhs, c_lhs) in pair_tuples
                                if has_rev:
                                    if l_cnt != 1 or r_cnt != 1:
                                        errors.append(
                                            f"{expected_id}: authored pair MCQ leaks via reversed+repeated side (L={l_cnt}, R={r_cnt}): {trimmed!r}"
                                        )
                                else:
                                    is_all_distinct = l_cnt == 1 and r_cnt == 1
                                    if not (is_single_anchor or is_grid_2x2 or is_all_distinct):
                                        errors.append(
                                            f"{expected_id}: authored pair MCQ must use L1/L2/L3/L4/L5 exploit-free layout: {trimmed!r}"
                                        )
                    elif is_comma_pair_mcq:
                        for o in trimmed:
                            if o == "কোনোটিই নয়":
                                continue
                            if " ও " in o:
                                errors.append(
                                    f"{expected_id}: ' ও ' not allowed inside comma pair option: {o!r}"
                                )
                            if o.count(",") != 1:
                                errors.append(
                                    f"{expected_id}: comma pair option must have exactly 1 comma: {o!r}"
                                )
                    else:
                        for o in trimmed:
                            if "," in o:
                                errors.append(
                                    f"{expected_id}: comma not allowed inside contrast-cue option: {o!r}"
                                )

                    if (w1, w2) not in verbatim_syn_allowlist:
                        if is_pair_mcq:
                            c_parts = [p.strip() for p in corr.split(" ও ", 1)]
                            cg0, cg1 = syn_group_ids(c_parts[0]), syn_group_ids(c_parts[1])
                            for oi, o in enumerate(trimmed):
                                if oi == c_idx or " ও " not in o:
                                    continue
                                d_parts = [p.strip() for p in o.split(" ও ", 1)]
                                dg0, dg1 = syn_group_ids(d_parts[0]), syn_group_ids(d_parts[1])
                                m0 = (d_parts[0] == c_parts[0]) or bool(cg0 & dg0)
                                m1 = (d_parts[1] == c_parts[1]) or bool(cg1 & dg1)
                                if m0 and m1:
                                    errors.append(
                                        f"{expected_id}: semantic collision in pair distractor {o!r} vs {corr!r}"
                                    )
                        else:
                            cg = syn_group_ids(corr)
                            for oi, o in enumerate(trimmed):
                                if oi == c_idx:
                                    continue
                                dg = syn_group_ids(o)
                                if cg & dg:
                                    errors.append(
                                        f"{expected_id}: semantic collision in cue distractor {o!r} vs {corr!r}"
                                    )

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
