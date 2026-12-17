import { useState, useCallback, useMemo } from 'react';
import { VocabSourceId } from '../data/vocabSchema';
import { isValidWordId } from '../data/favourites';

const STORAGE_KEY = 'vocab_builder_favourite_words_v1';

function loadInitial(): Set<string> {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const arr = JSON.parse(saved);
      if (Array.isArray(arr)) {
        return new Set<string>(arr.filter(isValidWordId));
      }
    }
  } catch (e) {
    console.error('Failed to load favourite words from localStorage:', e);
  }
  return new Set<string>();
}

export function useFavourites() {
  const [favouriteWordIds, setFavouriteWordIds] = useState<Set<string>>(loadInitial);

  const saveToStorage = useCallback((ids: Set<string>) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ids)));
    } catch (e) {
      console.error('Failed to save favourite words to localStorage:', e);
    }
  }, []);

  const bySource = useMemo(() => {
    const groups: Record<VocabSourceId, string[]> = {
      gre333: [],
      wordsmart1: [],
      wordsmart2: [],
      idioms: [],
      foreign: [],
      prepositions: [],
      groupverbs: [],
      oneword: [],
      bagdhara: [],
      ekkothay: [],
      biporit: [],
      shobdartho: [],
      somarthok: [],
      somoccharito: []
    };
    for (const id of favouriteWordIds) {
      const prefix = id.split('-')[0] as VocabSourceId;
      if (groups[prefix]) groups[prefix].push(id);
    }
    return groups;
  }, [favouriteWordIds]);

  const isFavourite = useCallback((id: string) => favouriteWordIds.has(id), [favouriteWordIds]);

  const toggleFavourite = useCallback((id: string) => {
    setFavouriteWordIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveToStorage(next);
      return next;
    });
  }, [saveToStorage]);

  const addFavourites = useCallback((ids: string[]) => {
    setFavouriteWordIds(prev => {
      const next = new Set(prev);
      for (const id of ids) {
        if (isValidWordId(id)) next.add(id);
      }
      saveToStorage(next);
      return next;
    });
  }, [saveToStorage]);

  const removeFavourite = useCallback((id: string) => {
    setFavouriteWordIds(prev => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      saveToStorage(next);
      return next;
    });
  }, [saveToStorage]);

  const clearSourceFavourites = useCallback((sourceId: VocabSourceId) => {
    setFavouriteWordIds(prev => {
      const next = new Set(prev);
      for (const id of prev) {
        if (id.startsWith(`${sourceId}-`)) next.delete(id);
      }
      saveToStorage(next);
      return next;
    });
  }, [saveToStorage]);

  const getSourceFavouriteIds = useCallback(
    (sourceId: VocabSourceId): string[] => bySource[sourceId],
    [bySource]
  );

  const getFavouriteCount = useCallback(
    (sourceId: VocabSourceId): number => bySource[sourceId].length,
    [bySource]
  );

  return {
    favouriteWordIds,
    isFavourite,
    toggleFavourite,
    addFavourites,
    removeFavourite,
    clearSourceFavourites,
    getSourceFavouriteIds,
    getFavouriteCount
  };
}

export type FavouritesApi = ReturnType<typeof useFavourites>;
