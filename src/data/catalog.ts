import {
  BanglaSectionId,
  IdiomTier,
  PracticeModeId,
  SentenceCompletionQuestion,
  VocabSourceId,
  VocabWord
} from './vocabSchema';
import {
  FOREIGN_SETS_META,
  FOREIGN_TOTAL_WORDS,
  ForeignSetMeta,
  IDIOMS_LETTERS_META,
  IDIOMS_READY_WORDS,
  IDIOMS_SETS_META,
  IdiomLetterMeta,
  IdiomSetMeta
} from './idiomsMeta';
import {
  PREPOSITIONS_LETTERS_META,
  PREPOSITIONS_SETS_META,
  PREPOSITIONS_TOTAL_WORDS,
  PrepositionLetterMeta,
  PrepositionSetMeta
} from './prepositionsMeta';
import {
  GROUPVERBS_LETTERS_META,
  GROUPVERBS_SETS_META,
  GROUPVERBS_TOTAL_WORDS,
  GroupVerbLetterMeta,
  GroupVerbSetMeta
} from './groupVerbsMeta';
import {
  ONEWORD_GENRES_META,
  ONEWORD_SETS_META,
  ONEWORD_TOTAL_WORDS,
  OneWordGenreMeta,
  OneWordSetMeta
} from './oneWordMeta';
import {
  SOMOCCHARITO_BUCKETS_META,
  SOMOCCHARITO_SETS_META,
  SOMOCCHARITO_TOTAL_WORDS,
  SomoccharitoBucketMeta,
  SomoccharitoSetMeta
} from './somoccharitoMeta';
import {
  SHOBDARTHO_BUCKETS_META,
  SHOBDARTHO_SETS_META,
  SHOBDARTHO_TOTAL_WORDS,
  ShobdarthoBucketMeta,
  ShobdarthoSetMeta
} from './shobdarthoMeta';
import {
  BIPORIT_BUCKETS_META,
  BIPORIT_SETS_META,
  BIPORIT_TOTAL_WORDS,
  BiporitBucketMeta,
  BiporitSetMeta
} from './biporitMeta';
import {
  SOMARTHOK_BUCKETS_META,
  SOMARTHOK_SETS_META,
  SOMARTHOK_TOTAL_WORDS,
  SomarthokBucketMeta,
  SomarthokSetMeta
} from './somarthokMeta';
import {
  EKKOTHAY_BUCKETS_META,
  EKKOTHAY_SETS_META,
  EKKOTHAY_TOTAL_WORDS,
  EkkothayBucketMeta,
  EkkothaySetMeta
} from './ekkothayMeta';
import {
  BAGDHARA_BUCKETS_META,
  BAGDHARA_SETS_META,
  BAGDHARA_TOTAL_WORDS,
  BagdharaBucketMeta,
  BagdharaSetMeta
} from './bagdharaMeta';

export interface SourceInfo {
  id: VocabSourceId;
  title: string;
  shortTitle: string;
  totalWords: number;
  totalSets: number;
  wordsPerSet: number;
  lastSetWords: number;
  description: string;
}

export interface VocabSetMeta {
  sourceId: VocabSourceId;
  setNumber: number;
  wordCount: number;
  startWordIndex: number;
  endWordIndex: number;
}

export const SIDEBAR_SECTIONS: { label: string; sources: VocabSourceId[] }[] = [
  { label: 'Word Libraries', sources: ['gre333', 'wordsmart1', 'wordsmart2'] },
  { label: 'Expressions & Usage', sources: ['idioms', 'prepositions', 'groupverbs', 'oneword'] }
];

export interface BanglaSidebarItem {
  id: BanglaSectionId;
  titleBn: string;
  ready: boolean;
  sourceId?: VocabSourceId;
}

export const BANGLA_SIDEBAR_ITEMS: BanglaSidebarItem[] = [
  { id: 'bagdhara', titleBn: 'বাগধারা', ready: true, sourceId: 'bagdhara' },
  { id: 'ekkothay', titleBn: 'এক কথায় প্রকাশ', ready: true, sourceId: 'ekkothay' },
  { id: 'somarthok', titleBn: 'সমার্থক শব্দ', ready: true, sourceId: 'somarthok' },
  { id: 'biporit', titleBn: 'বিপরীত শব্দ', ready: true, sourceId: 'biporit' },
  { id: 'shobdartho', titleBn: 'শব্দার্থ', ready: true, sourceId: 'shobdartho' },
  { id: 'somoccharito', titleBn: 'সমোচ্চারিত শব্দ', ready: true, sourceId: 'somoccharito' }
];

export const SIDEBAR_SOURCES: VocabSourceId[] = SIDEBAR_SECTIONS.flatMap(s => s.sources);

export function isPhraseSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'idioms' || sourceId === 'foreign';
}

export function isPrepositionSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'prepositions';
}

export function isGroupVerbSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'groupverbs';
}

export function isOneWordSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'oneword';
}

export function isBagdharaSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'bagdhara';
}

export function isEkkothaySource(sourceId: VocabSourceId): boolean {
  return sourceId === 'ekkothay';
}

export function isBiporitSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'biporit';
}

export function isShobdarthoSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'shobdartho';
}

export function isSomoccharitoSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'somoccharito';
}

export function isSomarthokSource(sourceId: VocabSourceId): boolean {
  return sourceId === 'somarthok';
}

export function isBanglaSource(sourceId: VocabSourceId): boolean {
  return (
    sourceId === 'bagdhara' ||
    sourceId === 'ekkothay' ||
    sourceId === 'biporit' ||
    sourceId === 'shobdartho' ||
    sourceId === 'somarthok' ||
    sourceId === 'somoccharito'
  );
}

export function getSourcePracticeModes(sourceId: VocabSourceId): PracticeModeId[] {
  if (isBanglaSource(sourceId)) return ['bangla_mcq'];
  if (isPhraseSource(sourceId)) return ['meaning'];
  if (isPrepositionSource(sourceId) || isGroupVerbSource(sourceId) || isOneWordSource(sourceId)) return ['sentence'];
  return ['meaning', 'sentence', 'multi_synonym', 'single_synonym', 'single_antonym'];
}

export const SOURCES_INFO: Record<VocabSourceId, SourceInfo> = {
  gre333: {
    id: 'gre333',
    title: 'GRE 333',
    shortTitle: 'GRE 333',
    totalWords: 333,
    totalSets: 17,
    wordsPerSet: 20,
    lastSetWords: 13,
    description: "Barron's 333 high-frequency words"
  },
  wordsmart1: {
    id: 'wordsmart1',
    title: 'Word Smart I',
    shortTitle: 'Word Smart 1',
    totalWords: 833,
    totalSets: 34,
    wordsPerSet: 25,
    lastSetWords: 8,
    description: 'The Princeton Review Word Smart I'
  },
  wordsmart2: {
    id: 'wordsmart2',
    title: 'Word Smart II',
    shortTitle: 'Word Smart 2',
    totalWords: 848,
    totalSets: 34,
    wordsPerSet: 25,
    lastSetWords: 23,
    description: 'The Princeton Review Word Smart II'
  },
  idioms: {
    id: 'idioms',
    title: 'Idioms and Phrases',
    shortTitle: 'Idioms and Phrases',
    totalWords: IDIOMS_READY_WORDS,
    totalSets: IDIOMS_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: IDIOMS_SETS_META[IDIOMS_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Curated English idioms, phrases & foreign expressions'
  },
  foreign: {
    id: 'foreign',
    title: 'Foreign Phrases',
    shortTitle: 'Foreign Phrases',
    totalWords: FOREIGN_TOTAL_WORDS,
    totalSets: FOREIGN_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: FOREIGN_SETS_META[FOREIGN_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential Latin, French, Greek, Italian & Spanish phrases'
  },
  prepositions: {
    id: 'prepositions',
    title: 'Appropriate Preposition',
    shortTitle: 'Appropriate Preposition',
    totalWords: PREPOSITIONS_TOTAL_WORDS,
    totalSets: PREPOSITIONS_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: PREPOSITIONS_SETS_META[PREPOSITIONS_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential appropriate prepositions'
  },
  groupverbs: {
    id: 'groupverbs',
    title: 'Phrasal Verbs',
    shortTitle: 'Phrasal Verbs',
    totalWords: GROUPVERBS_TOTAL_WORDS,
    totalSets: GROUPVERBS_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: GROUPVERBS_SETS_META[GROUPVERBS_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential & practical phrasal verbs'
  },
  oneword: {
    id: 'oneword',
    title: 'One Word Substitution',
    shortTitle: 'One Word Substitution',
    totalWords: ONEWORD_TOTAL_WORDS,
    totalSets: ONEWORD_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: ONEWORD_SETS_META[ONEWORD_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Thematic single-word substitutions'
  },
  bagdhara: {
    id: 'bagdhara',
    title: 'বাগধারা',
    shortTitle: 'বাগধারা',
    totalWords: BAGDHARA_TOTAL_WORDS,
    totalSets: BAGDHARA_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: BAGDHARA_SETS_META[BAGDHARA_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential & insightful Bengali idioms'
  },
  ekkothay: {
    id: 'ekkothay',
    title: 'এক কথায় প্রকাশ',
    shortTitle: 'এক কথায় প্রকাশ',
    totalWords: EKKOTHAY_TOTAL_WORDS,
    totalSets: EKKOTHAY_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: EKKOTHAY_SETS_META[EKKOTHAY_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential Bengali one-word expressions'
  },
  biporit: {
    id: 'biporit',
    title: 'বিপরীত শব্দ',
    shortTitle: 'বিপরীত শব্দ',
    totalWords: BIPORIT_TOTAL_WORDS,
    totalSets: BIPORIT_SETS_META.length,
    wordsPerSet: 25,
    lastSetWords: BIPORIT_SETS_META[BIPORIT_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential Bengali antonym pairs'
  },
  shobdartho: {
    id: 'shobdartho',
    title: 'শব্দার্থ',
    shortTitle: 'শব্দার্থ',
    totalWords: SHOBDARTHO_TOTAL_WORDS,
    totalSets: SHOBDARTHO_SETS_META.length,
    wordsPerSet: 20,
    lastSetWords: SHOBDARTHO_SETS_META[SHOBDARTHO_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential Bengali word meanings'
  },
  somarthok: {
    id: 'somarthok',
    title: 'সমার্থক শব্দ',
    shortTitle: 'সমার্থক শব্দ',
    totalWords: SOMARTHOK_TOTAL_WORDS,
    totalSets: SOMARTHOK_SETS_META.length,
    wordsPerSet: 15,
    lastSetWords: SOMARTHOK_SETS_META[SOMARTHOK_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Essential Bengali synonyms'
  },
  somoccharito: {
    id: 'somoccharito',
    title: 'সমোচ্চারিত ভিন্নার্থক শব্দ',
    shortTitle: 'সমোচ্চারিত শব্দ',
    totalWords: SOMOCCHARITO_TOTAL_WORDS,
    totalSets: SOMOCCHARITO_SETS_META.length,
    wordsPerSet: 20,
    lastSetWords: SOMOCCHARITO_SETS_META[SOMOCCHARITO_SETS_META.length - 1]?.wordCount ?? 0,
    description: 'Confusable Bengali word pairs'
  }
};

function formatWordId(sourceId: VocabSourceId, indexInSource: number): string {
  const padWidth =
    sourceId === 'idioms' ||
    sourceId === 'prepositions' ||
    sourceId === 'groupverbs' ||
    sourceId === 'oneword' ||
    sourceId === 'bagdhara' ||
    sourceId === 'ekkothay' ||
    sourceId === 'biporit' ||
    sourceId === 'shobdartho' ||
    sourceId === 'somarthok' ||
    sourceId === 'somoccharito'
      ? 4
      : 3;
  return `${sourceId}-${String(indexInSource).padStart(padWidth, '0')}`;
}

export function getIdiomLetterMeta(letter: string): IdiomLetterMeta | undefined {
  return IDIOMS_LETTERS_META.find(l => l.letter === letter.toUpperCase());
}

export function getIdiomSetMeta(setNumber: number): IdiomSetMeta | undefined {
  return IDIOMS_SETS_META.find(s => s.setNumber === setNumber);
}

export function getForeignSetMeta(setNumber: number): ForeignSetMeta | undefined {
  return FOREIGN_SETS_META.find(s => s.setNumber === setNumber);
}

export function getPrepositionLetterMeta(letter: string): PrepositionLetterMeta | undefined {
  return PREPOSITIONS_LETTERS_META.find(l => l.letter.toUpperCase() === letter.toUpperCase());
}

export function getPrepositionSetMeta(setNumber: number): PrepositionSetMeta | undefined {
  return PREPOSITIONS_SETS_META.find(s => s.setNumber === setNumber);
}

export function getPrepositionLetterWordIds(letter: string): string[] {
  const meta = getPrepositionLetterMeta(letter);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getGroupVerbLetterMeta(letter: string): GroupVerbLetterMeta | undefined {
  return GROUPVERBS_LETTERS_META.find(l => l.letter.toUpperCase() === letter.toUpperCase());
}

export function getGroupVerbSetMeta(setNumber: number): GroupVerbSetMeta | undefined {
  return GROUPVERBS_SETS_META.find(s => s.setNumber === setNumber);
}

export function getGroupVerbLetterWordIds(letter: string): string[] {
  const meta = getGroupVerbLetterMeta(letter);
  if (!meta) return [];
  return meta.tiers.flatMap(t => t.sets.flatMap(s => s.wordIds));
}

export function getGroupVerbTierWordIds(letter: string, tier: IdiomTier): string[] {
  const meta = getGroupVerbLetterMeta(letter);
  const tMeta = meta?.tiers.find(t => t.tier === tier);
  if (!tMeta) return [];
  return tMeta.sets.flatMap(s => s.wordIds);
}

export function getOneWordGenreMeta(genreId: string): OneWordGenreMeta | undefined {
  return ONEWORD_GENRES_META.find(g => g.genreId === genreId);
}

export function getOneWordSetMeta(setNumber: number): OneWordSetMeta | undefined {
  return ONEWORD_SETS_META.find(s => s.setNumber === setNumber);
}

export function getOneWordGenreWordIds(genreId: string): string[] {
  const meta = getOneWordGenreMeta(genreId);
  if (!meta) return [];
  return meta.tiers.flatMap(t => t.sets.flatMap(s => s.wordIds));
}

export function getOneWordTierWordIds(genreId: string, tier: IdiomTier): string[] {
  const meta = getOneWordGenreMeta(genreId);
  const tMeta = meta?.tiers.find(t => t.tier === tier);
  if (!tMeta) return [];
  return tMeta.sets.flatMap(s => s.wordIds);
}

export function getBiporitBucketMeta(bucketId: string): BiporitBucketMeta | undefined {
  return BIPORIT_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getBiporitSetMeta(setNumber: number): BiporitSetMeta | undefined {
  return BIPORIT_SETS_META.find(s => s.setNumber === setNumber);
}

export function getBiporitBucketWordIds(bucketId: string): string[] {
  const meta = getBiporitBucketMeta(bucketId);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getShobdarthoBucketMeta(bucketId: string): ShobdarthoBucketMeta | undefined {
  return SHOBDARTHO_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getShobdarthoSetMeta(setNumber: number): ShobdarthoSetMeta | undefined {
  return SHOBDARTHO_SETS_META.find(s => s.setNumber === setNumber);
}

export function getShobdarthoBucketWordIds(bucketId: string): string[] {
  const meta = getShobdarthoBucketMeta(bucketId);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getSomoccharitoBucketMeta(bucketId: string): SomoccharitoBucketMeta | undefined {
  return SOMOCCHARITO_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getSomoccharitoSetMeta(setNumber: number): SomoccharitoSetMeta | undefined {
  return SOMOCCHARITO_SETS_META.find(s => s.setNumber === setNumber);
}

export function getSomoccharitoBucketWordIds(bucketId: string): string[] {
  const meta = getSomoccharitoBucketMeta(bucketId);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getSomarthokBucketMeta(bucketId: string): SomarthokBucketMeta | undefined {
  return SOMARTHOK_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getSomarthokSetMeta(setNumber: number): SomarthokSetMeta | undefined {
  return SOMARTHOK_SETS_META.find(s => s.setNumber === setNumber);
}

export function getSomarthokBucketWordIds(bucketId: string): string[] {
  const meta = getSomarthokBucketMeta(bucketId);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getBagdharaBucketMeta(bucketId: string): BagdharaBucketMeta | undefined {
  return BAGDHARA_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getBagdharaSetMeta(setNumber: number): BagdharaSetMeta | undefined {
  return BAGDHARA_SETS_META.find(s => s.setNumber === setNumber);
}

export function getBagdharaBucketWordIds(bucketId: string): string[] {
  const meta = getBagdharaBucketMeta(bucketId);
  if (!meta) return [];
  return meta.tiers.flatMap(t => t.sets.flatMap(s => s.wordIds));
}

export function getBagdharaTierWordIds(bucketId: string, tier: IdiomTier): string[] {
  const meta = getBagdharaBucketMeta(bucketId);
  const tMeta = meta?.tiers.find(t => t.tier === tier);
  if (!tMeta) return [];
  return tMeta.sets.flatMap(s => s.wordIds);
}

export function getEkkothayBucketMeta(bucketId: string): EkkothayBucketMeta | undefined {
  return EKKOTHAY_BUCKETS_META.find(b => b.bucketId === bucketId);
}

export function getEkkothaySetMeta(setNumber: number): EkkothaySetMeta | undefined {
  return EKKOTHAY_SETS_META.find(s => s.setNumber === setNumber);
}

export function getEkkothayBucketWordIds(bucketId: string): string[] {
  const meta = getEkkothayBucketMeta(bucketId);
  if (!meta) return [];
  return meta.sets.flatMap(s => s.wordIds);
}

export function getWordSentenceQuestions(word: VocabWord): SentenceCompletionQuestion[] {
  if (word.sentenceCompletions && word.sentenceCompletions.length > 0) {
    return word.sentenceCompletions;
  }
  return word.sentenceCompletion ? [word.sentenceCompletion] : [];
}

export function getIdiomLetterWordIds(letter: string): string[] {
  const meta = getIdiomLetterMeta(letter);
  if (!meta) return [];
  return meta.tiers.flatMap(t => t.sets.filter(s => s.ready).flatMap(s => s.wordIds));
}

export function getIdiomTierWordIds(letter: string, tier: IdiomTier): string[] {
  const meta = getIdiomLetterMeta(letter);
  const tMeta = meta?.tiers.find(t => t.tier === tier);
  if (!tMeta) return [];
  return tMeta.sets.filter(s => s.ready).flatMap(s => s.wordIds);
}

export function formatSourceSetLabel(sourceId: VocabSourceId, setNumber: number, fav?: boolean): string {
  if (fav) return `Favourites Set ${setNumber}`;
  if (sourceId === 'idioms') {
    const setMeta = getIdiomSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const letterMeta = getIdiomLetterMeta(setMeta.letter);
    if (!letterMeta || letterMeta.totalSets === 1) {
      return `Letter ${setMeta.letter}`;
    }
    if (letterMeta.totalTiers === 1) {
      return `Letter ${setMeta.letter} | Set ${setMeta.tierSetNumber}`;
    }
    return `Letter ${setMeta.letter} | Tier ${setMeta.tier} | Set ${setMeta.tierSetNumber}`;
  }
  if (sourceId === 'prepositions') {
    const setMeta = getPrepositionSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const letterMeta = getPrepositionLetterMeta(setMeta.letter);
    if (!letterMeta) return `Set ${setNumber}`;
    return `${letterMeta.displayLabel} | Set ${setMeta.letterSetNumber}`;
  }
  if (sourceId === 'groupverbs') {
    const setMeta = getGroupVerbSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const letterMeta = getGroupVerbLetterMeta(setMeta.letter);
    if (!letterMeta || letterMeta.totalSets === 1) {
      return `Letter ${setMeta.letter}`;
    }
    if (letterMeta.totalTiers === 1) {
      return `Letter ${setMeta.letter} | Set ${setMeta.tierSetNumber}`;
    }
    return `Letter ${setMeta.letter} | Tier ${setMeta.tier} | Set ${setMeta.tierSetNumber}`;
  }
  if (sourceId === 'oneword') {
    const setMeta = getOneWordSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const genreMeta = getOneWordGenreMeta(setMeta.genreId);
    if (!genreMeta) return `Set ${setNumber}`;
    if (genreMeta.totalTiers === 1) {
      return `${genreMeta.shortTitle} | Set ${setMeta.tierSetNumber}`;
    }
    return `${genreMeta.shortTitle} | Tier ${setMeta.tier} | Set ${setMeta.tierSetNumber}`;
  }
  if (sourceId === 'biporit') {
    const setMeta = getBiporitSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getBiporitBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    return `${bucketMeta.displayLabel} | Set ${setMeta.bucketSetNumber}`;
  }
  if (sourceId === 'shobdartho') {
    const setMeta = getShobdarthoSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getShobdarthoBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    return `${bucketMeta.displayLabel} | Set ${setMeta.bucketSetNumber}`;
  }
  if (sourceId === 'somoccharito') {
    const setMeta = getSomoccharitoSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getSomoccharitoBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    return `${bucketMeta.displayLabel} | Set ${setMeta.bucketSetNumber}`;
  }
  if (sourceId === 'somarthok') {
    const setMeta = getSomarthokSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getSomarthokBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    return `${bucketMeta.displayLabel} | Set ${setMeta.bucketSetNumber}`;
  }
  if (sourceId === 'bagdhara') {
    const setMeta = getBagdharaSetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getBagdharaBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    if (bucketMeta.totalTiers === 1) {
      return `${bucketMeta.displayLabel} | Set ${setMeta.tierSetNumber}`;
    }
    return `${bucketMeta.displayLabel} | Tier ${setMeta.tier} | Set ${setMeta.tierSetNumber}`;
  }
  if (sourceId === 'ekkothay') {
    const setMeta = getEkkothaySetMeta(setNumber);
    if (!setMeta) return `Set ${setNumber}`;
    const bucketMeta = getEkkothayBucketMeta(setMeta.bucketId);
    if (!bucketMeta) return `Set ${setNumber}`;
    return `${bucketMeta.displayLabel} | Set ${setMeta.bucketSetNumber}`;
  }
  return `Set ${setNumber}`;
}

export function getSetWordRange(sourceId: VocabSourceId, setNumber: number): VocabSetMeta {
  if (sourceId === 'idioms') {
    const meta = getIdiomSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'foreign') {
    const meta = getForeignSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'prepositions') {
    const meta = getPrepositionSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'groupverbs') {
    const meta = getGroupVerbSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'oneword') {
    const meta = getOneWordSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'biporit') {
    const meta = getBiporitSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'shobdartho') {
    const meta = getShobdarthoSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'somoccharito') {
    const meta = getSomoccharitoSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'somarthok') {
    const meta = getSomarthokSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'bagdhara') {
    const meta = getBagdharaSetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }
  if (sourceId === 'ekkothay') {
    const meta = getEkkothaySetMeta(setNumber);
    if (!meta) return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
    return {
      sourceId,
      setNumber,
      wordCount: meta.wordCount,
      startWordIndex: meta.startWordIndex,
      endWordIndex: meta.endWordIndex
    };
  }

  const info = SOURCES_INFO[sourceId];
  if (setNumber < 1 || setNumber > info.totalSets) {
    return { sourceId, setNumber, wordCount: 0, startWordIndex: 0, endWordIndex: 0 };
  }
  const startWordIndex = (setNumber - 1) * info.wordsPerSet + 1;
  const wordCount = setNumber === info.totalSets ? info.lastSetWords : info.wordsPerSet;
  const endWordIndex = startWordIndex + wordCount - 1;
  return { sourceId, setNumber, wordCount, startWordIndex, endWordIndex };
}

export function getSourceSetsMeta(sourceId: VocabSourceId): VocabSetMeta[] {
  if (sourceId === 'idioms') {
    return IDIOMS_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'foreign') {
    return FOREIGN_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'prepositions') {
    return PREPOSITIONS_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'groupverbs') {
    return GROUPVERBS_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'oneword') {
    return ONEWORD_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'biporit') {
    return BIPORIT_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'shobdartho') {
    return SHOBDARTHO_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'somoccharito') {
    return SOMOCCHARITO_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'somarthok') {
    return SOMARTHOK_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'bagdhara') {
    return BAGDHARA_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }
  if (sourceId === 'ekkothay') {
    return EKKOTHAY_SETS_META.map(m => ({
      sourceId,
      setNumber: m.setNumber,
      wordCount: m.wordCount,
      startWordIndex: m.startWordIndex,
      endWordIndex: m.endWordIndex
    }));
  }

  const info = SOURCES_INFO[sourceId];
  const sets: VocabSetMeta[] = [];
  for (let s = 1; s <= info.totalSets; s++) {
    sets.push(getSetWordRange(sourceId, s));
  }
  return sets;
}

export function getSetWordIds(sourceId: VocabSourceId, setNumber: number): string[] {
  if (sourceId === 'idioms') {
    return getIdiomSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'foreign') {
    return getForeignSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'prepositions') {
    return getPrepositionSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'groupverbs') {
    return getGroupVerbSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'oneword') {
    return getOneWordSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'biporit') {
    return getBiporitSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'shobdartho') {
    return getShobdarthoSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'somoccharito') {
    return getSomoccharitoSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'somarthok') {
    return getSomarthokSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'bagdhara') {
    return getBagdharaSetMeta(setNumber)?.wordIds ?? [];
  }
  if (sourceId === 'ekkothay') {
    return getEkkothaySetMeta(setNumber)?.wordIds ?? [];
  }

  const { startWordIndex, endWordIndex, wordCount } = getSetWordRange(sourceId, setNumber);
  if (wordCount === 0) return [];
  const ids: string[] = [];
  for (let i = startWordIndex; i <= endWordIndex; i++) {
    ids.push(formatWordId(sourceId, i));
  }
  return ids;
}

export function getSourceWordIds(sourceId: VocabSourceId): string[] {
  if (sourceId === 'idioms') {
    return IDIOMS_SETS_META.filter(s => s.ready).flatMap(s => s.wordIds);
  }
  if (sourceId === 'foreign') {
    return FOREIGN_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'prepositions') {
    return PREPOSITIONS_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'groupverbs') {
    return GROUPVERBS_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'oneword') {
    return ONEWORD_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'biporit') {
    return BIPORIT_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'shobdartho') {
    return SHOBDARTHO_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'somoccharito') {
    return SOMOCCHARITO_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'somarthok') {
    return SOMARTHOK_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'bagdhara') {
    return BAGDHARA_SETS_META.flatMap(s => s.wordIds);
  }
  if (sourceId === 'ekkothay') {
    return EKKOTHAY_SETS_META.flatMap(s => s.wordIds);
  }

  const { totalWords } = SOURCES_INFO[sourceId];
  const ids: string[] = [];
  for (let i = 1; i <= totalWords; i++) {
    ids.push(formatWordId(sourceId, i));
  }
  return ids;
}
