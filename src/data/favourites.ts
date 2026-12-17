import type { VocabWord } from './vocabSchema';

/** Words per favourites set (same for every book). */
export const FAV_SET_SIZE = 25;

export const isValidWordId = (id: unknown): id is string =>
  typeof id === 'string' &&
  /^(gre333|wordsmart1|wordsmart2|foreign)-\d{3}$|^(idioms|prepositions|groupverbs|oneword|bagdhara|ekkothay|biporit|shobdartho|somarthok|somoccharito)-\d{4}$/.test(id);

export function getFavouriteSetCount(total: number): number {
  return Math.ceil(total / FAV_SET_SIZE);
}

export function getFavouriteSetSize(total: number, setNumber: number): number {
  return Math.max(0, Math.min(FAV_SET_SIZE, total - (setNumber - 1) * FAV_SET_SIZE));
}

/** Returns a sorted copy (Bengali locale for Bangla entries, English A-Z otherwise; id is the tie-breaker). */
export function sortFavouriteWords(words: VocabWord[]): VocabWord[] {
  return [...words].sort((a, b) => {
    const isBn = /[\u0980-\u09FF]/.test(a.word) || /[\u0980-\u09FF]/.test(b.word);
    const c = a.word.localeCompare(b.word, isBn ? 'bn' : 'en', { sensitivity: 'base' });
    return c !== 0 ? c : a.id.localeCompare(b.id);
  });
}
