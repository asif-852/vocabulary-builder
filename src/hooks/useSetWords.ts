import { useState, useEffect, useCallback } from 'react';
import { VocabWord, VocabSourceId } from '../data/vocabSchema';
import {
  isSourceLoaded,
  areAllSourcesLoaded,
  getSetWords,
  getFavouriteSetWords,
  loadSourceWords,
  loadAllCorpusWords,
  wordsNeedAllCorporaForMeaning,
  prefetchBanglaFont
} from '../data/index';

interface UseSetWordsOptions {
  /** Set true in FindMeaningMode so rare POS cross-corpus distractor fallbacks are loaded if needed. */
  ensureMeaningCrossCorpus?: boolean;
  favouriteIds?: string[];
  freezeFavourites?: boolean;
}

interface UseSetWordsResult {
  words: VocabWord[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

function getReadyWords(
  sourceId: VocabSourceId,
  setNumber: number,
  ensureMeaningCrossCorpus: boolean,
  favIds?: string[]
): VocabWord[] | null {
  if (!isSourceLoaded(sourceId)) return null;
  const words = favIds
    ? getFavouriteSetWords(sourceId, favIds, setNumber)
    : getSetWords(sourceId, setNumber);
  if (
    ensureMeaningCrossCorpus &&
    wordsNeedAllCorporaForMeaning(sourceId, words) &&
    !areAllSourcesLoaded()
  ) {
    return null;
  }
  return words;
}

export function useSetWords(
  sourceId: VocabSourceId,
  setNumber: number,
  options: UseSetWordsOptions = {}
): UseSetWordsResult {
  const ensureMeaningCrossCorpus = Boolean(options.ensureMeaningCrossCorpus);
  const [frozenIds] = useState<string[] | undefined>(() => options.favouriteIds);
  const effectiveFavIds = options.favouriteIds
    ? (options.freezeFavourites ? (frozenIds ?? options.favouriteIds) : options.favouriteIds)
    : undefined;
  const favKey = effectiveFavIds ? effectiveFavIds.join('|') : '';
  const [attempt, setAttempt] = useState(0);

  const [state, setState] = useState<{
    key: string;
    words: VocabWord[];
    loading: boolean;
    error: string | null;
  }>(() => {
    const ready = getReadyWords(sourceId, setNumber, ensureMeaningCrossCorpus, effectiveFavIds);
    return {
      key: `${sourceId}:${setNumber}:${ensureMeaningCrossCorpus}:${favKey}`,
      words: ready ?? [],
      loading: ready === null,
      error: null
    };
  });

  useEffect(() => {
    prefetchBanglaFont();
  }, []);

  useEffect(() => {
    const currentKey = `${sourceId}:${setNumber}:${ensureMeaningCrossCorpus}:${favKey}`;
    const ready = getReadyWords(sourceId, setNumber, ensureMeaningCrossCorpus, effectiveFavIds);
    if (ready !== null) {
      setState({ key: currentKey, words: ready, loading: false, error: null });
      return;
    }

    let cancelled = false;
    setState(prev => ({ ...prev, key: currentKey, loading: true, error: null }));

    (async () => {
      await loadSourceWords(sourceId);
      const loadedWords = effectiveFavIds
        ? getFavouriteSetWords(sourceId, effectiveFavIds, setNumber)
        : getSetWords(sourceId, setNumber);
      if (ensureMeaningCrossCorpus && wordsNeedAllCorporaForMeaning(sourceId, loadedWords)) {
        await loadAllCorpusWords();
      }
      if (!cancelled) {
        setState({
          key: currentKey,
          words: loadedWords,
          loading: false,
          error: null
        });
      }
    })().catch(err => {
      if (!cancelled) {
        setState({
          key: currentKey,
          words: [],
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load vocabulary data.'
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sourceId, setNumber, ensureMeaningCrossCorpus, favKey, effectiveFavIds, attempt]);

  const retry = useCallback(() => {
    setAttempt(a => a + 1);
  }, []);

  const currentKey = `${sourceId}:${setNumber}:${ensureMeaningCrossCorpus}:${favKey}`;
  if (state.key !== currentKey) {
    const ready = getReadyWords(sourceId, setNumber, ensureMeaningCrossCorpus, effectiveFavIds);
    return {
      words: ready ?? [],
      loading: ready === null,
      error: null,
      retry
    };
  }

  return {
    words: state.words,
    loading: state.loading,
    error: state.error,
    retry
  };
}
