#!/usr/bin/env python3
"""Validate and apply hand-curated F1 (Single Synonym & Single Antonym) patches.

Modes:
  1. --validate-patch <patch.json> [--extra-patch-dir <dir>]
     Validates a single curator patch file against all 3 vocab corpora
     (src/data/{gre333,wordsmart1,wordsmart2}.json) and optional peer patches.

  2. --apply [--source gre333|wordsmart1|wordsmart2|all] --patch-dir <dir>
     Loads all approved patches for target source(s), verifies 100% coverage,
     re-validates every entry, deterministically balances correctIndex across
     0..3 per set and per library via SHA-256, and writes singleSynonymQuestion
     and singleAntonymQuestion onto each entry while preserving exact field
     order, indentation, line endings, and trailing-newline absence.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "src" / "data"
CORE_SOURCES = ("gre333", "wordsmart1", "wordsmart2")

PATCH_FILENAME_RE = re.compile(r"^(gre333|wordsmart1|wordsmart2)_sets_(\d+)_(\d+)\.json$")
ALLOWED_ENTRY_PATCH_KEYS = {"word", "partOfSpeech", "singleSynonym", "singleAntonym"}
ALLOWED_MODE_PATCH_KEYS = {"correct", "distractors", "hasOppositeTrap"}

# Sensible common dual-POS words to suppress noisy POS-mismatch warnings against single-POS corpus headwords
DUAL_POS_ALLOWLIST = {
    "abstract", "abuse", "accent", "access", "account", "act", "address", "adult", "advance",
    "affront", "aggregate", "alert", "ally", "alternate", "amateur", "anchor", "anger", "appeal",
    "approach", "approximate", "arch", "archive", "array", "arrest", "assault", "attempt", "award",
    "back", "balance", "ban", "bank", "bar", "bare", "bark", "base", "bear", "beat", "benefit",
    "better", "bias", "bid", "blame", "blank", "blast", "blend", "blind", "blink", "block", "bloom",
    "blot", "blow", "blunt", "blush", "boast", "bolt", "bond", "boost", "border", "bore", "bounce",
    "bound", "bow", "brace", "branch", "brand", "brave", "breach", "break", "breed", "bribe",
    "bridge", "brief", "broadcast", "brook", "brush", "buffer", "bully", "burden", "burn", "burst",
    "bypass", "cache", "calm", "campaign", "capture", "care", "cast", "catalog", "catalogue", "cause",
    "caution", "censure", "chain", "challenge", "champion", "chance", "change", "channel", "chant",
    "charge", "charm", "chart", "chase", "check", "cheer", "cherish", "chief", "chill", "chip",
    "choke", "chronicle", "circle", "claim", "clamp", "clash", "clasp", "classic", "clear", "cloak",
    "clog", "close", "cloud", "club", "clutter", "coach", "coast", "coat", "code", "coil", "collapse",
    "collect", "color", "combat", "comfort", "command", "comment", "commission", "compact", "complex",
    "compound", "compromise", "concern", "concrete", "conduct", "conflict", "console", "construct",
    "contact", "content", "contest", "contract", "contrast", "control", "converse", "convert",
    "convict", "cool", "copy", "core", "corner", "correct", "corrupt", "cost", "counsel", "count",
    "counter", "course", "court", "cover", "crack", "craft", "cramp", "crash", "crave", "credit",
    "creep", "crest", "cripple", "cross", "crowd", "crown", "crumble", "crush", "cue", "cull", "curb",
    "cure", "curl", "current", "curse", "curve", "cushion", "cut", "cycle", "dam", "damage", "damp",
    "dare", "dash", "date", "dawn", "dazzle", "deal", "debate", "decay", "decline", "decree",
    "default", "defect", "defer", "delay", "delegate", "deliberate", "delight", "demand", "demo",
    "deposit", "desert", "design", "desire", "despair", "detail", "detour", "diffuse", "digest",
    "dignify", "dim", "dip", "direct", "discharge", "discipline", "discount", "discourse", "disdain",
    "disgrace", "disguise", "disgust", "dislike", "dismay", "dispatch", "display", "dispute",
    "disrespect", "dissent", "distress", "distrust", "dive", "dock", "document", "dodge", "double",
    "doubt", "draft", "drag", "drain", "drape", "draw", "dread", "dream", "drench", "dress", "drift",
    "drill", "drink", "drive", "drop", "dull", "dump", "dupe", "duplicate", "dust", "dwarf", "dye",
    "ease", "echo", "eclipse", "edge", "effect", "elaborate", "empty", "encore", "end", "endeavor",
    "engineer", "envy", "equal", "escape", "escort", "essay", "esteem", "estimate", "etch", "evil",
    "exact", "excess", "exchange", "excuse", "exempt", "exile", "exit", "export", "express", "extract",
    "extreme", "fabricate", "face", "fade", "fail", "fair", "fake", "fall", "fancy", "fast", "fat",
    "fatigue", "fault", "favor", "fear", "feast", "feature", "feed", "feign", "fence", "ferment",
    "fetter", "feud", "field", "fight", "figure", "file", "fill", "filter", "final", "finance", "fine",
    "finish", "fire", "firm", "fit", "fix", "flag", "flank", "flap", "flare", "flash", "flat",
    "flatten", "flavor", "flaw", "fledgling", "flicker", "flight", "flinch", "fling", "float", "flock",
    "flood", "flourish", "flow", "flurry", "flush", "focus", "foil", "fold", "fool", "force", "forfeit",
    "forge", "fork", "form", "format", "foster", "foul", "frame", "frank", "fray", "free", "freeze",
    "frequent", "fret", "fright", "front", "frown", "fruit", "fuel", "fume", "function", "fund",
    "funnel", "fuse", "fuss", "gag", "gain", "gall", "gamble", "garb", "garnish", "gasp", "gauge",
    "gaze", "gear", "general", "gesture", "giant", "gift", "gird", "glare", "gleam", "glide",
    "glimpse", "glint", "gloat", "glory", "gloss", "glow", "glue", "gnaw", "goad", "gossip", "gouge",
    "grace", "grade", "graft", "grant", "grasp", "grate", "grave", "graze", "greet", "grieve", "grill",
    "grimace", "grin", "grind", "grip", "gripe", "grit", "groove", "grope", "ground", "group",
    "grovel", "grudge", "grumble", "grunt", "guard", "guess", "guide", "guise", "gulf", "gulp", "gush",
    "gust", "gut", "hack", "hail", "halt", "hammer", "hamper", "hand", "handle", "hang", "harbor",
    "harm", "harness", "harp", "harrow", "harvest", "haste", "hatch", "hate", "haul", "haunt", "havoc",
    "hazard", "head", "heal", "heap", "heat", "heave", "hedge", "heed", "help", "hem", "herald",
    "herd", "hide", "highlight", "hike", "hinge", "hint", "hire", "hiss", "hit", "hitch", "hoard",
    "hoax", "hobble", "hoist", "hold", "hollow", "home", "hone", "honor", "hook", "hop", "hope",
    "host", "hound", "house", "hover", "howl", "huddle", "hug", "hull", "hum", "humble", "humor",
    "hunch", "hunt", "hurl", "hurry", "hurt", "hush", "hustle", "ideal", "idle", "idol", "impact",
    "implant", "import", "imprint", "incense", "incline", "increase", "index", "individual", "infant",
    "influence", "initial", "inlet", "input", "insert", "insult", "interest", "interior", "intern",
    "interview", "intimate", "invalid", "iron", "issue", "itch", "jab", "jam", "jar", "jaunt", "jeer",
    "jerk", "jest", "jilt", "jolt", "jostle", "journey", "joy", "judge", "juggle", "jump", "junk",
    "juvenile", "keen", "key", "kick", "kind", "kiss", "knot", "label", "labor", "lace", "lack",
    "lag", "lame", "lament", "lampoon", "lance", "land", "lap", "lapse", "lash", "last", "latch",
    "lather", "laugh", "launch", "lavish", "lead", "leak", "lean", "leap", "lease", "lecture", "leer",
    "legend", "level", "lever", "levy", "libel", "license", "lick", "lie", "lift", "light", "like",
    "limit", "limp", "line", "linger", "link", "list", "litter", "load", "loan", "lock", "lodge",
    "log", "long", "look", "loom", "loop", "loose", "loot", "lord", "lounge", "love", "low", "lower",
    "lull", "lumber", "lump", "lunge", "lurch", "lure", "lurk", "lust", "mail", "main", "major",
    "make", "manifest", "manoeuvre", "maneuver", "manure", "map", "mar", "march", "mark", "market",
    "marshal", "marvel", "mask", "mass", "master", "match", "mate", "matter", "mature", "maul", "mean",
    "measure", "meddle", "meet", "mellow", "melt", "mentor", "merit", "mesh", "mess", "middle", "milk",
    "mill", "mime", "mimic", "mind", "mine", "minor", "mint", "mirror", "miss", "mist", "mistrust",
    "misuse", "moan", "mob", "mock", "model", "moderate", "mold", "mollify", "monitor", "moor", "mop",
    "moral", "mound", "mount", "mourn", "move", "muddle", "muffle", "mug", "mull", "mumble", "murder",
    "murmur", "muse", "muster", "mute", "mutiny", "muzzle", "nag", "nail", "name", "nap", "narrow",
    "native", "near", "need", "negative", "neglect", "nest", "net", "neutral", "nibble", "nick",
    "nickname", "nip", "noble", "nod", "noise", "nose", "notch", "note", "notice", "novel", "nudge",
    "number", "numb", "nurse", "nurture", "object", "obscure", "offer", "office", "offset", "oil",
    "open", "oppose", "order", "origin", "ornament", "oust", "outcast", "outline", "output", "outrage",
    "overflow", "overhaul", "overlap", "overload", "overlook", "override", "overrun", "overturn",
    "own", "pace", "pack", "package", "pad", "paddle", "page", "pain", "paint", "pair", "pale",
    "pall", "palm", "pamper", "pan", "panic", "pant", "parade", "parallel", "parcel", "pardon",
    "pare", "parody", "parole", "parry", "part", "pass", "paste", "pat", "patch", "patent", "patrol",
    "pattern", "pause", "pawn", "pay", "peak", "peel", "peep", "peer", "pelt", "pen", "penalize",
    "perch", "perfect", "peril", "permit", "pervert", "pet", "petition", "pick", "picture", "piece",
    "pile", "pillage", "pilot", "pin", "pinch", "pine", "pipe", "pique", "pit", "pitch", "pity",
    "place", "plague", "plain", "plan", "plane", "plant", "plaster", "plate", "play", "plea", "pledge",
    "plod", "plot", "plow", "pluck", "plug", "plumb", "plump", "plunder", "plunge", "poach", "pocket",
    "point", "poise", "poison", "poke", "polar", "polish", "poll", "pool", "pop", "pore", "port",
    "pose", "position", "positive", "post", "posture", "pot", "pouch", "pound", "pour", "pout", "power",
    "practice", "praise", "prank", "prattle", "preach", "prefix", "premise", "present", "preserve",
    "press", "pressure", "prey", "price", "prick", "pride", "prime", "print", "private", "prize",
    "probe", "process", "proclaim", "produce", "profile", "profit", "progress", "project", "promise",
    "prompt", "prong", "proof", "prop", "prospect", "protest", "prune", "pry", "public", "puff", "pull",
    "pulse", "pump", "punch", "puncture", "purchase", "pure", "purge", "purpose", "purse", "push",
    "puzzle", "quack", "quail", "quake", "qualify", "quarrel", "quarter", "quash", "quaver", "quest",
    "question", "queue", "quick", "quiet", "quip", "quirk", "quiz", "quote", "race", "rack", "raft",
    "rage", "raid", "rail", "rain", "raise", "rake", "rally", "ram", "ramble", "ramp", "range", "rank",
    "ransom", "rant", "rap", "rat", "rate", "ration", "rattle", "ravage", "rave", "reach", "read",
    "ready", "rear", "reason", "rebel", "rebuff", "rebuke", "rebut", "recall", "recap", "recess",
    "reckon", "recoil", "record", "recount", "recruit", "redress", "reel", "refine", "reform", "refuge",
    "refund", "refuse", "regard", "register", "regret", "reign", "rein", "reject", "relapse", "relay",
    "release", "relish", "remark", "remedy", "remit", "remorse", "render", "rent", "repair", "repeal",
    "repeat", "replace", "reply", "report", "repose", "repress", "reprieve", "reprimand", "reproach",
    "reprove", "request", "rescue", "research", "reserve", "resign", "resist", "resolve", "resort",
    "respect", "rest", "result", "resume", "retail", "retainer", "retort", "retreat", "return",
    "reveal", "revel", "revenge", "revere", "reverse", "revert", "review", "revile", "revolt", "reward",
    "rhyme", "rib", "riddle", "ride", "ridge", "ridicule", "riff", "rift", "rig", "right", "rim",
    "ring", "rinse", "riot", "rip", "ripple", "rise", "risk", "rival", "roam", "roar", "roast", "rock",
    "roll", "romp", "roof", "room", "roost", "root", "rope", "rot", "rough", "round", "rouse", "rout",
    "route", "rove", "row", "rub", "ruffle", "ruin", "rule", "rumble", "rumor", "run", "rupture",
    "rush", "rust", "rustle", "sabotage", "sack", "sacrifice", "sad", "saddle", "safe", "sag", "sail",
    "saint", "salad", "salt", "salute", "salvage", "sample", "sanction", "sand", "sap", "sash", "sate",
    "savage", "save", "savor", "saw", "scale", "scamp", "scan", "scar", "scare", "scarf", "scatter",
    "scent", "schedule", "scheme", "school", "scoff", "scold", "scoop", "scope", "scorch", "score",
    "scorn", "scour", "scourge", "scout", "scowl", "scrap", "scrape", "scratch", "scrawl", "scream",
    "screech", "screen", "screw", "scribble", "script", "scroll", "scrub", "scuff", "scuffle", "scurry",
    "seal", "search", "season", "seat", "second", "secret", "secure", "seed", "seek", "seep", "seize",
    "sense", "sentence", "separate", "serve", "service", "set", "settle", "sew", "shade", "shadow",
    "shaft", "shake", "sham", "shame", "shape", "share", "sharp", "shatter", "shave", "shear", "shed",
    "shell", "shelter", "shield", "shift", "shimmer", "shine", "ship", "shirk", "shiver", "shock",
    "shop", "shore", "short", "shot", "shoulder", "shout", "shove", "show", "shower", "shred", "shrewd",
    "shriek", "shrill", "shrink", "shroud", "shrug", "shudder", "shuffle", "shun", "shut", "shy",
    "sick", "side", "sidle", "siege", "sift", "sigh", "sight", "sign", "signal", "silence", "simmer",
    "sin", "single", "sink", "sip", "sire", "size", "sketch", "skew", "skid", "skim", "skin", "skip",
    "skirmish", "skirt", "skulk", "slack", "slam", "slander", "slant", "slap", "slash", "slate",
    "slaughter", "slave", "slay", "sleep", "slick", "slide", "slight", "sling", "slink", "slip", "slit",
    "slope", "slouch", "slough", "slow", "slug", "slump", "slur", "smack", "smart", "smash", "smear",
    "smell", "smile", "smirk", "smite", "smoke", "smooth", "smother", "smudge", "snag", "snake", "snap",
    "snare", "snarl", "snatch", "sneak", "sneer", "sniff", "snip", "snipe", "snitch", "snort", "snow",
    "snub", "snuff", "snug", "soak", "soar", "sob", "sober", "soil", "sojourn", "solace", "solder",
    "solid", "solo", "soothe", "sore", "sort", "sound", "sour", "source", "sow", "space", "span",
    "spank", "spare", "spark", "spasm", "spawn", "spear", "speed", "spell", "spend", "spice", "spike",
    "spill", "spin", "spiral", "spirit", "spit", "spite", "splash", "splice", "splint", "split",
    "spoil", "sponge", "sponsor", "spoof", "sport", "spot", "spout", "sprain", "sprawl", "spray",
    "spread", "spring", "sprinkle", "sprint", "sprout", "spruce", "spur", "spurn", "spurt", "spy",
    "squall", "square", "squash", "squat", "squeak", "squeal", "squeeze", "squint", "stab", "stack",
    "staff", "stage", "stagger", "stain", "stake", "stalk", "stall", "stamp", "stand", "staple", "star",
    "stare", "start", "startle", "starve", "state", "station", "stay", "steady", "steal", "steam",
    "steel", "steep", "steer", "stem", "step", "stern", "stick", "stiff", "stifle", "still", "sting",
    "stint", "stir", "stitch", "stock", "stomp", "stone", "stoop", "stop", "store", "storm", "story",
    "stout", "stow", "strain", "strand", "strap", "stray", "streak", "stream", "stress", "stretch",
    "stride", "strike", "string", "strip", "stripe", "strive", "stroke", "stroll", "structure",
    "struggle", "strut", "stub", "study", "stuff", "stumble", "stump", "stun", "stunt", "style",
    "subject", "subsidize", "substitute", "subtle", "suit", "sulk", "sum", "summit", "summon", "sunder",
    "super", "supply", "support", "surf", "surface", "surge", "surmise", "surprise", "surrender",
    "survey", "suspect", "swab", "swallow", "swamp", "swap", "swarm", "swat", "swathe", "sway", "swear",
    "sweat", "sweep", "sweet", "swell", "swerve", "swift", "swill", "swim", "swing", "swipe", "swirl",
    "switch", "swoon", "swoop", "symbol", "tack", "tackle", "tag", "tail", "taint", "take", "talk",
    "tally", "tame", "tamper", "tan", "tangle", "tank", "tap", "taper", "tar", "target", "tarnish",
    "task", "taste", "tatter", "tattle", "taunt", "tax", "team", "tear", "tease", "temper", "tend",
    "tender", "tense", "term", "test", "tether", "thank", "thaw", "thin", "thirst", "thorn", "thought",
    "thrash", "thread", "threat", "thrill", "thrive", "throb", "throng", "throttle", "throw", "thrust",
    "thud", "thump", "thunder", "thwart", "tick", "ticket", "tide", "tie", "tight", "till", "tilt",
    "time", "tinge", "tinker", "tinkle", "tint", "tip", "tire", "title", "toast", "toddle", "toggle",
    "toil", "toll", "tone", "top", "topple", "torch", "torment", "torture", "toss", "total", "totter",
    "touch", "tour", "tout", "tow", "tower", "toy", "trace", "track", "trade", "trail", "train",
    "tramp", "trample", "transfer", "trap", "trash", "travel", "trawl", "tread", "treasure", "treat",
    "trek", "tremble", "trench", "trend", "trick", "trickle", "trifle", "trigger", "trim", "trip",
    "triumph", "troll", "troop", "trot", "trouble", "trounce", "truce", "trudge", "trump", "trust",
    "try", "tuck", "tug", "tumble", "tune", "turn", "tutor", "twine", "twinge", "twist", "twitch",
    "type", "upgrade", "upheaval", "upset", "urge", "use", "usher", "utter", "vacuum", "value",
    "vamp", "vanguard", "varnish", "vault", "veer", "veil", "vein", "vend", "vent", "venture", "verge",
    "vest", "veteran", "veto", "view", "violate", "visit", "voice", "void", "volley", "volunteer",
    "vouch", "vow", "wade", "waft", "wag", "wage", "wager", "wail", "wait", "wake", "walk", "wall",
    "wallow", "waltz", "wander", "wane", "want", "ward", "warm", "warn", "warp", "wash", "waste",
    "watch", "water", "wave", "waver", "wax", "weak", "wean", "wear", "weather", "weave", "web", "wed",
    "wedge", "weed", "weep", "weigh", "welcome", "weld", "well", "wet", "whack", "whimper", "whine",
    "whip", "whirl", "whisk", "whisper", "whistle", "whittle", "wick", "wide", "wield", "will", "wilt",
    "win", "wince", "wind", "wing", "wink", "wipe", "wire", "wish", "withdraw", "wither", "witness",
    "wobble", "wonder", "woo", "word", "work", "worry", "worship", "worst", "wound", "wrangle", "wrap",
    "wreak", "wreathe", "wreck", "wrench", "wrest", "wrestle", "wriggle", "wring", "wrinkle", "write",
    "wrong", "yank", "yawn", "yearn", "yell", "yelp", "yield", "yoke", "zeal",
}


class CorpusIndex:
    """POS-aware cross-corpus synonym/antonym/headword index."""

    def __init__(self, sources: dict[str, list[dict[str, Any]]]) -> None:
        self.sources = sources
        self.entries_by_id: dict[str, dict[str, Any]] = {}
        self.global_headwords: set[str] = set()
        self.source_headwords: dict[str, set[str]] = {s: set() for s in CORE_SOURCES}
        self.headword_pos: dict[str, set[str]] = defaultdict(set)
        self.headword_ids_by_pos: dict[tuple[str, str], list[str]] = defaultdict(list)

        # Forward maps: (headword_lower, pos) -> set of terms
        self.fwd_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.fwd_multi_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.fwd_ants: dict[tuple[str, str], set[str]] = defaultdict(set)

        # Reverse maps (excluding isContronym entries so contronyms do not pollute other entries)
        self.rev_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.rev_multi_syns: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.rev_ants: dict[tuple[str, str], set[str]] = defaultdict(set)

        # Provenance maps for clean error messages: (term_a, pos, term_b) -> list[str]
        self.syn_prov: dict[tuple[str, str, str], list[str]] = defaultdict(list)
        self.ant_prov: dict[tuple[str, str, str], list[str]] = defaultdict(list)

        for src, entries in sources.items():
            for e in entries:
                eid = e["id"]
                wl = e["word"].lower().strip()
                pos = e["partOfSpeech"].lower().strip()
                is_contra = bool(e.get("isContronym"))
                self.entries_by_id[eid] = e
                self.global_headwords.add(wl)
                self.source_headwords[src].add(wl)
                self.headword_pos[wl].add(pos)
                self.headword_ids_by_pos[(wl, pos)].append(eid)

                key = (wl, pos)
                for s in e.get("synonyms", []):
                    sl = s.lower().strip()
                    if not sl:
                        continue
                    self.fwd_syns[key].add(sl)
                    self.syn_prov[(wl, pos, sl)].append(f"{eid}.synonyms")
                    if not is_contra:
                        self.rev_syns[(sl, pos)].add(wl)
                        self.syn_prov[(sl, pos, wl)].append(f"{eid}.word<-synonyms")

                ms = e.get("multiSynonyms")
                if isinstance(ms, dict) and isinstance(ms.get("options"), list):
                    for opt in ms["options"]:
                        if isinstance(opt, dict) and opt.get("isSynonym") is True:
                            ol = str(opt.get("word", "")).lower().strip()
                            if not ol:
                                continue
                            self.fwd_multi_syns[key].add(ol)
                            self.syn_prov[(wl, pos, ol)].append(f"{eid}.multiSynonyms")
                            if not is_contra:
                                self.rev_multi_syns[(ol, pos)].add(wl)
                                self.syn_prov[(ol, pos, wl)].append(f"{eid}.word<-multiSynonyms")

                for a in e.get("antonyms", []):
                    al = a.lower().strip()
                    if not al:
                        continue
                    self.fwd_ants[key].add(al)
                    self.ant_prov[(wl, pos, al)].append(f"{eid}.antonyms")
                    if not is_contra:
                        self.rev_ants[(al, pos)].add(wl)
                        self.ant_prov[(al, pos, wl)].append(f"{eid}.word<-antonyms")

    def same_pos_synonyms(self, wl: str, pos: str) -> set[str]:
        wl = wl.lower().strip()
        pos = pos.lower().strip()
        key = (wl, pos)
        out = self.fwd_syns[key] | self.fwd_multi_syns[key] | self.rev_syns[key] | self.rev_multi_syns[key]
        out.discard(wl)
        return out

    def same_pos_antonyms(self, wl: str, pos: str) -> set[str]:
        wl = wl.lower().strip()
        pos = pos.lower().strip()
        key = (wl, pos)
        out = self.fwd_ants[key] | self.rev_ants[key]
        out.discard(wl)
        return out

    def describe_syn(self, wl: str, pos: str, term: str) -> str:
        prov = self.syn_prov.get((wl.lower().strip(), pos.lower().strip(), term.lower().strip()), [])
        return ", ".join(sorted(set(prov))) if prov else "same-POS synonym graph"

    def describe_ant(self, wl: str, pos: str, term: str) -> str:
        prov = self.ant_prov.get((wl.lower().strip(), pos.lower().strip(), term.lower().strip()), [])
        return ", ".join(sorted(set(prov))) if prov else "same-POS antonym graph"


def load_corpora() -> tuple[dict[str, list[dict[str, Any]]], dict[str, tuple[str, bool]]]:
    """Load the 3 core vocab JSON files and record their newline format & trailing NL flag."""
    sources: dict[str, list[dict[str, Any]]] = {}
    formats: dict[str, tuple[str, bool]] = {}
    for src in CORE_SOURCES:
        path = DATA_DIR / f"{src}.json"
        raw = path.read_bytes()
        newline = "\r\n" if b"\r\n" in raw else "\n"
        has_trailing_nl = raw.endswith(b"\n")
        sources[src] = json.loads(raw.decode("utf-8"))
        formats[src] = (newline, has_trailing_nl)
    return sources, formats


def check_option_hygiene(opt: Any, label: str, errors: list[str]) -> str | None:
    """Validate option string hygiene. Returns stripped string on success, or None if invalid."""
    if not isinstance(opt, str):
        errors.append(f"{label}: option must be a string, got {type(opt).__name__}")
        return None
    if not opt:
        errors.append(f"{label}: option is empty")
        return None
    if opt != opt.strip():
        errors.append(f"{label}: option has leading/trailing whitespace: {opt!r}")
    if "  " in opt:
        errors.append(f"{label}: option has consecutive double spaces: {opt!r}")
    if "\u2014" in opt:
        errors.append(f"{label}: option contains em dash (U+2014): {opt!r}")
    if not opt.isascii():
        errors.append(f"{label}: option contains non-ASCII characters: {opt!r}")
    s = opt.strip()
    if s and not s[0].isupper():
        errors.append(f"{label}: option is not Title-Cased (must start with uppercase): {opt!r}")
    if s and len(s) >= 2 and s.isupper():
        errors.append(f"{label}: option must not be ALL-CAPS: {opt!r}")
    if s and not re.fullmatch(r"[A-Za-z][A-Za-z'\-]*(?: [A-Za-z][A-Za-z'\-]*)*", s):
        errors.append(f"{label}: option contains disallowed characters: {opt!r}")
    return s


def validate_patch_data(
    patch_data: Any,
    patch_label: str,
    corpus: CorpusIndex,
    *,
    expected_source: str | None = None,
    expected_ids: set[str] | None = None,
    extra_patches: dict[str, dict[str, Any]] | None = None,
) -> tuple[list[str], list[str], dict[str, Any]]:
    """Validate a F1 patch dict. Returns (errors, warnings, stats)."""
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
            errors.append(f"{patch_label}: missing {len(missing)} expected IDs: {missing[:15]}{'...' if len(missing) > 15 else ''}")
        if extra:
            errors.append(f"{patch_label}: unexpected {len(extra)} extra IDs: {extra[:15]}{'...' if len(extra) > 15 else ''}")

    sources_seen: set[str] = set()
    trap_counts = {"syn": 0, "ant": 0}
    non_contra_count = 0
    same_initial_counts = {"syn": 0, "ant": 0}
    distractor_slots = {"syn": 0, "ant": 0}
    corr_in_global = {"syn": 0, "ant": 0}
    corr_in_same_src = {"syn": 0, "ant": 0}
    dist_in_global = {"syn": 0, "ant": 0}
    dist_in_same_src = {"syn": 0, "ant": 0}
    entry_count = {"syn": 0, "ant": 0}
    dist_freq: dict[str, Counter[str]] = {"syn": Counter(), "ant": Counter()}
    dist_freq_entries: dict[str, dict[str, list[str]]] = {
        "syn": defaultdict(list),
        "ant": defaultdict(list),
    }

    # Build quick lookup from peer patches for cross-library consistency warnings
    peer_by_word_pos: dict[tuple[str, str], list[tuple[str, dict[str, Any]]]] = defaultdict(list)
    if extra_patches:
        for pid, pval in extra_patches.items():
            if pid in patch_ids or pid not in corpus.entries_by_id or not isinstance(pval, dict):
                continue
            pe = corpus.entries_by_id[pid]
            peer_by_word_pos[(pe["word"].lower().strip(), pe["partOfSpeech"].lower().strip())].append((pid, pval))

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
            errors.append(f"{eid}: partOfSpeech mismatch: patch={item.get('partOfSpeech')!r} vs canonical={entry['partOfSpeech']!r}")

        entry_syns_lower = {s.lower().strip() for s in entry.get("synonyms", [])}
        entry_ants_lower = {a.lower().strip() for a in entry.get("antonyms", [])}
        corp_syns = corpus.same_pos_synonyms(wl, epos)
        corp_ants = corpus.same_pos_antonyms(wl, epos)

        mode_specs = (
            ("syn", "singleSynonym", entry_syns_lower, corp_syns, corp_ants, "synonym", "antonym"),
            ("ant", "singleAntonym", entry_ants_lower, corp_ants, corp_syns, "antonym", "synonym"),
        )

        for short_m, mode_key, allowed_correct, same_pool, opp_pool, same_label, opp_label in mode_specs:
            mobj = item.get(mode_key)
            if not isinstance(mobj, dict):
                errors.append(f"{eid}.{mode_key}: must be a JSON object")
                continue
            mkeys = set(mobj.keys())
            m_miss = ALLOWED_MODE_PATCH_KEYS - mkeys
            m_extra = mkeys - ALLOWED_MODE_PATCH_KEYS
            if m_miss:
                errors.append(f"{eid}.{mode_key}: missing keys {sorted(m_miss)}")
            if m_extra:
                errors.append(f"{eid}.{mode_key}: unexpected extra keys {sorted(m_extra)}")

            corr_raw = mobj.get("correct")
            dists_raw = mobj.get("distractors")
            has_trap = mobj.get("hasOppositeTrap")

            if not isinstance(has_trap, bool):
                errors.append(f"{eid}.{mode_key}.hasOppositeTrap: must be boolean, got {type(has_trap).__name__}")
                continue

            corr = check_option_hygiene(corr_raw, f"{eid}.{mode_key}.correct", errors)
            if corr is not None:
                cl = corr.lower()
                if cl == wl:
                    errors.append(f"{eid}.{mode_key}.correct: equals headword {eword!r}")
                if cl not in allowed_correct:
                    errors.append(
                        f"{eid}.{mode_key}.correct: {corr!r} is not in entry.{same_label}s {sorted(allowed_correct)}"
                    )
                entry_count[short_m] += 1
                if cl in corpus.global_headwords:
                    corr_in_global[short_m] += 1
                if cl in corpus.source_headwords[src]:
                    corr_in_same_src[short_m] += 1
                if cl in corpus.headword_pos and epos not in corpus.headword_pos[cl] and cl not in DUAL_POS_ALLOWLIST:
                    warnings.append(
                        f"{eid}.{mode_key}.correct ({eword}, {epos}): {corr!r} is headword with POS {sorted(corpus.headword_pos[cl])}"
                    )

            if not isinstance(dists_raw, list):
                errors.append(f"{eid}.{mode_key}.distractors: must be a list of 3 strings")
                continue
            if len(dists_raw) != 3:
                errors.append(f"{eid}.{mode_key}.distractors: expected exactly 3 distractors, got {len(dists_raw)}")

            cleaned_dists: list[str] = []
            seen_opts: set[str] = set()
            if corr is not None:
                seen_opts.add(corr.lower())

            opp_hits: list[str] = []
            for di, draw in enumerate(dists_raw):
                d = check_option_hygiene(draw, f"{eid}.{mode_key}.distractors[{di}]", errors)
                if d is None:
                    continue
                cleaned_dists.append(d)
                dl = d.lower()
                if dl == wl:
                    errors.append(f"{eid}.{mode_key}.distractors[{di}]: equals headword {eword!r}")
                if dl in seen_opts:
                    errors.append(f"{eid}.{mode_key}.distractors[{di}]: duplicate option {d!r} within question")
                seen_opts.add(dl)

                # Frequency & metrics
                distractor_slots[short_m] += 1
                if d[0].upper() == eword[0].upper():
                    same_initial_counts[short_m] += 1
                if dl in corpus.global_headwords:
                    dist_in_global[short_m] += 1
                if dl in corpus.source_headwords[src]:
                    dist_in_same_src[short_m] += 1
                dist_freq[short_m][dl] += 1
                dist_freq_entries[short_m][dl].append(eid)

                # POS mismatch warning
                if dl in corpus.headword_pos and epos not in corpus.headword_pos[dl] and dl not in DUAL_POS_ALLOWLIST:
                    warnings.append(
                        f"{eid}.{mode_key}.distractors[{di}] ({eword}, {epos}): {d!r} is corpus headword with POS {sorted(corpus.headword_pos[dl])}"
                    )

                # Cross-corpus same-POS collision check
                if dl in same_pool:
                    prov = corpus.describe_syn(wl, epos, dl) if short_m == "syn" else corpus.describe_ant(wl, epos, dl)
                    errors.append(
                        f"{eid}.{mode_key} ({eword}, {epos}): distractor {d!r} collides with same-POS {same_label} ({prov})"
                    )
                elif dl in opp_pool:
                    opp_hits.append(d)

            # Opposite-sense trap & flag rules
            if is_contra:
                if opp_hits:
                    prov_str = "; ".join(
                        f"{h} ({corpus.describe_ant(wl, epos, h) if short_m == 'syn' else corpus.describe_syn(wl, epos, h)})"
                        for h in opp_hits
                    )
                    errors.append(
                        f"{eid}.{mode_key} ({eword}, {epos}) [CONTRONYM]: opposite-sense trap forbidden on contronym! Found: {prov_str}"
                    )
                if has_trap:
                    errors.append(f"{eid}.{mode_key} ({eword}, {epos}) [CONTRONYM]: hasOppositeTrap must be false on contronym")
            else:
                if len(opp_hits) > 1:
                    prov_str = "; ".join(
                        f"{h} ({corpus.describe_ant(wl, epos, h) if short_m == 'syn' else corpus.describe_syn(wl, epos, h)})"
                        for h in opp_hits
                    )
                    errors.append(
                        f"{eid}.{mode_key} ({eword}, {epos}): found {len(opp_hits)} opposite-sense traps (max 1 allowed): {prov_str}"
                    )
                elif has_trap and len(opp_hits) == 0:
                    errors.append(
                        f"{eid}.{mode_key} ({eword}, {epos}): hasOppositeTrap=true but no distractor matches entry.{opp_label}s or same-POS corpus {opp_label} list"
                    )
                elif (not has_trap) and len(opp_hits) > 0:
                    prov_str = "; ".join(
                        f"{h} ({corpus.describe_ant(wl, epos, h) if short_m == 'syn' else corpus.describe_syn(wl, epos, h)})"
                        for h in opp_hits
                    )
                    errors.append(
                        f"{eid}.{mode_key} ({eword}, {epos}): hasOppositeTrap=false but opposite-sense term(s) slipped in: {prov_str}"
                    )
                if has_trap and len(opp_hits) == 1:
                    trap_counts[short_m] += 1

            # Check peer patches for same (word, pos) consistency notes
            peers = peer_by_word_pos.get((wl, epos), [])
            for pid, pval in peers:
                pm = pval.get(mode_key)
                if isinstance(pm, dict):
                    peer_corr = str(pm.get("correct", "")).lower().strip()
                    if peer_corr and any(d.lower() == peer_corr for d in cleaned_dists):
                        errors.append(
                            f"{eid}.{mode_key} ({eword}, {epos}): distractor matches peer {pid}.{mode_key}.correct ({peer_corr!r})"
                        )

    if len(sources_seen) > 1 and expected_source is None and expected_ids is None:
        errors.append(f"{patch_label}: patch mixes multiple sources: {sorted(sources_seen)}")

    # Batch-level warnings & metrics
    syn_trap_pct = (trap_counts["syn"] * 100.0 / non_contra_count) if non_contra_count else 0.0
    ant_trap_pct = (trap_counts["ant"] * 100.0 / non_contra_count) if non_contra_count else 0.0
    syn_si_pct = (same_initial_counts["syn"] * 100.0 / distractor_slots["syn"]) if distractor_slots["syn"] else 0.0
    ant_si_pct = (same_initial_counts["ant"] * 100.0 / distractor_slots["ant"]) if distractor_slots["ant"] else 0.0
    total_si = same_initial_counts["syn"] + same_initial_counts["ant"]
    total_slots = distractor_slots["syn"] + distractor_slots["ant"]
    comb_si_pct = (total_si * 100.0 / total_slots) if total_slots else 0.0

    corr_syn_g_pct = (corr_in_global["syn"] * 100.0 / entry_count["syn"]) if entry_count["syn"] else 0.0
    dist_syn_g_pct = (dist_in_global["syn"] * 100.0 / distractor_slots["syn"]) if distractor_slots["syn"] else 0.0
    corr_ant_g_pct = (corr_in_global["ant"] * 100.0 / entry_count["ant"]) if entry_count["ant"] else 0.0
    dist_ant_g_pct = (dist_in_global["ant"] * 100.0 / distractor_slots["ant"]) if distractor_slots["ant"] else 0.0

    corr_syn_s_pct = (corr_in_same_src["syn"] * 100.0 / entry_count["syn"]) if entry_count["syn"] else 0.0
    dist_syn_s_pct = (dist_in_same_src["syn"] * 100.0 / distractor_slots["syn"]) if distractor_slots["syn"] else 0.0
    corr_ant_s_pct = (corr_in_same_src["ant"] * 100.0 / entry_count["ant"]) if entry_count["ant"] else 0.0
    dist_ant_s_pct = (dist_in_same_src["ant"] * 100.0 / distractor_slots["ant"]) if distractor_slots["ant"] else 0.0

    if non_contra_count >= 10:
        if not (30.0 <= syn_trap_pct <= 50.0):
            warnings.append(f"Single Syn trap rate {syn_trap_pct:.1f}% ({trap_counts['syn']}/{non_contra_count}) outside target 30%-50%")
        if not (30.0 <= ant_trap_pct <= 50.0):
            warnings.append(f"Single Ant trap rate {ant_trap_pct:.1f}% ({trap_counts['ant']}/{non_contra_count}) outside target 30%-50%")

    if total_slots > 0 and total_si == 0:
        warnings.append("Same-initial distractor rate is 0.0% (target ~8%-15%)")
    elif total_slots >= 60 and (comb_si_pct < 5.0 or comb_si_pct > 20.0):
        warnings.append(f"Same-initial distractor rate {comb_si_pct:.1f}% ({total_si}/{total_slots}) outside ~8%-15% band")

    if entry_count["syn"] >= 10 and abs(corr_syn_g_pct - dist_syn_g_pct) > 25.0:
        warnings.append(
            f"Register gap (3-corpus headword %): Single Syn correct={corr_syn_g_pct:.1f}% vs distractors={dist_syn_g_pct:.1f}%"
        )
    if entry_count["ant"] >= 10 and abs(corr_ant_g_pct - dist_ant_g_pct) > 25.0:
        warnings.append(
            f"Register gap (3-corpus headword %): Single Ant correct={corr_ant_g_pct:.1f}% vs distractors={dist_ant_g_pct:.1f}%"
        )

    repeated: dict[str, list[tuple[str, int]]] = {}
    for short_m, label in (("syn", "Single Syn"), ("ant", "Single Ant")):
        over = [(w, c) for w, c in dist_freq[short_m].most_common() if c > 2]
        repeated[short_m] = over
        if over:
            sample = ", ".join(f"{w}({c}: {','.join(dist_freq_entries[short_m][w][:4])})" for w, c in over[:10])
            warnings.append(f"{label}: {len(over)} distractor(s) appear >2 times: {sample}")

    stats = {
        "entries": len(patch_data),
        "nonContronymEntries": non_contra_count,
        "synTrap": f"{trap_counts['syn']}/{non_contra_count} ({syn_trap_pct:.1f}%)",
        "antTrap": f"{trap_counts['ant']}/{non_contra_count} ({ant_trap_pct:.1f}%)",
        "sameInitialSyn": f"{same_initial_counts['syn']}/{distractor_slots['syn']} ({syn_si_pct:.1f}%)",
        "sameInitialAnt": f"{same_initial_counts['ant']}/{distractor_slots['ant']} ({ant_si_pct:.1f}%)",
        "sameInitialCombined": f"{total_si}/{total_slots} ({comb_si_pct:.1f}%)",
        "registerSynGlobal": f"correct={corr_syn_g_pct:.1f}% vs dist={dist_syn_g_pct:.1f}%",
        "registerSynSameLib": f"correct={corr_syn_s_pct:.1f}% vs dist={dist_syn_s_pct:.1f}%",
        "registerAntGlobal": f"correct={corr_ant_g_pct:.1f}% vs dist={dist_ant_g_pct:.1f}%",
        "registerAntSameLib": f"correct={corr_ant_s_pct:.1f}% vs dist={dist_ant_s_pct:.1f}%",
        "topRepeatedSyn": dist_freq["syn"].most_common(8),
        "topRepeatedAnt": dist_freq["ant"].most_common(8),
        "overusedSynCount": len(repeated["syn"]),
        "overusedAntCount": len(repeated["ant"]),
    }
    return errors, warnings, stats


def infer_expected_range(patch_path: Path, corpus: CorpusIndex) -> tuple[str | None, set[str] | None]:
    m = PATCH_FILENAME_RE.match(patch_path.name)
    if not m:
        return None, None
    src = m.group(1)
    s_start = int(m.group(2))
    s_end = int(m.group(3))
    expected_ids = {
        e["id"] for e in corpus.sources[src] if s_start <= e["setNumber"] <= s_end
    }
    return src, expected_ids


def load_extra_patches(extra_dir: Path, skip_path: Path | None = None) -> dict[str, dict[str, Any]]:
    merged: dict[str, dict[str, Any]] = {}
    if not extra_dir.exists() or not extra_dir.is_dir():
        return merged
    skip_resolved = skip_path.resolve() if skip_path else None
    for p in sorted(extra_dir.glob("*.json")):
        if skip_resolved and p.resolve() == skip_resolved:
            continue
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        if isinstance(data, dict):
            for k, v in data.items():
                if isinstance(k, str) and isinstance(v, dict):
                    merged[k] = v
    return merged


def print_validation_summary(label: str, errors: list[str], warnings: list[str], stats: dict[str, Any]) -> None:
    print(f"=== F1 Validation: {label} ===")
    if stats:
        print(f"  Entries: {stats['entries']} (non-contronym: {stats['nonContronymEntries']})")
        print(f"  Trap rates:       Single Syn = {stats['synTrap']} | Single Ant = {stats['antTrap']}")
        print(f"  Same-initial:     Syn = {stats['sameInitialSyn']} | Ant = {stats['sameInitialAnt']} | Combined = {stats['sameInitialCombined']}")
        print(f"  Register (Syn):   3-corpus [{stats['registerSynGlobal']}] | same-lib [{stats['registerSynSameLib']}]")
        print(f"  Register (Ant):   3-corpus [{stats['registerAntGlobal']}] | same-lib [{stats['registerAntSameLib']}]")
        print(f"  Top dist (Syn):   {', '.join(f'{w}({c})' for w, c in stats['topRepeatedSyn'])}")
        print(f"  Top dist (Ant):   {', '.join(f'{w}({c})' for w, c in stats['topRepeatedAnt'])}")
    print(f"  Errors: {len(errors)} | Warnings: {len(warnings)}")
    if errors:
        print("  --- ERRORS ---")
        for err in errors:
            print(f"  [ERR] {err}")
    if warnings:
        print("  --- WARNINGS ---")
        for wrn in warnings:
            print(f"  [WRN] {wrn}")


def assign_balanced_indices(source_id: str, entries: list[dict[str, Any]], mode_key: str) -> dict[str, int]:
    """Deterministically assign correctIndex in 0..3 balanced per set and within +-1 across library."""
    by_set: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for e in entries:
        by_set[e["setNumber"]].append(e)

    # Deterministic base permutation of [0,1,2,3] for cycling set remainders so library stays within +-1
    base_perm = sorted(
        [0, 1, 2, 3],
        key=lambda i: hashlib.sha256(f"{source_id}:rem_cycle:{mode_key}:{i}".encode("utf-8")).hexdigest(),
    )
    rem_pos = 0
    assigned: dict[str, int] = {}

    for set_num in sorted(by_set.keys()):
        set_entries = by_set[set_num]
        n = len(set_entries)
        quota = [0, 1, 2, 3] * (n // 4)
        rem = n % 4
        if rem > 0:
            rem_choices = [base_perm[(rem_pos + k) % 4] for k in range(rem)]
            rem_pos += rem
            rem_choices.sort(
                key=lambda i: hashlib.sha256(
                    f"{source_id}:set{set_num}:{mode_key}:rem:{i}".encode("utf-8")
                ).hexdigest()
            )
            quota.extend(rem_choices)
        ordered = sorted(
            set_entries,
            key=lambda e: hashlib.sha256(f"{e['id']}:{mode_key}:slot".encode("utf-8")).hexdigest(),
        )
        for e, idx in zip(ordered, quota):
            assigned[e["id"]] = idx

    return assigned


def build_question_obj(eid: str, mode_key: str, mobj: dict[str, Any], correct_index: int) -> dict[str, Any]:
    correct = mobj["correct"]
    distractors = list(mobj["distractors"])
    sorted_dists = sorted(
        distractors,
        key=lambda d: hashlib.sha256(f"{eid}:{mode_key}:opt:{d.lower()}".encode("utf-8")).hexdigest(),
    )
    options = sorted_dists[:correct_index] + [correct] + sorted_dists[correct_index:]
    return {
        "options": options,
        "correctIndex": correct_index,
    }


def apply_sources(target_sources: list[str], patch_dir: Path) -> int:
    if not patch_dir.exists() or not patch_dir.is_dir():
        print(f"[ERR] Patch directory does not exist: {patch_dir}")
        return 1

    sources, formats = load_corpora()
    corpus = CorpusIndex(sources)

    # Load all patches in patch_dir so cross-library peer checks work cleanly
    all_patches_by_source: dict[str, dict[str, dict[str, Any]]] = {s: {} for s in CORE_SOURCES}
    global_extra: dict[str, dict[str, Any]] = {}
    duplicate_id_errors: list[str] = []

    for p in sorted(patch_dir.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[ERR] Failed to parse {p.name}: {exc}")
            return 1
        if not isinstance(data, dict):
            print(f"[ERR] {p.name}: root JSON must be an object")
            return 1
        for eid, val in data.items():
            if eid not in corpus.entries_by_id:
                duplicate_id_errors.append(f"{p.name}: unknown id {eid}")
                continue
            src = corpus.entries_by_id[eid]["source"]
            if eid in all_patches_by_source[src]:
                duplicate_id_errors.append(f"{p.name}: duplicate id {eid} already provided by another patch")
            else:
                all_patches_by_source[src][eid] = val
                global_extra[eid] = val

    if duplicate_id_errors:
        for err in duplicate_id_errors:
            print(f"[ERR] {err}")
        return 1

    # Validate every target source before modifying ANY file
    validated_patches: dict[str, dict[str, dict[str, Any]]] = {}
    any_error = False
    for src in target_sources:
        expected_ids = {e["id"] for e in sources[src]}
        merged = all_patches_by_source[src]
        errors, warnings, stats = validate_patch_data(
            merged,
            f"{src} (merged from {patch_dir.name})",
            corpus,
            expected_source=src,
            expected_ids=expected_ids,
            extra_patches=global_extra,
        )
        print_validation_summary(f"{src} [pre-apply]", errors, warnings, stats)
        if errors:
            any_error = True
        else:
            validated_patches[src] = merged

    if any_error:
        print("[ABORT] Validation failed; no dataset files were modified.")
        return 1

    # Apply deterministically preserving exact existing field order, indent, line endings, and trailing-NL absence
    for src in target_sources:
        entries = sources[src]
        merged = validated_patches[src]
        syn_indices = assign_balanced_indices(src, entries, "singleSynonym")
        ant_indices = assign_balanced_indices(src, entries, "singleAntonym")

        syn_dist = Counter()
        ant_dist = Counter()
        updated_entries: list[dict[str, Any]] = []
        for e in entries:
            eid = e["id"]
            pitem = merged[eid]
            syn_q = build_question_obj(eid, "singleSynonym", pitem["singleSynonym"], syn_indices[eid])
            ant_q = build_question_obj(eid, "singleAntonym", pitem["singleAntonym"], ant_indices[eid])
            syn_dist[syn_indices[eid]] += 1
            ant_dist[ant_indices[eid]] += 1

            # Rebuild dict preserving original field order and appending curated fields at the end
            new_e = {k: v for k, v in e.items() if k not in ("singleSynonymQuestion", "singleAntonymQuestion")}
            new_e["singleSynonymQuestion"] = syn_q
            new_e["singleAntonymQuestion"] = ant_q
            updated_entries.append(new_e)

        newline, has_trailing_nl = formats[src]
        serialized = json.dumps(updated_entries, ensure_ascii=False, indent=2)
        if newline == "\r\n":
            serialized = serialized.replace("\n", "\r\n")
        if has_trailing_nl:
            serialized += newline

        out_path = DATA_DIR / f"{src}.json"
        out_path.write_bytes(serialized.encode("utf-8"))

        syn_counts = {i: syn_dist[i] for i in range(4)}
        ant_counts = {i: ant_dist[i] for i in range(4)}
        print(
            f"[APPLIED] {out_path.relative_to(REPO_ROOT)} ({len(updated_entries)} entries, "
            f"eol={'CRLF' if newline == chr(13) + chr(10) else 'LF'}, trailing_nl={has_trailing_nl})"
        )
        print(f"  singleSynonymQuestion correctIndex: {syn_counts} (spread={max(syn_counts.values()) - min(syn_counts.values())})")
        print(f"  singleAntonymQuestion correctIndex: {ant_counts} (spread={max(ant_counts.values()) - min(ant_counts.values())})")

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate and apply F1 Single Syn/Ant hand-curated patches.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--validate-patch", type=Path, help="Validate a single patch JSON file.")
    group.add_argument("--apply", action="store_true", help="Apply approved patches from --patch-dir onto src/data JSON files.")
    parser.add_argument("--extra-patch-dir", type=Path, default=None, help="Directory of peer approved patches for cross-library checks.")
    parser.add_argument("--source", choices=[*CORE_SOURCES, "all"], default="all", help="Target source(s) for --apply.")
    parser.add_argument("--patch-dir", type=Path, default=None, help="Directory containing approved patch JSON files for --apply.")
    args = parser.parse_args()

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
        corpus = CorpusIndex(sources)
        expected_source, expected_ids = infer_expected_range(patch_path, corpus)
        extra_patches = load_extra_patches(args.extra_patch_dir, skip_path=patch_path) if args.extra_patch_dir else None
        errors, warnings, stats = validate_patch_data(
            patch_data,
            patch_path.name,
            corpus,
            expected_source=expected_source,
            expected_ids=expected_ids,
            extra_patches=extra_patches,
        )
        print_validation_summary(patch_path.name, errors, warnings, stats)
        return 1 if errors else 0

    if args.patch_dir is None:
        print("[ERR] --apply requires --patch-dir <dir>")
        return 1
    targets = list(CORE_SOURCES) if args.source == "all" else [args.source]
    return apply_sources(targets, args.patch_dir)


if __name__ == "__main__":
    sys.exit(main())
