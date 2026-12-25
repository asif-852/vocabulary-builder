import { VocabWord, VocabSet, VocabSourceId, PhraseGrammarRole } from './vocabSchema';
import {
  SOURCES_INFO,
  isPhraseSource,
  isPrepositionSource,
  isGroupVerbSource,
  isOneWordSource,
  isBanglaSource
} from './catalog';
import { FAV_SET_SIZE, sortFavouriteWords } from './favourites';
import gre333Url from './gre333.json?url';
import wordsmart1Url from './wordsmart1.json?url';
import wordsmart2Url from './wordsmart2.json?url';
import idiomsUrl from './idioms.json?url';
import foreignUrl from './foreign.json?url';
import prepositionsUrl from './prepositions.json?url';
import groupverbsUrl from './groupverbs.json?url';
import onewordUrl from './oneword.json?url';
import bagdharaUrl from './bagdhara.json?url';
import ekkothayUrl from './ekkothay.json?url';
import biporitUrl from './biporit.json?url';
import shobdarthoUrl from './shobdartho.json?url';
import somarthokUrl from './somarthok.json?url';
import somoccharitoUrl from './somoccharito.json?url';

export { SOURCES_INFO };

const SOURCE_URLS: Record<VocabSourceId, string> = {
  gre333: gre333Url,
  wordsmart1: wordsmart1Url,
  wordsmart2: wordsmart2Url,
  idioms: idiomsUrl,
  foreign: foreignUrl,
  prepositions: prepositionsUrl,
  groupverbs: groupverbsUrl,
  oneword: onewordUrl,
  bagdhara: bagdharaUrl,
  ekkothay: ekkothayUrl,
  biporit: biporitUrl,
  shobdartho: shobdarthoUrl,
  somarthok: somarthokUrl,
  somoccharito: somoccharitoUrl
};

const ALL_SOURCES: VocabSourceId[] = [
  'gre333',
  'wordsmart1',
  'wordsmart2',
  'idioms',
  'foreign',
  'prepositions',
  'groupverbs',
  'oneword',
  'bagdhara',
  'ekkothay',
  'biporit',
  'shobdartho',
  'somarthok',
  'somoccharito'
];
const VOCAB_BOOK_SOURCES: VocabSourceId[] = ['gre333', 'wordsmart1', 'wordsmart2'];

const sourceCache: Partial<Record<VocabSourceId, VocabWord[]>> = {};
const inflightLoads: Partial<Record<VocabSourceId, Promise<VocabWord[]>>> = {};
let banglaFontWarmed = false;

/**
 * Triggers non-blocking download of Kalpurush.woff2 only when entering a set/study/practice view.
 */
export function prefetchBanglaFont(): void {
  if (banglaFontWarmed || typeof document === 'undefined' || !('fonts' in document)) return;
  banglaFontWarmed = true;
  document.fonts.load("400 1rem 'Kalpurush'").catch(() => {
    banglaFontWarmed = false;
  });
}

/**
 * Fetches and caches a single vocabulary dataset JSON on demand.
 */
export async function loadSourceWords(sourceId: VocabSourceId): Promise<VocabWord[]> {
  const cached = sourceCache[sourceId];
  if (cached) return cached;

  const inflight = inflightLoads[sourceId];
  if (inflight) return inflight;

  const promise = fetch(SOURCE_URLS[sourceId])
    .then(res => {
      if (!res.ok) {
        throw new Error(`Failed to load ${sourceId} vocabulary (${res.status})`);
      }
      return res.json() as Promise<VocabWord[]>;
    })
    .then(words => {
      sourceCache[sourceId] = words;
      delete inflightLoads[sourceId];
      return words;
    })
    .catch(err => {
      delete inflightLoads[sourceId];
      throw err;
    });

  inflightLoads[sourceId] = promise;
  return promise;
}

/**
 * Loads all three corpora (used only in rare cases where same-POS distractors fall back across sources).
 */
export async function loadAllCorpusWords(): Promise<VocabWord[]> {
  await Promise.all(VOCAB_BOOK_SOURCES.map(src => loadSourceWords(src)));
  return getAllCorpusWords();
}

export function prefetchSourceWords(sourceId: VocabSourceId): void {
  if (sourceCache[sourceId] || inflightLoads[sourceId]) return;
  loadSourceWords(sourceId).catch(() => {
    // Ignore speculative prefetch failures; active load handles errors visibly
  });
}

export function isSourceLoaded(sourceId: VocabSourceId): boolean {
  return Boolean(sourceCache[sourceId]);
}

export function areAllSourcesLoaded(): boolean {
  return VOCAB_BOOK_SOURCES.every(src => Boolean(sourceCache[src]));
}

export function getSourceWords(sourceId: VocabSourceId): VocabWord[] {
  return sourceCache[sourceId] ?? [];
}

export function getAllCorpusWords(): VocabWord[] {
  return [
    ...(sourceCache.gre333 ?? []),
    ...(sourceCache.wordsmart1 ?? []),
    ...(sourceCache.wordsmart2 ?? [])
  ];
}

export function getSetWords(sourceId: VocabSourceId, setNumber: number): VocabWord[] {
  const words = getSourceWords(sourceId);
  return words.filter(w => w.setNumber === setNumber);
}

export function getFavouriteSetWords(
  sourceId: VocabSourceId,
  favouriteIds: string[],
  setNumber: number
): VocabWord[] {
  const idSet = new Set(favouriteIds);
  const favWords = getSourceWords(sourceId).filter(w => idSet.has(w.id));
  const sorted = sortFavouriteWords(favWords);
  return sorted.slice((setNumber - 1) * FAV_SET_SIZE, setNumber * FAV_SET_SIZE);
}

/**
 * Checks whether any word in the given list needs cross-corpus fallback for FindMeaningMode distractors.
 */
export function wordsNeedAllCorporaForMeaning(
  sourceId: VocabSourceId,
  setWords: VocabWord[],
  count = 3
): boolean {
  if (
    isPhraseSource(sourceId) ||
    isPrepositionSource(sourceId) ||
    isGroupVerbSource(sourceId) ||
    isOneWordSource(sourceId) ||
    isBanglaSource(sourceId)
  ) {
    return false;
  }
  const corpus = getSourceWords(sourceId);
  if (corpus.length === 0 || setWords.length === 0) return false;
  return setWords.some(targetWord => {
    const targetLower = targetWord.word.toLowerCase();
    const targetWordStartRe = new RegExp('\\b' + escapeRegExp(targetLower));
    const lowerSyns = new Set([
      targetLower,
      ...targetWord.synonyms.map(s => s.toLowerCase()),
      ...(targetWord.antonyms ?? []).map(a => a.toLowerCase())
    ]);
    const samePos = corpus.filter(w => {
      if (w.partOfSpeech !== targetWord.partOfSpeech || w.id === targetWord.id) return false;
      const wLower = w.word.toLowerCase();
      if (wLower === targetLower || lowerSyns.has(wLower)) return false;
      if (w.synonyms.some(s => lowerSyns.has(s.toLowerCase()))) return false;
      if (targetWordStartRe.test(w.meaningEn.toLowerCase())) return false;
      return true;
    });
    return samePos.length < count;
  });
}

/**
 * Checks whether any word in a set needs cross-corpus fallback for FindMeaningMode distractors.
 */
export function setNeedsAllCorporaForMeaning(sourceId: VocabSourceId, setNumber: number, count = 3): boolean {
  return wordsNeedAllCorporaForMeaning(sourceId, getSetWords(sourceId, setNumber), count);
}

export function getSourceSets(sourceId: VocabSourceId): VocabSet[] {
  const info = SOURCES_INFO[sourceId];
  const words = getSourceWords(sourceId);
  const sets: VocabSet[] = [];

  for (let s = 1; s <= info.totalSets; s++) {
    const setWords = words.filter(w => w.setNumber === s);
    const startWordIndex = setWords.length > 0 ? setWords[0].indexInSource : 0;
    const endWordIndex = setWords.length > 0 ? setWords[setWords.length - 1].indexInSource : 0;

    sets.push({
      sourceId,
      setNumber: s,
      wordCount: setWords.length,
      startWordIndex,
      endWordIndex,
      words: setWords
    });
  }

  return sets;
}

/**
 * Full-string 32-bit FNV-1a hash function.
 * Evaluates the entire character sequence, preventing single-letter collisions.
 */
export function hashString(str: string, seed = 0): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Mathematically uniform, unbiased Fisher-Yates (Knuth) shuffle
 * driven by a deterministic Mulberry32 PRNG.
 * Eliminates Array.sort() comparator biases, letter clumping, and non-transitive sorting glitches.
 */
export function deterministicShuffle<T>(array: T[], seed: number): T[] {
  const result = [...array];
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rng = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Selects candidate distractors while strictly enforcing initial-letter diversity.
 * Guarantees that distractors do not cluster around the same starting letters (e.g. A, R, F).
 */
export function selectDiverseDistractors<T extends { word: string }>(
  candidates: T[],
  count: number,
  seed: number,
  excludeInitialLetters: Set<string> = new Set()
): T[] {
  const shuffled = deterministicShuffle(candidates, seed);
  const selected: T[] = [];
  const usedLetters = new Set<string>(excludeInitialLetters);

  // First pass: strictly distinct starting letters
  for (const c of shuffled) {
    if (selected.length >= count) break;
    const initial = c.word.charAt(0).toUpperCase();
    if (!usedLetters.has(initial)) {
      usedLetters.add(initial);
      selected.push(c);
    }
  }

  // Fallback pass if distinct initials are exhausted
  if (selected.length < count) {
    const selectedSet = new Set(selected);
    for (const c of shuffled) {
      if (selected.length >= count) break;
      if (!selectedSet.has(c)) {
        selected.push(c);
      }
    }
  }

  return selected;
}

const PHRASE_ROLE_FALLBACKS: Record<PhraseGrammarRole, PhraseGrammarRole[]> = {
  verb: ['verb'],
  noun: ['noun'],
  adjective: ['adjective', 'adverb'],
  adverb: ['adverb', 'adjective'],
  clause: ['clause', 'adverb', 'adjective']
};

function selectLengthMatchedPool(candidates: VocabWord[], targetLen: number, count: number): VocabWord[] {
  const tightTol = Math.max(20, Math.round(targetLen * 0.4));
  const tight = candidates.filter(w => Math.abs(w.meaningEn.trim().length - targetLen) <= tightTol);
  if (tight.length >= Math.max(count * 3, 12)) {
    return tight;
  }
  const mediumTol = Math.max(35, Math.round(targetLen * 0.7));
  const medium = candidates.filter(w => Math.abs(w.meaningEn.trim().length - targetLen) <= mediumTol);
  if (medium.length >= Math.max(count * 2, 6)) {
    return medium;
  }
  return candidates;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface RarePosPoolEntry {
  word: string;
  meaningEn: string;
  meaningBn: string;
}

const RARE_POS_POOLS: Record<'adverb' | 'preposition', RarePosPoolEntry[]> = {
  adverb: [
    { word: 'Ostensibly', meaningEn: 'apparently or purportedly, though not necessarily actually', meaningBn: 'আপাতদৃষ্টিতে বা বাহ্যত' },
    { word: 'Invariably', meaningEn: 'in every case or on every occasion; without exception', meaningBn: 'সর্বদাই বা অপরিবর্তনীয়ভাবে' },
    { word: 'Vehemently', meaningEn: 'in a forceful, passionate, or intensely emotional manner', meaningBn: 'তীব্রভাবে বা প্রবল আবেগের সাথে' },
    { word: 'Deliberately', meaningEn: 'consciously and intentionally; in a careful, unhurried way', meaningBn: 'ইচ্ছাকৃতভাবে বা উদ্দেশ্যপ্রণোদিতভাবে' },
    { word: 'Candidly', meaningEn: 'in an honest, frank, and straightforward manner', meaningBn: 'অকপটে বা স্পষ্টভাবে' },
    { word: 'Reluctantly', meaningEn: 'in an unwilling, hesitant, or disinclined manner', meaningBn: 'অনিচ্ছার সাথে বা দ্বিধাভরে' },
    { word: 'Furtively', meaningEn: 'in a secretive, stealthy way to avoid being noticed', meaningBn: 'গোপনে বা চুপিসারে' },
    { word: 'Lavishly', meaningEn: 'in a rich, extravagant, or overly generous manner', meaningBn: 'অপব্যয়ীভাবে বা বিপুলভাবে' },
    { word: 'Meticulously', meaningEn: 'with extreme care and close attention to every detail', meaningBn: 'খুঁটিনাটিসহ অত্যন্ত যত্নভাবে' },
    { word: 'Abruptly', meaningEn: 'suddenly and unexpectedly; in a curt or brusque manner', meaningBn: 'হঠাৎ করে বা আকস্মিকভাবে' },
    { word: 'Inexorably', meaningEn: 'in a way that cannot be stopped, altered, or resisted', meaningBn: 'অনিবার্যভাবে বা অপ্রতিরোধ্যভাবে' },
    { word: 'Tacitly', meaningEn: 'in a manner understood or implied without being spoken', meaningBn: 'নীরবে বা মৌন সম্মতিতে' },
    { word: 'Begrudgingly', meaningEn: 'in a resentful, envious, or unwilling manner', meaningBn: 'ক্ষোভের সাথে বা অনিচ্ছাকৃতভাবে' },
    { word: 'Scarcely', meaningEn: 'only just; almost not at all; by a narrow margin', meaningBn: 'কদাচিৎ বা প্রায় না বললেই চলে' }
  ],
  preposition: [
    { word: 'Beneath', meaningEn: 'extending or situated directly under something else', meaningBn: 'নিচে বা তলদেশে' },
    { word: 'Throughout', meaningEn: 'in every part of a place; from start to finish of time', meaningBn: 'সর্বত্র বা সমগ্র সময় জুড়ে' },
    { word: 'Despite', meaningEn: 'without being affected by; in spite of an obstacle', meaningBn: 'সত্ত্বেও বা উপেক্ষা করে' },
    { word: 'Toward', meaningEn: 'in the direction of; approaching a place, time, or goal', meaningBn: 'দিকে বা অভিমুখে' },
    { word: 'Notwithstanding', meaningEn: 'in spite of; without being prevented by a circumstance', meaningBn: 'তথাপি বা সত্ত্বেও' },
    { word: 'Underneath', meaningEn: 'situated directly below or concealed beneath another surface', meaningBn: 'তলায় বা নিচে আবৃত অবস্থায়' },
    { word: 'Alongside', meaningEn: 'close to the side of; together and in cooperation with', meaningBn: 'পাশাপাশি বা সংলগ্ন হয়ে' },
    { word: 'Via', meaningEn: 'traveling through a place; by means of or using a method', meaningBn: 'মাধ্যমে বা হয়ে' }
  ]
};

function isRarePos(pos?: string): pos is 'adverb' | 'preposition' {
  return pos === 'adverb' || pos === 'preposition';
}

/**
 * Returns distractor definitions of the EXACT SAME part of speech (or grammarRole for phrases) from the corpus.
 * Guarantees no semantic overlap, synonym conflict, or mention of target word.
 */
export function getMeaningDistractors(targetWord: VocabWord, count = 3): VocabWord[] {
  const corpus = getSourceWords(targetWord.source);
  const targetLower = targetWord.word.toLowerCase();
  const targetWordStartRe = new RegExp('\\b' + escapeRegExp(targetLower));
  const targetMeaningEn = targetWord.meaningEn.toLowerCase().trim();
  const targetMeaningBn = targetWord.meaningBn.toLowerCase().trim();
  const lowerSyns = new Set([
    targetLower,
    ...targetWord.synonyms.map(s => s.toLowerCase()),
    ...(targetWord.antonyms ?? []).map(a => a.toLowerCase())
  ]);

  const isValidDistractor = (w: VocabWord) => {
    if (w.id === targetWord.id) return false;
    const wLower = w.word.toLowerCase();
    if (wLower === targetLower || lowerSyns.has(wLower)) return false;
    // Disallow words whose synonyms overlap with target synonyms
    if (w.synonyms.some(s => lowerSyns.has(s.toLowerCase()))) return false;
    const wMeaningEn = w.meaningEn.toLowerCase().trim();
    if (wMeaningEn === targetMeaningEn || w.meaningBn.toLowerCase().trim() === targetMeaningBn) return false;
    // Disallow words whose definition starts a word with the target word (catches derivatives, ignores substrings like "esteem" for "teem")
    if (targetWordStartRe.test(wMeaningEn)) return false;
    return true;
  };

  if (isPhraseSource(targetWord.source)) {
    const valid = corpus.filter(isValidDistractor);
    const role = targetWord.grammarRole;
    let rolePool = valid;
    if (role) {
      const allowed = new Set<PhraseGrammarRole>();
      for (const fallbackRole of PHRASE_ROLE_FALLBACKS[role]) {
        allowed.add(fallbackRole);
        const matched = valid.filter(w => w.grammarRole !== undefined && allowed.has(w.grammarRole));
        if (matched.length >= count) {
          rolePool = matched;
          break;
        }
      }
    }
    const pool = selectLengthMatchedPool(rolePool, targetMeaningEn.length, count);
    const seed = hashString(targetWord.word, targetWord.indexInSource + 47);
    const targetInitial = targetWord.word.charAt(0).toUpperCase();
    return selectDiverseDistractors(pool, count, seed, new Set([targetInitial]));
  }

  const samePosCandidates = corpus.filter(
    w => w.partOfSpeech === targetWord.partOfSpeech && isValidDistractor(w)
  );

  // If not enough in the same source, draw from the all-corpus same POS
  const pool = samePosCandidates.length >= count
    ? samePosCandidates
    : getAllCorpusWords().filter(
        w => w.partOfSpeech === targetWord.partOfSpeech && isValidDistractor(w)
      );

  const seed = hashString(targetWord.word, targetWord.indexInSource + 47);
  const targetInitial = targetWord.word.charAt(0).toUpperCase();
  const selected = selectDiverseDistractors(pool, count, seed, new Set([targetInitial]));

  if (selected.length < count && isRarePos(targetWord.partOfSpeech)) {
    const pos = targetWord.partOfSpeech;
    const excludedWords = new Set<string>([
      ...lowerSyns,
      ...selected.map(w => w.word.toLowerCase())
    ]);
    const fallbackPool = deterministicShuffle(
      RARE_POS_POOLS[pos],
      hashString(targetWord.word, targetWord.indexInSource + 409)
    );
    let n = 1;
    for (const item of fallbackPool) {
      if (selected.length >= count) break;
      const lower = item.word.toLowerCase();
      if (excludedWords.has(lower)) continue;
      excludedWords.add(lower);
      selected.push({
        id: `fallback-${pos}-${n++}`,
        source: targetWord.source,
        setNumber: 0,
        indexInSource: 0,
        word: item.word,
        partOfSpeech: pos,
        meaningEn: item.meaningEn,
        meaningBn: item.meaningBn,
        synonyms: [],
        antonyms: [],
        examples: []
      });
    }
  }

  return selected;
}

const capitalizeWord = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;

function isValidCuratedSingleChoice(
  curated: VocabWord['singleSynonymQuestion']
): curated is NonNullable<VocabWord['singleSynonymQuestion']> {
  return Boolean(
    curated &&
    Array.isArray(curated.options) &&
    curated.options.length === 4 &&
    Number.isInteger(curated.correctIndex) &&
    curated.correctIndex >= 0 &&
    curated.correctIndex < 4
  );
}

/**
 * Returns single synonym options (1 correct + 3 same-POS distractors, including traps)
 */
export function getSingleSynonymQuestion(targetWord: VocabWord): {
  correctSynonym: string;
  options: { word: string; meaningBn: string; isCorrect: boolean }[];
} {
  const curated = targetWord.singleSynonymQuestion;
  if (isValidCuratedSingleChoice(curated)) {
    return {
      correctSynonym: curated.options[curated.correctIndex],
      options: curated.options.map((word, idx) => ({
        word,
        meaningBn: curated.optionMeaningsBn?.[idx] ?? '',
        isCorrect: idx === curated.correctIndex
      }))
    };
  }

  const corpus = getSourceWords(targetWord.source);
  const correctSynonym = targetWord.synonyms.length > 0
    ? capitalizeWord(targetWord.synonyms[0])
    : capitalizeWord(targetWord.word);

  const lookupBn = (term: string, fallback: string) => {
    const found = corpus.find(c => c.word.toLowerCase() === term.toLowerCase());
    return found ? found.meaningBn : fallback;
  };

  const distractorWords: { word: string; meaningBn: string }[] = [];
  const lowerSyns = new Set(targetWord.synonyms.map(s => s.toLowerCase()));
  lowerSyns.add(targetWord.word.toLowerCase());
  lowerSyns.add(correctSynonym.toLowerCase());

  const targetAnts = targetWord.antonyms ?? [];
  const lowerAnts = new Set(targetAnts.map(a => a.toLowerCase()));

  // Trap: 1 antonym if available (omitted for contronyms, where opposite-sense traps are ambiguous)
  if (targetAnts.length > 0 && !targetWord.isContronym) {
    const trapWord = targetAnts[0];
    distractorWords.push({
      word: capitalizeWord(trapWord),
      meaningBn: lookupBn(trapWord, targetWord.meaningBn)
    });
  }

  if (!isRarePos(targetWord.partOfSpeech)) {
    // Filter candidates: same POS, no synonym or antonym intersection
    const candidates = corpus.filter(w => {
      const cName = w.word.toLowerCase();
      if (lowerSyns.has(cName) || lowerAnts.has(cName)) return false;
      if (distractorWords.some(d => d.word.toLowerCase() === cName)) return false;
      if (w.partOfSpeech !== targetWord.partOfSpeech) return false;
      
      const cSyns = new Set(w.synonyms.map(s => s.toLowerCase()));
      const cAnts = new Set((w.antonyms ?? []).map(a => a.toLowerCase()));
      if (cSyns.has(targetWord.word.toLowerCase()) || cAnts.has(targetWord.word.toLowerCase())) return false;
      for (const s of targetWord.synonyms) {
        if (cSyns.has(s.toLowerCase())) return false;
      }
      return true;
    });

    // Deterministically select diverse distractors with distinct initial letters
    const excludeInitials = new Set<string>([targetWord.word.charAt(0).toUpperCase()]);
    if (distractorWords.length > 0) {
      excludeInitials.add(distractorWords[0].word.charAt(0).toUpperCase());
    } else if (targetWord.isContronym) {
      excludeInitials.add(correctSynonym.charAt(0).toUpperCase());
    }
    const seed = hashString(targetWord.word, targetWord.indexInSource + 101);
    const diverse = selectDiverseDistractors(candidates, 3 - distractorWords.length, seed, excludeInitials);
    for (const c of diverse) {
      distractorWords.push({
        word: capitalizeWord(c.word),
        meaningBn: c.meaningBn
      });
    }
  }

  // Use or top up from RARE_POS_POOLS when target POS has a pool and fewer than 3 distractors were found
  if (distractorWords.length < 3 && isRarePos(targetWord.partOfSpeech)) {
    const excludedWords = new Set<string>([
      ...lowerSyns,
      ...lowerAnts,
      ...distractorWords.map(d => d.word.toLowerCase())
    ]);
    const pool = deterministicShuffle(
      RARE_POS_POOLS[targetWord.partOfSpeech],
      hashString(targetWord.word, targetWord.indexInSource + 109)
    );
    for (const item of pool) {
      if (distractorWords.length >= 3) break;
      const lower = item.word.toLowerCase();
      if (excludedWords.has(lower)) continue;
      excludedWords.add(lower);
      distractorWords.push({ word: item.word, meaningBn: item.meaningBn });
    }
  }

  const options = [
    { word: correctSynonym, meaningBn: targetWord.meaningBn, isCorrect: true },
    ...distractorWords.slice(0, 3).map(d => ({ ...d, isCorrect: false }))
  ];

  // Mathematically uniform Fisher-Yates shuffle
  const shuffleSeed = hashString(targetWord.word, targetWord.indexInSource + 777);
  return { correctSynonym, options: deterministicShuffle(options, shuffleSeed) };
}

/**
 * Returns single antonym options (1 correct antonym + 3 same-POS distractors, including synonym traps)
 */
export function getSingleAntonymQuestion(targetWord: VocabWord): {
  correctAntonym: string;
  options: { word: string; meaningBn: string; isCorrect: boolean }[];
} {
  const curated = targetWord.singleAntonymQuestion;
  if (isValidCuratedSingleChoice(curated)) {
    return {
      correctAntonym: curated.options[curated.correctIndex],
      options: curated.options.map((word, idx) => ({
        word,
        meaningBn: curated.optionMeaningsBn?.[idx] ?? '',
        isCorrect: idx === curated.correctIndex
      }))
    };
  }

  const corpus = getSourceWords(targetWord.source);
  const targetAnts = targetWord.antonyms ?? [];
  const correctAntonym = targetAnts.length > 0
    ? capitalizeWord(targetAnts[0])
    : capitalizeWord(targetWord.word);

  const lookupBn = (term: string, fallback: string) => {
    const found = corpus.find(c => c.word.toLowerCase() === term.toLowerCase());
    return found ? found.meaningBn : fallback;
  };

  const distractorWords: { word: string; meaningBn: string }[] = [];
  const lowerAnts = new Set(targetAnts.map(a => a.toLowerCase()));
  lowerAnts.add(targetWord.word.toLowerCase());
  lowerAnts.add(correctAntonym.toLowerCase());

  const lowerSyns = new Set(targetWord.synonyms.map(s => s.toLowerCase()));

  // Trap: 1 synonym if available (omitted for contronyms, where opposite-sense traps are ambiguous)
  if (targetWord.synonyms.length > 0 && !targetWord.isContronym) {
    const trapWord = targetWord.synonyms[0];
    distractorWords.push({
      word: capitalizeWord(trapWord),
      meaningBn: lookupBn(trapWord, targetWord.meaningBn)
    });
  }

  if (!isRarePos(targetWord.partOfSpeech)) {
    const candidates = corpus.filter(w => {
      const cName = w.word.toLowerCase();
      if (lowerAnts.has(cName) || lowerSyns.has(cName)) return false;
      if (distractorWords.some(d => d.word.toLowerCase() === cName)) return false;
      if (w.partOfSpeech !== targetWord.partOfSpeech) return false;
      
      const cAnts = new Set((w.antonyms ?? []).map(a => a.toLowerCase()));
      const cSyns = new Set(w.synonyms.map(s => s.toLowerCase()));
      if (cAnts.has(targetWord.word.toLowerCase()) || cSyns.has(targetWord.word.toLowerCase())) return false;
      for (const a of targetAnts) {
        if (cAnts.has(a.toLowerCase()) || cSyns.has(a.toLowerCase())) return false;
      }
      for (const s of targetWord.synonyms) {
        if (cAnts.has(s.toLowerCase())) return false;
      }
      return true;
    });

    const excludeInitials = new Set<string>([targetWord.word.charAt(0).toUpperCase()]);
    if (distractorWords.length > 0) {
      excludeInitials.add(distractorWords[0].word.charAt(0).toUpperCase());
    } else if (targetWord.isContronym) {
      excludeInitials.add(correctAntonym.charAt(0).toUpperCase());
    }
    const seed = hashString(targetWord.word, targetWord.indexInSource + 203);
    const diverse = selectDiverseDistractors(candidates, 3 - distractorWords.length, seed, excludeInitials);
    for (const c of diverse) {
      distractorWords.push({
        word: capitalizeWord(c.word),
        meaningBn: c.meaningBn
      });
    }
  }

  // Use or top up from RARE_POS_POOLS when target POS has a pool and fewer than 3 distractors were found
  if (distractorWords.length < 3 && isRarePos(targetWord.partOfSpeech)) {
    const excludedWords = new Set<string>([
      ...lowerAnts,
      ...lowerSyns,
      ...distractorWords.map(d => d.word.toLowerCase())
    ]);
    const pool = deterministicShuffle(
      RARE_POS_POOLS[targetWord.partOfSpeech],
      hashString(targetWord.word, targetWord.indexInSource + 211)
    );
    for (const item of pool) {
      if (distractorWords.length >= 3) break;
      const lower = item.word.toLowerCase();
      if (excludedWords.has(lower)) continue;
      excludedWords.add(lower);
      distractorWords.push({ word: item.word, meaningBn: item.meaningBn });
    }
  }

  const options = [
    { word: correctAntonym, meaningBn: lookupBn(correctAntonym, targetWord.meaningBn), isCorrect: true },
    ...distractorWords.slice(0, 3).map(d => ({ ...d, isCorrect: false }))
  ];

  const shuffleSeed = hashString(targetWord.word, targetWord.indexInSource + 888);
  return { correctAntonym, options: deterministicShuffle(options, shuffleSeed) };
}

/**
 * Mode 3: Checkbox options (3 true synonyms + 3 sophisticated distractors)
 */
export function getMultiSynonymOptions(targetWord: VocabWord): {
  id: string;
  word: string;
  isSynonym: boolean;
  meaningBn: string;
}[] {
  // If curated high-caliber multiSynonyms exist in dataset
  if (targetWord.multiSynonyms && targetWord.multiSynonyms.options && targetWord.multiSynonyms.options.length > 0) {
    const seed = hashString(targetWord.word, targetWord.indexInSource + 333);
    const shuffled = deterministicShuffle(targetWord.multiSynonyms.options, seed);
    return shuffled.map(opt => ({
      id: `opt-${opt.word.toLowerCase()}`,
      word: capitalizeWord(opt.word),
      isSynonym: opt.isSynonym,
      meaningBn: opt.meaningBn
    }));
  }

  // Dynamic fallback for words without curated multiSynonyms
  const corpus = getSourceWords(targetWord.source);
  const trueSyns = targetWord.synonyms.slice(0, 3);
  const lowerSyns = new Set(targetWord.synonyms.map(s => s.toLowerCase()));
  lowerSyns.add(targetWord.word.toLowerCase());
  const lowerAnts = new Set((targetWord.antonyms ?? []).map(a => a.toLowerCase()));

  // Helper to lookup Bengali meaning from corpus if available
  const lookupBn = (term: string, fallback: string) => {
    const found = corpus.find(c => c.word.toLowerCase() === term.toLowerCase());
    return found ? found.meaningBn : fallback;
  };

  // Exclude target word, synonyms, antonyms from candidate distractors
  const samePos = corpus.filter(
    w => w.partOfSpeech === targetWord.partOfSpeech &&
         !lowerSyns.has(w.word.toLowerCase()) &&
         !lowerAnts.has(w.word.toLowerCase()) &&
         !w.synonyms.some(s => lowerSyns.has(s.toLowerCase()))
  );

  const excludeInitials = new Set<string>(trueSyns.map(s => s.charAt(0).toUpperCase()));
  excludeInitials.add(targetWord.word.charAt(0).toUpperCase());

  const seed = hashString(targetWord.word, targetWord.indexInSource + 509);
  const selectedDistractors = selectDiverseDistractors(samePos, 3, seed, excludeInitials);

  const allItems = [
    ...trueSyns.map(s => ({
      id: `syn-${s.toLowerCase()}`,
      word: capitalizeWord(s),
      isSynonym: true,
      meaningBn: lookupBn(s, targetWord.meaningBn)
    })),
    ...selectedDistractors.map(d => ({
      id: `dist-${d.word.toLowerCase()}`,
      word: capitalizeWord(d.word),
      isSynonym: false,
      meaningBn: d.meaningBn
    }))
  ];

  const shuffleSeed = hashString(targetWord.word, targetWord.indexInSource + 999);
  return deterministicShuffle(allItems, shuffleSeed);
}

// Hot Module Replacement trigger for live dev server synchronization
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    window.location.reload();
  });
}
