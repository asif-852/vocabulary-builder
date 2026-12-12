import type { VocabWord } from './vocabSchema';

/** Words per favourites set (same for every book). */
export const FAV_SET_SIZE = 25;

export const isValidWordId = (id: unknown): id is string =>
  typeof id === 'string' && /^(gre333|wordsmart1|wordsmart2|foreign)-\d{3}$|^(idioms|prepositions|groupverbs|oneword)-\d{4}$/.test(id);

export function getFavouriteSetCount(total: number): number {
  return Math.ceil(total / FAV_SET_SIZE);
}

export function getFavouriteSetSize(total: number, setNumber: number): number {
  return Math.max(0, Math.min(FAV_SET_SIZE, total - (setNumber - 1) * FAV_SET_SIZE));
}

/** Returns an A–Z sorted copy (id is the tie-breaker so ordering is stable). */
export function sortFavouriteWords(words: VocabWord[]): VocabWord[] {
  return [...words].sort((a, b) => {
    const c = a.word.localeCompare(b.word, 'en', { sensitivity: 'base' });
    return c !== 0 ? c : a.id.localeCompare(b.id);
  });
}
