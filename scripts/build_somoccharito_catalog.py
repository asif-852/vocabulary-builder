import hashlib
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_JSON = os.path.join(ROOT, "src", "data", "somoccharito.json")
OUT_META = os.path.join(ROOT, "src", "data", "somoccharitoMeta.ts")

# Grapheme-safe Bengali akshara tokenizer: keeps base + nukta + virama conjuncts
# + dependent vowel signs + candrabindu/anusvara/visarga together as one cluster.
AKSHARA_RE = re.compile(
    r"(?:[\u0985-\u09B9\u09DC\u09DD\u09DF\u09CE]\u09BC?"
    r"(?:\u09CD[\u0985-\u09B9\u09DC\u09DD\u09DF]\u09BC?)*"
    r"[\u09BE-\u09CC\u09D7]*[\u0981-\u0983\u200C\u200D]*)"
    r"|."
)


def tokenize_aksharas(word: str) -> list[str]:
    return AKSHARA_RE.findall(word)


def compute_diff_parts(word_a: str, word_b: str) -> tuple[list[str], list[str]]:
    a_cl = tokenize_aksharas(word_a)
    b_cl = tokenize_aksharas(word_b)

    min_len = min(len(a_cl), len(b_cl))
    prefix = 0
    while prefix < min_len and a_cl[prefix] == b_cl[prefix]:
        prefix += 1

    suffix = 0
    while suffix < (min_len - prefix) and a_cl[len(a_cl) - 1 - suffix] == b_cl[len(b_cl) - 1 - suffix]:
        suffix += 1

    def build(cl: list[str]) -> list[str]:
        end_diff = len(cl) - suffix
        before = "".join(cl[:prefix])
        diff = "".join(cl[prefix:end_diff])
        after = "".join(cl[end_diff:])
        return [before, diff, after]

    return build(a_cl), build(b_cl)


# 5 balanced multi-letter buckets in traditional Bengali alphabetical order
BUCKETS = [
    {
        "bucketId": "shorborno",
        "displayLabel": "অ – ঔ",
        "shortRange": "অ – ঔ",
        "order": 1,
        "setSizes": [20, 18, 18],
        "pairs": [
            ("অংশ", "ভাগ", "অংস", "কাঁধ বা স্কন্ধ"),
            ("অসুর", "দানব, দৈত্য", "অশূর", "যে বীর নয়"),
            ("অন্ত", "মৃত্যু", "অন্ত্য", "শেষ, চরম"),
            ("অনুসৃতি", "অনুসরণ", "অনুস্মৃতি", "স্মৃতিচারণ"),
            ("অন্নপুষ্ট", "খাদ্যপুষ্ট", "অন্যপুষ্ট", "কোকিল"),
            ("অবদান", "মহৎ কার্য", "অবধান", "মনোনিবেশ"),
            ("অকিঞ্চন", "নিঃস্ব", "আকিঞ্চন", "আকাঙ্ক্ষা"),
            ("অপত্য", "সন্তান", "অপথ্য", "যা পথ্য নয়"),
            ("অশক্ত", "অক্ষম", "অসক্ত", "নির্লিপ্ত"),
            ("অভি", "সম্মুখ, সমীপে", "অভী", "নির্ভীক, ভয়হীন"),
            ("অসার", "বাজে", "অসাড়", "চেতনাহীন, সাড়হীন"),
            ("অন্য", "অপর", "অন্ন", "ভাত"),
            ("অর্ঘ", "মূল্য", "অর্ঘ্য", "পূজার উপকরণ"),
            ("অনিল", "বাতাস", "অনীল", "যা নীল নয়"),
            ("অরতি", "বিরক্তি", "অরাতি", "শত্রু"),
            ("অকুল", "নীচ বংশ", "অকূল", "তীরহীন"),
            ("অবগত", "জানা", "অপগত", "দূরীভূত"),
            ("অটনি", "ধনুকের অগ্রভাগ", "অটবি", "অরণ্য"),
            ("অনিষ্ট", "অপকার", "অনিষ্ঠ", "নিষ্ঠাহীন"),
            ("অণু", "ক্ষুদ্রতম অংশ", "অনু", "পশ্চাৎ"),
            ("অনুপ", "উপমাহীন", "অনূপ", "জলা, বিল"),
            ("অনুবাত", "বায়ুর অনুকূল", "অনুবাদ", "ভাষান্তর"),
            ("অলিক", "কপাল", "অলীক", "মিথ্যা"),
            ("অন্যান্য", "অপরাপর", "অনন্য", "একক"),
            ("অবিনীত", "উদ্ধত", "অভিনীত", "অভিনয় করা"),
            ("অবদ্য", "নিন্দনীয়", "অবধ্য", "বধের অযোগ্য"),
            ("অশ্ব", "ঘোড়া", "অশ্ম", "পাথর"),
            ("অর্তি", "পীড়া", "অর্থী", "ইচ্ছুক"),
            ("অশীতি", "আশি, ৮০", "অসিত", "কৃষ্ণবর্ণ"),
            ("অশন", "ভোজন", "অসন", "ত্যাগকরণ, ক্ষেপণ"),
            ("অশীলতা", "অভদ্রতা", "অসিলতা", "তরবারি"),
            ("অপচয়", "ক্ষতি", "অবচয়", "চয়ন, পুষ্পচয়ন"),
            ("অবিহিত", "অন্যায়", "অভিহিত", "কথিত"),
            ("অছি", "অভিভাবক", "অসি", "তরবারি"),
            ("আহুতি", "হোমের উপকরণ", "আহূতি", "আহ্বান"),
            ("আষাঢ়", "মাসের নাম", "আসার", "প্রবল বর্ষণ"),
            ("আশা", "আকাঙ্ক্ষা", "আসা", "আগমন"),
            ("আঁশ", "তন্তু, মাছের শঙ্ক", "আঁষ", "আমিষ"),
            ("আধি", "দুশ্চিন্তা", "আঁধি", "ঝড়ো হাওয়া"),
            ("আপন", "নিজ", "আপণ", "দোকান"),
            ("আবৃতি", "আবরণ", "আবৃত্তি", "কবিতাপাঠ"),
            ("আদা", "মসলাবিশেষ", "আধা", "অর্ধেক"),
            ("আশি", "৮০ সংখ্যা", "আশী", "সাপের বিষদাঁত"),
            ("আসক্তি", "অনুরাগ", "আসত্তি", "নৈকট্য"),
            ("আভাস", "ইঙ্গিত", "আবাস", "বাসস্থান"),
            ("আবির", "রং", "আভীর", "গোয়ালা জাতি"),
            ("আবরণ", "আচ্ছাদন", "আভরণ", "অলংকার"),
            ("ইস্ত্রি", "ধোপার যন্ত্র", "স্ত্রী", "পত্নী"),
            ("ঈশ", "ঈশ্বর, প্রভু", "ঈষ", "লাঙলের দণ্ড"),
            ("উৎপত", "পাখি", "উৎপথ", "কুপথ"),
            ("উপাদান", "উপকরণ", "উপাধান", "বালিশ"),
            ("উদ্যত", "প্রবৃত্ত, উন্মুখ", "উদ্ধত", "ধৃষ্ট, অবিনীত"),
            ("ঋতি", "পথ, গতি", "রীতি", "প্রথা"),
            ("এণ", "হরিণ", "এন", "দোষ"),
            ("ওষধি", "একফলা গাছ", "ঔষধি", "ভেষজ উদ্ভিদ"),
            ("ওষ্ঠ", "ওপরের ঠোঁট", "ওষ্ঠ্য", "ঠোঁট সম্পর্কিত"),
        ],
    },
    {
        "bucketId": "k_jh",
        "displayLabel": "ক – ঝ",
        "shortRange": "ক – ঝ",
        "order": 2,
        "setSizes": [20, 20, 20],
        "pairs": [
            ("কটি", "কোমর", "কোটি", "শত লক্ষ"),
            ("করী", "হাতি", "কড়ি", "অর্থ"),
            ("কাক", "পাখিবিশেষ", "কাঁখ", "কাঁকাল, কোমর"),
            ("কুজন", "খারাপ লোক", "কূজন", "পাখির ডাক"),
            ("কড়া", "আংটা", "করা", "কৃত"),
            ("কাঁচা", "অপক্ব", "কাচা", "ধোয়া"),
            ("কাঁদা", "ক্রন্দন", "কাদা", "পাঁক"),
            ("কৃতি", "কাজ, কর্ম", "কৃতী", "কর্মকুশল, কীর্তিমান"),
            ("কতক", "কিছু", "কথক", "বক্তা"),
            ("কাঁচি", "কাস্তে", "কাছি", "মোটা দড়ি"),
            ("কি", "ক্রিয়াবিশেষণ", "কী", "বিশেষণ বা সর্বনাম"),
            ("ক্রোড়", "কোল", "ক্রোর", "কোটি"),
            ("কপাল", "ললাট", "কপোল", "গাল"),
            ("কাঁটা", "কণ্টক", "কাটা", "কর্তন"),
            ("কিল", "মুষ্টির আঘাত", "কীল", "খিল"),
            ("কীর্তিবাস", "যশস্বী", "কৃত্তিবাস", "শিব, মহাদেব"),
            ("কুল", "বংশ", "কূল", "নদীর তীর"),
            ("কবরী", "খোঁপা", "করবী", "ফুলবিশেষ"),
            ("কাদম্বরী", "দেবী সরস্বতী", "কাদম্বিনী", "মেঘমালা"),
            ("কুঁড়ি", "মুকুল", "কুড়ি", "বিশ সংখ্যা"),
            ("কপোত", "পায়রা, কবুতর", "খপোত", "আকাশযান"),
            ("কু", "পৃথিবী", "ক্যু", "সামরিক অভ্যুত্থান"),
            ("কন্দল", "অঙ্কুর", "কন্দাল", "মিষ্টি আলু"),
            ("কৃত", "যা করা হয়েছে", "ক্রীত", "ক্রয় করা হয়েছে"),
            ("কীর্তি", "যশ", "কৃত্তি", "বাঘের চামড়া"),
            ("কমল", "পদ্ম", "কোমল", "নরম"),
            ("কুট", "দুর্গ, পর্বত", "কূট", "জটিল, বক্র"),
            ("খরা", "রৌদ্র", "ক্ষরা", "ক্ষরণ"),
            ("খুর", "পশুর পায়ের অংশ", "ক্ষুর", "কেশ মুণ্ডনের অস্ত্র"),
            ("খদ্দর", "কাপড়বিশেষ", "খদ্দের", "ক্রেতা"),
            ("খড়", "তৃণ, বিচালি", "খর", "তীব্র"),
            ("গর্ব", "অহংকার", "গর্ভ", "পেট"),
            ("গোড়া", "মূল অংশ", "গোঁড়া", "রক্ষণশীল"),
            ("গা", "শরীর", "গাঁ", "গ্রাম"),
            ("গড়া", "তৈরি করা", "ঘড়া", "বড় কলসি"),
            ("গাথা", "কাহিনি", "গাঁথা", "গ্রন্থন, মালাগাঁথা"),
            ("গড়", "কেল্লা, দুর্গ", "ঘর", "বাসগৃহ"),
            ("গণ্ডি", "চৌহদ্দি", "গণ্ডী", "ধনুক"),
            ("গাধা", "গর্দভ", "গাঁদা", "ফুলবিশেষ"),
            ("ঘোড়া", "অশ্ব", "ঘোরা", "ঘূর্ণন"),
            ("চড়", "চপেটাঘাত", "চর", "ভূমিবিশেষ"),
            ("চারা", "ছোট গাছ", "চাড়া", "জেগে ওঠা"),
            ("চুর", "নেশাগ্রস্ত", "চূর", "চূর্ণ"),
            ("চির", "চিরকাল", "চীর", "ছিন্নবস্ত্র"),
            ("চূত", "আম", "চ্যুত", "ভ্রষ্ট, স্খলিত"),
            ("ছাঁদ", "আকৃতি", "ছাদ", "ঘরের চাল"),
            ("ছাড়", "ত্যাগ", "ছার", "অধম"),
            ("ছোঁড়া", "বালক", "ছোরা", "ছুরি"),
            ("জড়", "অচেতন", "জ্বর", "রোগবিশেষ"),
            ("জাল", "ফাঁদ", "জ্বাল", "অগ্নিশিখা"),
            ("জ্যেষ্ঠ", "বড়", "জ্যৈষ্ঠ", "বাংলা ২য় মাস"),
            ("জমক", "সমারোহ", "যমক", "জোড়া"),
            ("জালা", "মাটির বড় পাত্র", "জ্বালা", "যন্ত্রণা"),
            ("জ্যোতি", "আলো", "যতি", "বিরাম"),
            ("জলা", "জলাশয়", "জ্বলা", "পোড়া"),
            ("জিভ", "জিহ্বা", "জীব", "প্রাণী"),
            ("জাম", "ফলবিশেষ", "যাম", "প্রহর"),
            ("জোর", "শক্তি", "জোড়", "জোড়া, যুগল"),
            ("ঝানু", "পাকা", "জানু", "হাঁটু"),
            ("ঝুড়ি", "চাঙাড়ি", "ঝুরি", "বটের শিকড়"),
        ],
    },
    {
        "bucketId": "t_n",
        "displayLabel": "ট – ন",
        "shortRange": "ট – ন",
        "order": 3,
        "setSizes": [21, 20],
        "pairs": [
            ("টিকা", "রোগ প্রতিরোধক", "টীকা", "ব্যাখ্যা"),
            ("ঠোকা", "মৃদু আঘাত", "ঠকা", "প্রতারিত হওয়া"),
            ("ডোল", "ধান রাখার পাত্র", "ঢোল", "বাদ্যযন্ত্র"),
            ("ঢাক", "বাদ্যযন্ত্র", "ডাক", "যোগাযোগ ব্যবস্থা"),
            ("ডাকা", "আহ্বান করা", "ঢাকা", "আবৃত"),
            ("ডাল", "শাখা", "ঢাল", "বর্ম"),
            ("তরণি", "নৌকা", "তরুণী", "যুবতী"),
            ("তির", "বাণ, শর", "তীর", "কূল, পাড়"),
            ("তারা", "নক্ষত্র", "তাড়া", "তাড়না"),
            ("তত্ত্ব", "মূলকথা", "তথ্য", "সঠিক সংবাদ"),
            ("তোড়া", "গুচ্ছ", "তোরা", "তোমরা"),
            ("ত্বরিত", "দ্রুত", "তড়িৎ", "বিদ্যুৎ"),
            ("তপসি", "ছোট মাছ", "তপস্বী", "সাধু"),
            ("দিন", "দিবা", "দীন", "দরিদ্র"),
            ("দেশ", "রাজ্য", "দ্বেষ", "হিংসা"),
            ("দীপ", "প্রদীপ", "দ্বীপ", "জলবেষ্টিত স্থান"),
            ("দন্ত", "দাঁত", "দন্ত্য", "দাঁতবিষয়ক"),
            ("দার", "স্ত্রী", "দ্বার", "দরজা"),
            ("দারা", "স্ত্রী", "দ্বারা", "দিয়ে"),
            ("দূতী", "নারী সংবাদবাহক", "দ্যুতি", "আলো"),
            ("দৃপ্ত", "বলিষ্ঠ", "দীপ্ত", "উজ্জ্বল"),
            ("ধুম", "প্রাচুর্য", "ধূম", "ধোঁয়া"),
            ("ধাপ", "সিঁড়ির সোপান", "দাপ", "দাপট"),
            ("ধোয়া", "ধৌত", "ধোঁয়া", "ধূম"),
            ("ধরা", "পৃথিবী", "ধড়া", "কটিবসন"),
            ("ধনি", "সুন্দরী স্ত্রী", "ধনী", "ধনবান"),
            ("ধাতৃ", "বিধাতা", "ধাত্রী", "দাই"),
            ("ধারি", "সরু বারান্দা", "ধারী", "ধারালো"),
            ("নিরাশ", "হতাশ", "নিরাস", "দূরীকরণ"),
            ("নারী", "স্ত্রীলোক", "নাড়ী", "শিরা"),
            ("নাড়ি", "শিরা", "নারি", "পারি না"),
            ("নিত্য", "প্রতিদিন", "নৃত্য", "নাচ"),
            ("নিবার", "নিষেধ", "নীবার", "ধানবিশেষ"),
            ("নিরস্ত্র", "অস্ত্রহীন", "নিরস্ত", "ক্ষান্ত"),
            ("নিতি", "রোজ", "নীতি", "নিয়ম"),
            ("নিবৃত", "আবৃত", "নিভৃত", "গোপন"),
            ("নিশিত", "ধারালো", "নিশীথ", "মধ্যরাত্রি"),
            ("নভ", "আকাশ", "নব", "নতুন"),
            ("নন্দি", "আনন্দ", "নন্দী", "বটগাছ"),
            ("নিদান", "শেষ", "নিধান", "আধার"),
            ("নীর", "পানি", "নীড়", "পাখির বাসা"),
        ],
    },
    {
        "bucketId": "p_m",
        "displayLabel": "প – ম",
        "shortRange": "প – ম",
        "order": 4,
        "setSizes": [22, 20, 20],
        "pairs": [
            ("পক্ষ", "পাখা", "পক্ষ্ম", "চোখের পাতার লোম"),
            ("পটল", "অধ্যায়", "পটোল", "সবজিবিশেষ"),
            ("পটাশ", "রাসায়নিক দ্রব্য", "পটাস", "ধ্বন্যাত্মক শব্দ"),
            ("পাণি", "হাত", "পানি", "জল"),
            ("পরিষদ", "সভা", "পারিষদ", "সভাসদ"),
            ("পরিচর্চা", "আলোচনা", "পরিচর্যা", "সেবা"),
            ("পিঠ", "পৃষ্ঠ", "পীঠ", "স্থান"),
            ("পুরুষ", "নর", "পরুষ", "কঠোর"),
            ("পদ্য", "কবিতা", "পদ্ম", "কমল"),
            ("প্রভাতি", "প্রভাতের গান", "প্রভাতী", "প্রভাতকালীন"),
            ("পাট", "উদ্ভিদবিশেষ", "পাঠ", "পড়া"),
            ("পরিচ্ছদ", "পোশাক", "পরিচ্ছেদ", "অধ্যায়, অংশ"),
            ("পিন", "আলপিন", "পীন", "স্থূল"),
            ("পূর্বাভাষ", "মুখবন্ধ", "পূর্বাভাস", "পূর্বসংকেত"),
            ("পরা", "পরিধান করা", "পড়া", "পাঠ"),
            ("প্রসাদ", "অনুগ্রহ", "প্রাসাদ", "অট্টালিকা"),
            ("পার", "তীর", "পাড়", "প্রান্ত"),
            ("পূর্বাহ্ন", "পূর্বদিন", "পূর্বাহ্ণ", "দিনের পূর্বভাগ"),
            ("পুত", "ছেলে", "পূত", "পবিত্র"),
            ("প্রকার", "রকম", "প্রাকার", "দেয়াল"),
            ("পরভৃত", "কোকিল", "পরভৃৎ", "কাক"),
            ("পারি", "সমর্থ, সক্ষম", "পাড়ি", "পারাপার"),
            ("পারা", "পারদ", "পাড়া", "মহল্লা"),
            ("প্রবুদ্ধ", "জাগরিত", "প্রবৃদ্ধ", "অতিশয় বৃদ্ধ"),
            ("পুরি", "লুচি", "পুরী", "নিকেতন"),
            ("প্রকৃত", "যথার্থ", "প্রাকৃত", "স্বাভাবিক"),
            ("ফোঁটা", "বিন্দু", "ফোটা", "প্রস্ফুটিত"),
            ("বর্ষা", "ঋতু", "বর্শা", "অস্ত্রবিশেষ"),
            ("বাইশ", "২২ সংখ্যা", "বাইস", "ধারালো যন্ত্র"),
            ("বাধা", "বিঘ্ন", "বাঁধা", "বন্ধন"),
            ("বিচি", "বীজ", "বীচি", "ঢেউ"),
            ("বৃন্ত", "বোঁটা", "বৃন্দ", "সমূহ"),
            ("বা", "অথবা", "বাঁ", "বাম"),
            ("বেদ", "গ্রন্থবিশেষ", "বেধ", "বিবর্তন"),
            ("বাড়ি", "ঘর", "বারি", "পানি"),
            ("বিত্ত", "ধন", "বৃত্ত", "গোলাকার"),
            ("বেশি", "অনেক", "বেশী", "বেশধারী"),
            ("বলি", "উপহার", "বলী", "বলবান"),
            ("বাক", "কথা", "বাঁক", "বাঁকা"),
            ("বিষ", "হলাহল, গরল", "বিস", "মৃণাল"),
            ("বাদি", "ফরিয়াদি", "বাদী", "মতাদর্শী"),
            ("বিনা", "ব্যতীত", "বীণা", "বাদ্যযন্ত্র বিশেষ"),
            ("বোজা", "বন্ধ", "বোঝা", "ভার"),
            ("বাণ", "শর, তির", "বান", "বন্যা"),
            ("বাণী", "কথা", "বানি", "গয়না তৈরির মজুরি"),
            ("বিবৃতি", "বিস্তৃতি, বর্ণনা", "বৃত্তি", "জীবিকা"),
            ("বাসি", "টাটকা নয়", "বাসী", "বসবাসকারী"),
            ("বিস্মিত", "চমৎকৃত", "বিস্মৃত", "ভুলে যাওয়া"),
            ("বঁধু", "বন্ধু", "বধূ", "বউ"),
            ("ভজন", "প্রার্থনা", "ভোজন", "আহার"),
            ("ভাষ", "কথা, উক্তি", "ভাস", "দীপ্তি, প্রভা"),
            ("ভাসন", "উজ্জ্বলতা", "ভাষণ", "উক্তি"),
            ("ভূ", "পৃথিবী", "ভূধর", "পর্বত"),
            ("ভুঞ্জন", "ভোগ করা", "ভঞ্জন", "নিবারণ"),
            ("মতি", "বুদ্ধি", "মোতি", "মুক্তা"),
            ("মাস", "৩০ দিন", "মাষ", "ডালবিশেষ"),
            ("মুখ", "বদন", "মূক", "বোবা"),
            ("মরা", "মৃত", "মড়া", "মৃতদেহ"),
            ("মুখপত্র", "ভূমিকা", "মুখপাত্র", "প্রতিনিধি"),
            ("মন", "অন্তঃকরণ", "মণ", "চল্লিশ সের"),
            ("মূর্খ", "জ্ঞানহীন", "মুখ্য", "প্রধান"),
            ("মোড়ক", "আচ্ছাদনী, ঠোঙা", "মড়ক", "মহামারী"),
        ],
    },
    {
        "bucketId": "y_h",
        "displayLabel": "য – হ",
        "shortRange": "য – হ",
        "order": 5,
        "setSizes": [18, 18, 18],
        "pairs": [
            ("যজ্ঞ", "উৎসব", "যোগ্য", "উপযুক্ত"),
            ("যুগ", "কাল", "যোগ", "মিলন"),
            ("রুক্ম", "স্বর্ণ", "রুক্ষ", "কর্কশ"),
            ("রতি", "পরিমাণ", "রথী", "রথের আরোহী"),
            ("লণ্ঠন", "বাতি", "লুণ্ঠন", "লুটতরাজ"),
            ("লেশ", "সামান্য", "লেস", "ফিতা"),
            ("লক্ষ", "শত সহস্র", "লক্ষ্য", "উদ্দেশ্য"),
            ("শক", "জাতিবিশেষ", "শখ", "সাধ"),
            ("শমন", "যম", "সমন", "আদালতের ডাক"),
            ("শকল", "মাছের আঁশ", "সকল", "সমস্ত"),
            ("শূর", "বীর, যোদ্ধা", "সূর", "সূর্য"),
            ("শুচি", "পবিত্র", "সূচি", "তালিকা"),
            ("শুক", "টিয়াপাখি", "শূক", "শস্যের সূক্ষ্ম রোঁয়া"),
            ("শব", "মৃতদেহ", "সব", "সমস্ত"),
            ("শয্যা", "বিছানা", "সজ্জা", "সাজ"),
            ("শান্ত", "শিষ্ট, ধীর", "সান্ত", "সসীম"),
            ("শপ্ত", "অভিশপ্ত", "সপ্ত", "সাত"),
            ("শিকড়", "গাছের মূল", "শীকর", "জলকণা"),
            ("শিখণ্ডিক", "মোরগ", "শিখণ্ডী", "ময়ূর"),
            ("শশা", "ফলবিশেষ", "স্বসা", "বোন"),
            ("শবল", "নানাবর্ণ যুক্ত", "সবল", "বলবান"),
            ("শম", "শান্তি", "সম", "তুল্য"),
            ("শর", "তির, বাণ", "সর", "দুধের উপরিভাগ"),
            ("শুক্তি", "ঝিনুক", "সূক্তি", "সৎকথা, সুবচন"),
            ("শারদা", "দুর্গা", "সারদা", "সরস্বতী"),
            ("শমীর", "বৃক্ষবিশেষ", "সমীর", "বাতাস"),
            ("শঠ", "প্রবঞ্চক, ধূর্ত", "ষট্", "ছয় সংখ্যক"),
            ("শিল", "পাথর", "শীল", "চরিত্র"),
            ("শ্বশ্রূ", "শাশুড়ি", "শ্মশ্রু", "দাড়ি"),
            ("শাদী", "বিয়ে", "সাদী", "অশ্বারোহী"),
            ("শাপ", "অভিশাপ", "সাপ", "সর্প"),
            ("শীষ", "ধানের মঞ্জরি", "শিস", "ধ্বনিবিশেষ"),
            ("শরণ", "আশ্রয়", "স্মরণ", "স্মৃতি"),
            ("শারি", "স্ত্রী শালিক", "সারি", "পঙ্ক্তি"),
            ("শোনা", "শ্রবণ করা", "সোনা", "স্বর্ণ"),
            ("শম্বর", "হরিণ", "সম্বর", "সংবরণ"),
            ("শিকার", "মৃগয়া", "স্বীকার", "অঙ্গীকার"),
            ("শ্রবণ", "কান", "স্রবণ", "ক্ষরণ"),
            ("সাক্ষর", "অক্ষরযুক্ত", "স্বাক্ষর", "দস্তখত"),
            ("সাধু", "সৎ", "স্বাদু", "স্বাদযুক্ত"),
            ("সর্গ", "অধ্যায়", "স্বর্গ", "বেহেশত"),
            ("স্বাদ", "আস্বাদ", "সাধ", "ইচ্ছা"),
            ("সামি", "অর্ধেক", "স্বামী", "প্রভু"),
            ("সমর্থ", "সক্ষম, বলবান", "সামর্থ্য", "যোগ্যতা"),
            ("সন", "বছর", "স্বন", "শব্দ, ধ্বনি"),
            ("স্তম্ব", "কাণ্ডশূন্য উদ্ভিদ", "স্তম্ভ", "খুঁটি"),
            ("সম্প্রতি", "আজকাল", "সম্প্রীতি", "সদ্ভাব"),
            ("সত্ত্ব", "বিদ্যমানতা", "স্বত্ব", "অধিকার"),
            ("স্বয়ংবর", "পছন্দমতো স্বামী নির্বাচন", "স্বয়ম্ভর", "স্বনির্ভর"),
            ("সাড়া", "আওয়াজ, জবাব", "সারা", "সমস্ত"),
            ("সিত", "সাদা, শুভ্র", "শীত", "ঠান্ডা"),
            ("হ্রদ", "জলাশয়", "হৃদ", "মন"),
            ("হর্ম্য", "দালান", "হর্ম", "হাই তোলা"),
            ("হাড়", "অস্থি", "হার", "গলার মালা"),
        ],
    },
]

# Previous-exam questions keyed by (word_a, word_b), with all exam tags and years stripped
# Strictly filtered to pair-contrast / twin-meaning items matching somoccharito structure
PREVIOUS_EXAM_MCQS = {
    ("অংশ", "অংস"): {
        "stem": "'অংশ' ও 'অংস' এই শব্দগুচ্ছের অর্থ হলো:",
        "options": ["ভাগ ও স্থান", "ভাগ ও স্কন্ধ", "খণ্ড ও স্কন্ধ", "কোনোটিই নয়"],
        "correctIndex": 1,
    },
    ("অবদান", "অবধান"): {
        "stem": "'অবদান' ও 'অবধান' শব্দজোড়ের অর্থ কোনটি?",
        "options": ["সৎকর্ম ও মনোযোগ", "দান ও আবেগ", "সৎকাজ ও অজ্ঞাত", "দান ও মনোযোগ"],
        "correctIndex": 0,
    },
    ("অবিহিত", "অভিহিত"): {
        "stem": "'অবিহিত', 'অভিহিত' শব্দদ্বয়ের সমার্থক:",
        "options": ["অন্যায়, কথিত", "কথিত, অন্যায়", "জানানো, সমাধান", "সমাধান, জানানো"],
        "correctIndex": 0,
    },
    ("আবরণ", "আভরণ"): {
        "stem": "'আবরণ' যদি আচ্ছাদন হয়, তাহলে 'আভরণ' মানে কী?",
        "options": ["রম্যময়", "অলংকার", "চলন্ত", "কোনোটিই নয়"],
        "correctIndex": 1,
    },
    ("আপন", "আপণ"): {
        "stem": "'আপন' অর্থ নিজ, কিন্তু 'আপণ' অর্থ কী?",
        "options": ["পর", "কাছের", "বাসা", "দোকান"],
        "correctIndex": 3,
    },
    ("গোড়া", "গোঁড়া"): {
        "stem": "'গোড়া' ও 'গোঁড়া' শব্দের অর্থ যথাক্রমে:",
        "options": ["আদি ও অন্ত", "মূল অংশ ও রক্ষণশীল", "রক্ষণশীল ও মূল অংশ", "কোনোটিই নয়"],
        "correctIndex": 1,
    },
    ("চির", "চীর"): {
        "stem": "'চির' ও 'চীর' শব্দজোড়ের অর্থ যথাক্রমে:",
        "options": ["চূর্ণ ও নেশাগ্রস্ত", "চুরি ও স্বাভাবিক", "দীর্ঘ ও ছিন্নবস্ত্র", "ছিন্নবস্ত্র ও দীর্ঘ"],
        "correctIndex": 2,
    },
    ("নারী", "নাড়ী"): {
        "stem": "'নাড়ী' অর্থ শিরা; 'নারী' অর্থ কী?",
        "options": ["পানি", "স্ত্রীলোক", "পারি না", "খড়ের শেষাংশ"],
        "correctIndex": 1,
    },
    ("নাড়ি", "নারি"): {
        "stem": "'নাড়ি' অর্থ শিরা, 'নারি' অর্থ কী?",
        "options": ["পানি", "স্ত্রীলোক", "পারি না", "খড়ের শেষাংশ"],
        "correctIndex": 2,
    },
    ("নীর", "নীড়"): {
        "stem": "'নীর' ও 'নীড়' শব্দ যুগলের অর্থ কোনটি?",
        "options": ["পাখির বাসা ও আবাস", "আবাস ও পানি", "পানি ও পাখির বাসা", "পানি ও আবাস"],
        "correctIndex": 2,
    },
    ("পারি", "পাড়ি"): {
        "stem": "'পারি' অর্থ সমর্থ বা সক্ষম, 'পাড়ি' অর্থ কোনটি?",
        "options": ["সক্ষম হই", "পারাপার", "পারব", "আকুল"],
        "correctIndex": 1,
    },
    ("পুরুষ", "পরুষ"): {
        "stem": "'পুরুষ', 'পরুষ' শব্দযুগলের সঠিক অর্থগুচ্ছ হলো:",
        "options": ["নর, জ্যেষ্ঠ", "নর, উজ্জ্বল", "নর, বীর", "নর, কর্কশ"],
        "correctIndex": 3,
    },
    ("বঁধু", "বধূ"): {
        "stem": "'বঁধু' ও 'বধূ' শব্দজোড়টির ঠিক অর্থগুচ্ছ কোনটি?",
        "options": ["চাঁদ ও বউ", "বন্ধু ও বউ", "অস্ত্র ও বউ", "শিকারি ও বউ"],
        "correctIndex": 1,
    },
    ("শকল", "সকল"): {
        "stem": "'সকল' অর্থ সমস্ত, 'শকল' অর্থ কোনটি?",
        "options": ["কথা", "ভাত", "ঘটি", "মাছের আঁশ"],
        "correctIndex": 3,
    },
    ("সাড়া", "সারা"): {
        "stem": "'সাড়া' এবং 'সারা' শব্দ দুটির অর্থ পার্থক্যের ঠিক উদাহরণ কোনটি?",
        "options": ["সাড়াবেলা, সারাঘর", "জবাব, সমস্ত", "সারাবই, সাড়াদেশ", "সারা নেই, সাড়া দাও"],
        "correctIndex": 1,
    },
}


def primary_gloss(meaning: str) -> str:
    """Short concise gloss for combined 'A ও B' pair options."""
    if "," in meaning and len(meaning) > 18:
        return meaning.split(",")[0].strip()
    return meaning.strip()


def meaning_tokens(text: str) -> set[str]:
    cleaned = re.sub(r"[,\.\(\)ও/]", " ", text)
    return {t.strip() for t in cleaned.split() if len(t.strip()) >= 2}


def shuffle_options_deterministic(options: list[str], correct_idx: int, seed_key: str) -> tuple[list[str], int]:
    correct_opt = options[correct_idx].strip()
    distractors = [o.strip() for i, o in enumerate(options) if i != correct_idx]
    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    target_idx = digest[0] % 4
    perms = [
        (0, 1, 2),
        (0, 2, 1),
        (1, 0, 2),
        (1, 2, 0),
        (2, 0, 1),
        (2, 1, 0),
    ]
    ordered_dist = [distractors[i] for i in perms[digest[1] % 6]]
    new_options = ordered_dist[:target_idx] + [correct_opt] + ordered_dist[target_idx:]
    return new_options, target_idx


def pick_distinct_meanings(
    corpus_meanings: list[str],
    forbidden_texts: list[str],
    count: int,
    seed_key: str,
    max_len: int = 34,
) -> list[str]:
    forbidden_exact = {t.strip() for t in forbidden_texts}
    forbidden_toks = set()
    for t in forbidden_texts:
        forbidden_toks |= meaning_tokens(t)

    candidates: list[str] = []
    seen = set()
    for m in corpus_meanings:
        m_s = m.strip()
        if not m_s or len(m_s) > max_len or m_s in forbidden_exact or m_s in seen:
            continue
        toks = meaning_tokens(m_s)
        if toks & forbidden_toks:
            continue
        seen.add(m_s)
        candidates.append(m_s)

    # Deterministic step selection driven by sha256
    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    start = int.from_bytes(digest[:2], "big") % len(candidates)
    step = (digest[2] % 13) + 7
    picked: list[str] = []
    picked_toks = set(forbidden_toks)
    idx = start
    attempts = 0
    while len(picked) < count and attempts < len(candidates) * 2:
        cand = candidates[idx % len(candidates)]
        cand_toks = meaning_tokens(cand)
        if cand not in picked and not (cand_toks & picked_toks):
            picked.append(cand)
            picked_toks |= cand_toks
        idx += step
        attempts += 1

    if len(picked) < count:
        for cand in candidates:
            if cand not in picked:
                picked.append(cand)
                if len(picked) == count:
                    break
    return picked


def build_mcq(
    entry_id: str,
    idx_in_source: int,
    word_a: str,
    meaning_a: str,
    word_b: str,
    meaning_b: str,
    corpus_meanings: list[str],
) -> dict:
    key = (word_a, word_b)
    if key in PREVIOUS_EXAM_MCQS:
        raw = PREVIOUS_EXAM_MCQS[key]
        opts, c_idx = shuffle_options_deterministic(
            raw["options"], raw["correctIndex"], f"{entry_id}|{raw['stem']}"
        )
        return {
            "sentenceWithBlank": raw["stem"],
            "options": opts,
            "correctIndex": c_idx,
        }

    pattern_slot = idx_in_source % 5
    g_a = primary_gloss(meaning_a)
    g_b = primary_gloss(meaning_b)

    # Pattern A (~60%): pair order comparison ("'A' ও 'B' শব্দজোড়ের অর্থ যথাক্রমে:")
    if pattern_slot in (0, 2, 4) and g_a != g_b:
        stem = f"'{word_a}' ও '{word_b}' শব্দজোড়ের অর্থ যথাক্রমে:"
        dists = pick_distinct_meanings(
            corpus_meanings, [meaning_a, meaning_b, g_a, g_b], 2, f"{entry_id}|pair", max_len=24
        )
        d1 = primary_gloss(dists[0])
        d2 = primary_gloss(dists[1])
        raw_opts = [
            f"{g_a} ও {g_b}",
            f"{g_b} ও {g_a}",
            f"{g_a} ও {d1}",
            f"{d2} ও {g_b}",
        ]
        # Guarantee uniqueness
        if len(set(raw_opts)) == 4:
            opts, c_idx = shuffle_options_deterministic(raw_opts, 0, f"{entry_id}|{stem}")
            return {
                "sentenceWithBlank": stem,
                "options": opts,
                "correctIndex": c_idx,
            }

    # Pattern B (~40%, plus fallback if Pattern A cannot form 4 unique options): paired contrast cue
    if idx_in_source % 2 == 0:
        given_w, given_m, ask_w, ask_m = word_a, meaning_a, word_b, meaning_b
    else:
        given_w, given_m, ask_w, ask_m = word_b, meaning_b, word_a, meaning_a
    stem = f"'{given_w}' অর্থ {given_m}; '{ask_w}' অর্থ কী?"
    dists = pick_distinct_meanings(
        corpus_meanings, [meaning_a, meaning_b], 3, f"{entry_id}|cue"
    )
    raw_opts = [ask_m, dists[0], dists[1], dists[2]]
    opts, c_idx = shuffle_options_deterministic(raw_opts, 0, f"{entry_id}|{stem}")
    return {
        "sentenceWithBlank": stem,
        "options": opts,
        "correctIndex": c_idx,
    }


def main():
    all_corpus_meanings: list[str] = []
    for bucket in BUCKETS:
        for w_a, m_a, w_b, m_b in bucket["pairs"]:
            all_corpus_meanings.append(m_a)
            all_corpus_meanings.append(m_b)

    final_entries: list[dict] = []
    buckets_meta: list[dict] = []
    all_sets_meta: list[dict] = []

    global_index = 1
    global_set = 1

    for bucket in BUCKETS:
        pairs = bucket["pairs"]
        set_sizes = bucket["setSizes"]
        assert sum(set_sizes) == len(pairs), f"Bucket {bucket['bucketId']} size mismatch"

        bucket_sets: list[dict] = []
        offset = 0
        for bucket_set_idx, sz in enumerate(set_sizes, start=1):
            chunk = pairs[offset : offset + sz]
            offset += sz
            word_ids: list[str] = []
            start_idx = global_index

            for w_a, m_a, w_b, m_b in chunk:
                entry_id = f"somoccharito-{global_index:04d}"
                parts_a, parts_b = compute_diff_parts(w_a, w_b)
                mcq = build_mcq(
                    entry_id,
                    global_index,
                    w_a,
                    m_a,
                    w_b,
                    m_b,
                    all_corpus_meanings,
                )

                entry = {
                    "id": entry_id,
                    "source": "somoccharito",
                    "setNumber": global_set,
                    "indexInSource": global_index,
                    "word": f"{w_a} / {w_b}",
                    "bucketId": bucket["bucketId"],
                    "bucketSetNumber": bucket_set_idx,
                    "meaningBn": f"{m_a} · {m_b}",
                    "meaningEn": f"{w_a} ({m_a}) / {w_b} ({m_b})",
                    "synonyms": [],
                    "examples": [],
                    "confusablePair": {
                        "first": {
                            "word": w_a,
                            "parts": parts_a,
                            "meaningBn": m_a,
                        },
                        "second": {
                            "word": w_b,
                            "parts": parts_b,
                            "meaningBn": m_b,
                        },
                    },
                    "sentenceCompletion": mcq,
                }
                final_entries.append(entry)
                word_ids.append(entry_id)
                global_index += 1

            end_idx = global_index - 1
            set_meta = {
                "setNumber": global_set,
                "bucketId": bucket["bucketId"],
                "bucketSetNumber": bucket_set_idx,
                "wordCount": len(word_ids),
                "startWordIndex": start_idx,
                "endWordIndex": end_idx,
                "wordIds": word_ids,
            }
            bucket_sets.append(set_meta)
            all_sets_meta.append(set_meta)
            global_set += 1

        buckets_meta.append(
            {
                "bucketId": bucket["bucketId"],
                "displayLabel": bucket["displayLabel"],
                "shortRange": bucket["shortRange"],
                "order": bucket["order"],
                "totalWords": len(pairs),
                "totalSets": len(bucket_sets),
                "sets": bucket_sets,
            }
        )

    with open(OUT_JSON, "w", encoding="utf-8", newline="\n") as f:
        json.dump(final_entries, f, ensure_ascii=False, indent=2)
        f.write("\n")

    meta_lines = [
        "// Auto-generated by scripts/build_somoccharito_catalog.py. Do not edit by hand.",
        "",
        "export interface SomoccharitoSetMeta {",
        "  setNumber: number;",
        "  bucketId: string;",
        "  bucketSetNumber: number;",
        "  wordCount: number;",
        "  startWordIndex: number;",
        "  endWordIndex: number;",
        "  wordIds: string[];",
        "}",
        "",
        "export interface SomoccharitoBucketMeta {",
        "  bucketId: string;",
        "  displayLabel: string;",
        "  shortRange: string;",
        "  order: number;",
        "  totalWords: number;",
        "  totalSets: number;",
        "  sets: SomoccharitoSetMeta[];",
        "}",
        "",
        f"export const SOMOCCHARITO_TOTAL_WORDS = {len(final_entries)};",
        "",
        "export const SOMOCCHARITO_BUCKETS_META: SomoccharitoBucketMeta[] = "
        + json.dumps(buckets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
        "export const SOMOCCHARITO_SETS_META: SomoccharitoSetMeta[] = "
        + json.dumps(all_sets_meta, ensure_ascii=False, indent=2)
        + ";",
        "",
    ]

    with open(OUT_META, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(meta_lines))

    print(
        f"Built {len(final_entries)} somoccharito pairs across "
        f"{len(buckets_meta)} buckets and {len(all_sets_meta)} sets."
    )


if __name__ == "__main__":
    main()
