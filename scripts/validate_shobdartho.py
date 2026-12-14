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

from shobdartho_catalog_data import BUCKETS
from shobdartho_mcqs import AUTHORED_MCQS, PREVIOUS_EXAM_MCQS

ROOT = os.path.dirname(SCRIPT_DIR)
DATA_JSON = os.path.join(ROOT, "src", "data", "shobdartho.json")
META_TS = os.path.join(ROOT, "src", "data", "shobdarthoMeta.ts")

# SHA-256 hashes of lowercased internal source tokens so the validator checks
# for leaks without embedding confidential names in tracked files.
FORBIDDEN_TOKEN_HASHES = {
    "027a72dfaabe749107e3ed0a0dd249f3c35853364282f445879a3f8240fed182",
    "158a323a7ba44870f23d96f1516dd70aa48e9a72db4ebb026b0a89e212a208ab",
    "3660e7f88df785bac2f4ca024efe72d037c91d3581c4a0c692b17f1a5a38714b",
    "9a60ebd313770845fb87850a71165ce276ba31fb04d8ae4d949771d868064408",
    "e20b53edc3e61e7f9ddb34544e1255401a30570868c0f89d52d53a58cb416c3e",
    "ece135bb15fe0a402797e19ddc2d3edfb22c97b02df0f8058032a5663504cbc7",
    "fdb5c6a53ab038da75cee61f296dd0c5459d6b89acd211a13acdaea82056a1c8",
    "fe95d2f94697e6103d9424d65cddd613e86c6971f7b9043550e21bf56d314ed6",
}

EXAM_TAG_PATTERNS = [
    r"(?<![\u0980-\u09FF])বিসিএস(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])প্রাথমিক\s*(?:শিক্ষক|বিদ্যালয়|সহকারী)",
    r"(?<![\u0980-\u09FF])নিবন্ধন(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])জাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])রাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])চবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])ঢাবি(?![\u0980-\u09FF])",
    r"(?<![\u0980-\u09FF])ব্যাংক(?![\u0980-\u09FF])",
    r"উ\.\s*\[",
    r"\[\s*[০-৯]{2}",
    r"\bBCS\b",
    r"\bPSC\b",
    r"\bNTRCA\b",
    r"ব্যাখ্যা:",
]

DECOMPOSED_PATTERNS = [
    ("\u09a1\u09bc", "decomposed rra (U+09A1 U+09BC)"),
    ("\u09a2\u09bc", "decomposed rha (U+09A2 U+09BC)"),
    ("\u09af\u09bc", "decomposed yya (U+09AF U+09BC)"),
    ("\u09c7\u09be", "decomposed o-kar"),
    ("\u09c7\u09d7", "decomposed au-kar"),
]

# Contextual/variant exam stems where the stem contains the inflected/alternate form
STEM_VARIANT_MAP = {
    "কর্বূর / কর্বুর": "কর্বূর",
    "কুষ্ঠি / কোষ্ঠী": "কোষ্ঠী",
    "খদির / খাদির": "খদির",
    "রক / রোয়াক": "রোয়াক",
    "দফতরি / দপ্তরি": "দফতরি",
    "সমীর / সমীরণ": "সমীর",
}

FORBIDDEN_OPTION_PHRASES = (
    "কোনোটিই নয়",
    "কোনটিই নয়",
    "সবগুলো",
    "সব কয়টি",
    "সবকয়টি",
    "ক ও খ",
    "খ ও গ",
    "গ ও ঘ",
    "উভয়ই",
)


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

    # 1. Source hygiene, em dash, decomposed nukta, and exam-tag checks
    raw_json_text = json.dumps(data, ensure_ascii=False)
    check_texts: list[tuple[str, str]] = [
        ("shobdartho.json", raw_json_text),
        ("shobdarthoMeta.ts", meta_raw),
        (
            "build_shobdartho_catalog.py",
            open(os.path.join(SCRIPT_DIR, "build_shobdartho_catalog.py"), encoding="utf-8").read(),
        ),
        (
            "shobdartho_catalog_data.py",
            open(os.path.join(SCRIPT_DIR, "shobdartho_catalog_data.py"), encoding="utf-8").read(),
        ),
    ]
    for script_path in sorted(glob.glob(os.path.join(SCRIPT_DIR, "shobdartho_mcqs", "*.py"))):
        with open(script_path, encoding="utf-8") as sf:
            check_texts.append((os.path.relpath(script_path, ROOT), sf.read()))

    for label, text in check_texts:
        if "\u2014" in text:
            errors.append(f"{label}: contains forbidden em dash U+2014")
        for seq, desc in DECOMPOSED_PATTERNS:
            if seq in text:
                errors.append(f"{label}: contains {desc}")
        lower_t = text.lower()
        if re.search(r"\.p" + "df", lower_t):
            errors.append(f"{label}: contains forbidden document extension")
        for tok in re.findall(r"[a-z]{4,}", lower_t):
            if hashlib.sha256(tok.encode("utf-8")).hexdigest() in FORBIDDEN_TOKEN_HASHES:
                errors.append(f"{label}: contains forbidden confidential token")
        if label.endswith(".py") or label == "shobdartho.json":
            for pat in EXAM_TAG_PATTERNS:
                if re.search(pat, text):
                    errors.append(f"{label}: exam tag leak matching {pat!r}")

    # 2. Curated MCQ coverage & disjointness checks
    prev_keys = set(PREVIOUS_EXAM_MCQS)
    auth_keys = set(AUTHORED_MCQS)
    if prev_keys & auth_keys:
        errors.append(f"PREVIOUS_EXAM_MCQS & AUTHORED_MCQS overlap: {sorted(prev_keys & auth_keys)[:10]!r}")

    catalog_keys = {w for b in BUCKETS for (w, _) in b["entries"]}
    missing_curated = catalog_keys - (prev_keys | auth_keys)
    extra_curated = (prev_keys | auth_keys) - catalog_keys
    if missing_curated:
        errors.append(f"Catalog words missing from curated MCQs ({len(missing_curated)}): {sorted(missing_curated)[:15]!r}")
    if extra_curated:
        errors.append(f"Curated MCQ keys not in BUCKETS ({len(extra_curated)}): {sorted(extra_curated)[:15]!r}")

    syn_groups = [
        {"জল", "পানি", "নীর", "সলিল", "বারি", "অম্বু", "তোয়"},
        {"ভাগ", "খণ্ড", "অংশ", "টুকরা", "টুকরো", "ভগ্নাংশ"},
        {"কাঁধ", "স্কন্ধ"},
        {"কাপড়", "বস্ত্র", "পোশাক", "বসন", "পরিধেয়"},
        {"শব্দ", "ধ্বনি", "আওয়াজ", "নাদ", "রব"},
        {"দরিদ্র", "গরিব", "নিঃস্ব", "কাঙাল", "অভাবী", "দুঃখী", "দীন"},
        {"পবিত্র", "শুদ্ধ", "নির্মল", "শুচি", "খাঁটি", "স্বচ্ছ", "পরিষ্কার"},
        {"চাঁদ", "চন্দ্র", "শশী", "ইন্দু", "শশাঙ্ক", "সুধাকর", "নিশাকর"},
        {"সূর্য", "রবি", "ভানু", "দিবাকর", "ভাস্কর", "আদিত্য", "অরুণ", "তপন", "প্রভাকর", "মার্তণ্ড"},
        {"আলো", "কিরণ", "রশ্মি", "জ্যোতি", "দীপ্তি", "আভা", "প্রভা"},
        {"অন্ধকার", "আঁধার", "তিমির", "তমসা", "জুলমাত"},
        {"ঘর", "গৃহ", "বাড়ি", "বাসা", "আবাস", "আলয়", "নিবাস", "ভবন", "প্রাসাদ", "দালান", "নিকেতন"},
        {"স্ত্রী", "পত্নী", "বউ", "বধূ", "জায়া", "অর্ধাঙ্গিনী", "ভার্যা", "দার"},
        {"নারী", "স্ত্রীলোক", "রমণী", "মহিলা", "অবলা", "অঙ্গনা"},
        {"কন্যা", "মেয়ে", "দুহিতা", "তনয়া", "নন্দিনী"},
        {"পুত্র", "ছেলে", "তনয়", "সুত", "নন্দন"},
        {"স্বামী", "পতি", "প্রভু", "ভর্তা", "কান্ত", "বল্লভ"},
        {"বন্ধু", "মিত্র", "সখা", "বান্ধব", "সুহৃদ"},
        {"শত্রু", "অরি", "রিপু", "বৈরী", "অরাতি", "দুষমন"},
        {"বড়", "বৃহৎ", "বিশাল", "মহৎ", "অধিক", "বেশি", "প্রচুর", "অঢেল"},
        {"ছোট", "ক্ষুদ্র", "অল্প", "সামান্য", "তুচ্ছ", "কম", "সূক্ষ্ম", "স্বল্প"},
        {"ভালো", "উত্তম", "সৎ", "সুন্দর", "মঙ্গল", "কল্যাণ", "শুভ", "শোভন", "মনোরম", "চমৎকার"},
        {"খারাপ", "মন্দ", "কুৎসিত", "অসৎ", "নিকৃষ্ট", "অধম", "নীচ", "দুষ্ট", "কর্কশ", "অন্যায়"},
        {"ভয়", "ভীতি", "শঙ্কা", "আতঙ্ক", "ত্রাস", "ডর"},
        {"ইচ্ছা", "আকাঙ্ক্ষা", "বাসনা", "কামনা", "সাধ", "অভিপ্রায়", "আগ্রহ", "লিপ্সা"},
        {"কষ্ট", "দুঃখ", "ব্যথা", "বেদনা", "যন্ত্রণা", "পীড়া", "ক্লেশ", "শোক"},
        {"আনন্দ", "সুখ", "হর্ষ", "খুশি", "আমোদ", "তৃপ্তি", "সন্তোষ", "পুলক"},
        {"পথ", "রাস্তা", "মার্গ", "সড়ক", "সরণি"},
        {"মৃত্যু", "মরণ", "বিনাশ", "ধ্বংস", "নাশ", "নিধন", "বিলুপ্তি", "অন্ত"},
        {"আকাশ", "গগন", "ব্যোম", "নভ", "অম্বর", "অন্তরীক্ষ"},
        {"পৃথিবী", "ভূমি", "ধরণি", "ধরা", "বসুন্ধরা", "বসুধা", "মহি", "অবনী", "ক্ষিতি"},
        {"গাছ", "বৃক্ষ", "তরু", "দ্রুম", "উদ্ভিদ", "বিটপী", "পাদপ", "শাখী"},
        {"ফুল", "পুষ্প", "কুসুম", "প্রসূন"},
        {"পাখি", "বিহগ", "পক্ষী", "বিহঙ্গ", "খগ"},
        {"পাহাড়", "পর্বত", "গিরি", "শৈল", "অদ্রি", "ভূধর"},
        {"হাতি", "হস্তী", "গজ", "দ্বিপ", "করী", "মাতঙ্গ"},
        {"সাপ", "সর্প", "অহি", "নাগ", "ফণী", "ভুজঙ্গ", "উরগ", "আশীবিষ"},
        {"ঘোড়া", "অশ্ব", "তুরগ", "বাজী", "ঘোটক", "তুরঙ্গ"},
        {"কাজ", "কর্ম", "ক্রিয়া", "কার্য"},
        {"কথা", "বাক্য", "উক্তি", "বাণী", "বচন"},
        {"চোখ", "নয়ন", "আঁখি", "চক্ষু", "নেত্র", "লোচন"},
        {"আগুন", "অগ্নি", "অনল", "দহন", "পাবক", "বহ্নি", "হুতাশন"},
        {"বাতাস", "বায়ু", "বায়ু", "পবন", "সমীর", "সমীরণ", "হাওয়া", "অনিল", "মরুৎ"},
        {"অলংকার", "গহনা", "ভূষণ", "আভরণ"},
        {"সোনা", "স্বর্ণ", "কাঞ্চন", "কনক", "হেম", "সুবর্ণ"},
        {"টাকা", "অর্থ", "ধন", "সম্পদ", "বিত্ত"},
        {"জ্ঞানী", "পণ্ডিত", "বিদ্বান", "বুদ্ধিমান", "বিজ্ঞ"},
        {"মূর্খ", "অজ্ঞ", "নির্বোধ", "বোকা", "জ্ঞানহীন"},
        {"সত্য", "ঠিক", "যথার্থ", "সঠিক", "যথাযথ"},
        {"মিথ্যা", "অসত্য", "অলীক", "কাল্পনিক", "ভুয়া"},
        {"নতুন", "নব", "নবীন", "আধুনিক"},
        {"পুরানো", "পুরাতন", "প্রাচীন", "সেকেলে"},
        {"দ্রুত", "শীঘ্র", "ত্বরিত", "সত্বর", "তাড়াতাড়ি"},
        {"ধীর", "স্থির", "শান্ত", "নীরব", "নিস্তব্ধ", "নিশ্চল"},
        {"নদী", "তটিনী", "স্রোতস্বিনী", "তরঙ্গিণী", "সরিতা"},
        {"সমুদ্র", "সাগর", "সিন্ধু", "জলধি", "পারাবার", "অর্ণব", "রত্নাকর"},
        {"মেঘ", "জলদ", "জলধর", "নীরদ", "বারিদ", "অভ্র", "পয়োদ"},
        {"রাজা", "নৃপতি", "ভূপতি", "সম্রাট", "নরপতি", "নরেন্দ্র"},
        {"যুদ্ধ", "রণ", "সমর", "সংগ্রাম", "লড়াই", "আহব"},
        {"পুকুর", "দিঘি", "জলাশয়", "সরোবর", "পুষ্করিণী"},
        {"রাত", "রাত্রি", "রজনী", "নিশি", "যামিনী", "শর্বরী", "বিভাবরী"},
        {"সকাল", "প্রভাত", "ভোর", "ঊষা", "বিহান"},
        {"সন্ধ্যা", "সাঁঝ", "সায়াহ্ন", "গোধূলি", "প্রদোষ"},
    ]

    # Verified phrase-contrast items sharing a syntactic head-noun or domain frame
    phrase_contrast_allowlist = {
        "ইমামবাড়া",
        "কন্দ",
        "জাতিস্মর",
        "জুগুপ্সা",
        "ঠগি",
        "পল্লবগ্রাহী",
        "সামন্ত",
    }

    def syn_group_ids(text: str) -> set[int]:
        toks = set(re.sub(r"[,\.\(\)ও/;:'\"‘’“”\-]", " ", text).split())
        return {gi for gi, grp in enumerate(syn_groups) if toks & grp}

    seen_words: set[str] = set()
    correct_idx_counts: Counter[int] = Counter()

    for i, entry in enumerate(data, start=1):
        expected_id = f"shobdartho-{i:04d}"
        if entry.get("id") != expected_id:
            errors.append(f"Row {i}: id={entry.get('id')!r}, expected {expected_id!r}")
        if entry.get("source") != "shobdartho":
            errors.append(f"{expected_id}: invalid source={entry.get('source')!r}")
        if entry.get("indexInSource") != i:
            errors.append(f"{expected_id}: indexInSource={entry.get('indexInSource')}, expected {i}")

        w = (entry.get("word") or "").strip()
        m = (entry.get("meaningBn") or "").strip()
        if not w or not m:
            errors.append(f"{expected_id}: empty word or meaningBn")
        if w in seen_words:
            errors.append(f"{expected_id}: duplicate word {w!r}")
        seen_words.add(w)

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
            head_tok = STEM_VARIANT_MAP.get(w, w.split("/")[0].strip())
            if head_tok not in stem and w not in stem:
                errors.append(f"{expected_id}: stem missing headword {head_tok!r}: {stem!r}")

        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{expected_id}: options must have length 4")
        else:
            trimmed = [o.strip() for o in opts if isinstance(o, str) and o.strip()]
            if len(trimmed) != 4 or len(set(trimmed)) != 4:
                errors.append(f"{expected_id}: options must be 4 unique non-empty strings: {opts!r}")
            else:
                for o in trimmed:
                    if len(o) > 65:
                        errors.append(f"{expected_id}: overly long MCQ option ({len(o)} chars): {o!r}")
                    for bad_p in FORBIDDEN_OPTION_PHRASES:
                        if bad_p in o:
                            errors.append(f"{expected_id}: forbidden meta option {o!r}")

                if isinstance(c_idx, int) and 0 <= c_idx <= 3 and w not in phrase_contrast_allowlist:
                    corr = trimmed[c_idx]
                    corr_words = corr.split()
                    cg = syn_group_ids(corr)
                    for oi, o in enumerate(trimmed):
                        if oi == c_idx:
                            continue
                        o_words = o.split()
                        # Ignore shared trailing syntactic head-nouns in multi-word phrases (e.g. "... নদী", "... ইচ্ছা")
                        if len(corr_words) >= 2 and len(o_words) >= 2 and corr_words[-1] == o_words[-1]:
                            continue
                        dg = syn_group_ids(o)
                        if cg & dg:
                            errors.append(
                                f"{expected_id} ({w}): semantic collision between correct={corr!r} and distractor={o!r}"
                            )

        if not isinstance(c_idx, int) or not (0 <= c_idx <= 3):
            errors.append(f"{expected_id}: invalid correctIndex {c_idx!r}")
        else:
            correct_idx_counts[c_idx] += 1

    # 3. Balance check on correctIndex
    total = len(data)
    for k in range(4):
        pct = (correct_idx_counts[k] / total * 100) if total else 0
        if not (18.0 <= pct <= 32.0):
            errors.append(f"Imbalanced correctIndex[{k}]: {correct_idx_counts[k]}/{total} ({pct:.1f}%)")

    # 4. Meta parity check
    m_total = re.search(r"export const SHOBDARTHO_TOTAL_WORDS = (\d+);", meta_raw)
    if not m_total or int(m_total.group(1)) != total:
        errors.append(f"Meta SHOBDARTHO_TOTAL_WORDS mismatch vs {total}")

    m_sets = re.search(r"export const SHOBDARTHO_SETS_META:[^=]*=\s*(\[[\s\S]*?\]);", meta_raw)
    if not m_sets:
        errors.append("Meta SHOBDARTHO_SETS_META not found")
    else:
        sets_meta = json.loads(m_sets.group(1))
        meta_ids = [wid for s in sets_meta for wid in s["wordIds"]]
        data_ids = [e["id"] for e in data]
        if meta_ids != data_ids:
            errors.append("Meta wordIds sequence does not match shobdartho.json IDs")

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:50]:
            print("  -", err)
        raise SystemExit(1)

    dist_str = ", ".join(f"{k}:{correct_idx_counts[k]}" for k in range(4))
    print(f"VALIDATION PASSED: {total} entries, 0 errors, correctIndex distribution = {{{dist_str}}}")


if __name__ == "__main__":
    main()
