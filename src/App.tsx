import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { AppUniverse, PracticeModeId, VocabSourceId } from './data/vocabSchema';
import {
  formatSourceSetLabel,
  getGroupVerbLetterMeta,
  getGroupVerbSetMeta,
  getIdiomLetterMeta,
  getIdiomSetMeta,
  getOneWordGenreMeta,
  getOneWordSetMeta,
  getPrepositionLetterMeta,
  getPrepositionSetMeta,
  getBagdharaBucketMeta,
  getBagdharaSetMeta,
  getEkkothayBucketMeta,
  getEkkothaySetMeta,
  getBiporitBucketMeta,
  getBiporitSetMeta,
  getShobdarthoBucketMeta,
  getShobdarthoSetMeta,
  getSomarthokBucketMeta,
  getSomarthokSetMeta,
  getSomoccharitoBucketMeta,
  getSomoccharitoSetMeta,
  getSourcePracticeModes,
  isBanglaSource
} from './data/catalog';
import { getFavouriteSetSize } from './data/favourites';
import { useStudyProgress } from './hooks/useStudyProgress';
import { useFavourites } from './hooks/useFavourites';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LetterHubView } from './components/LetterHubView';
import { FavouritesHubView } from './components/FavouritesHubView';
import { SetHubView } from './components/SetHubView';
import { StudyView } from './components/StudyView';
import { PhrasalRevisionView } from './components/PhrasalRevisionView';
import { PracticeHub } from './components/practice/PracticeHub';
import { FindMeaningMode } from './components/practice/FindMeaningMode';
import { SentenceCompletionMode } from './components/practice/SentenceCompletionMode';
import { MultiSynonymMode } from './components/practice/MultiSynonymMode';
import { SingleSynonymMode } from './components/practice/SingleSynonymMode';
import { SingleAntonymMode } from './components/practice/SingleAntonymMode';
import { BanglaQuizMode } from './components/practice/BanglaQuizMode';
import { scheduleBackgroundWarmup, warmSourceNow } from './warmup';

type AppView =
  | { type: 'home' }
  | {
      type: 'letter_hub';
      sourceId: 'idioms' | 'prepositions' | 'groupverbs' | 'oneword' | 'bagdhara' | 'ekkothay' | 'biporit' | 'shobdartho' | 'somarthok' | 'somoccharito';
      letter: string;
    }
  | { type: 'fav_hub'; sourceId: VocabSourceId }
  | { type: 'set_hub'; sourceId: VocabSourceId; setNumber: number; fav?: boolean }
  | { type: 'study'; sourceId: VocabSourceId; setNumber: number; fav?: boolean }
  | { type: 'phrasal_revision'; letter: string }
  | { type: 'practice_hub'; sourceId: VocabSourceId; setNumber: number; fav?: boolean }
  | { type: 'practice_drill'; sourceId: VocabSourceId; setNumber: number; mode: PracticeModeId; fav?: boolean };

const SCROLL_STORAGE_KEY = 'vocab_builder_scroll_positions';

function loadSavedScrolls(): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(SCROLL_STORAGE_KEY) || localStorage.getItem(SCROLL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveScrolls(data: Record<string, number>) {
  try {
    const serialized = JSON.stringify(data);
    sessionStorage.setItem(SCROLL_STORAGE_KEY, serialized);
    localStorage.setItem(SCROLL_STORAGE_KEY, serialized);
  } catch {
    // ignore
  }
}

function getViewKey(v: AppView, source: VocabSourceId, universe: AppUniverse): string {
  switch (v.type) {
    case 'home':
      return `home_${universe}_${source === 'foreign' ? 'idioms' : source}`;
    case 'letter_hub':
      return `letter_hub_${v.sourceId}_${v.letter}`;
    case 'fav_hub':
      return `fav_hub_${v.sourceId}`;
    case 'set_hub':
      return `${v.fav ? 'fav_' : ''}set_hub_${v.sourceId}_${v.setNumber}`;
    case 'study':
      return `${v.fav ? 'fav_' : ''}study_${v.sourceId}_${v.setNumber}`;
    case 'phrasal_revision':
      return `phrasal_revision_${v.letter}`;
    case 'practice_hub':
      return `${v.fav ? 'fav_' : ''}practice_hub_${v.sourceId}_${v.setNumber}`;
    case 'practice_drill':
      return `${v.fav ? 'fav_' : ''}drill_${v.sourceId}_${v.setNumber}_${v.mode}`;
  }
}

export const App: React.FC = () => {
  const [view, setView] = useState<AppView>({ type: 'home' });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [universe, setUniverse] = useState<AppUniverse>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_active_universe');
      if (saved === 'bangla') return 'bangla';
    } catch {
      // ignore
    }
    return 'english';
  });
  const [activeBanglaSource, setActiveBanglaSource] = useState<VocabSourceId>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_active_bangla_source');
      if (saved === 'bagdhara' || saved === 'ekkothay' || saved === 'biporit' || saved === 'shobdartho' || saved === 'somarthok' || saved === 'somoccharito') return saved;
    } catch {
      // ignore
    }
    return 'bagdhara';
  });
  const [activeSource, setActiveSource] = useState<VocabSourceId>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_active_source');
      if (
        saved === 'gre333' ||
        saved === 'wordsmart1' ||
        saved === 'wordsmart2' ||
        saved === 'idioms' ||
        saved === 'prepositions' ||
        saved === 'groupverbs' ||
        saved === 'oneword'
      ) {
        return saved as VocabSourceId;
      }
      if (saved === 'foreign') {
        return 'idioms';
      }
    } catch {
      // ignore
    }
    return 'gre333';
  });
  const homeSource = universe === 'bangla' ? activeBanglaSource : activeSource;
  const progress = useStudyProgress();
  const favourites = useFavourites();
  const activeSourceRef = useRef<VocabSourceId>(homeSource);
  activeSourceRef.current = homeSource;

  useEffect(() => {
    scheduleBackgroundWarmup(() => activeSourceRef.current);
  }, []);

  const scrollPositions = useRef<Record<string, number>>(loadSavedScrolls());
  const isRestoringRef = useRef<boolean>(false);
  const currentKey = getViewKey(view, homeSource, universe);

  // Disable browser automatic scroll restoration to maintain full SPA control
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
  }, []);

  // Continuously record scroll position of the active view
  useEffect(() => {
    const handleScroll = () => {
      if (isRestoringRef.current) return;
      scrollPositions.current[currentKey] = window.scrollY;
      saveScrolls(scrollPositions.current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [currentKey]);

  // Restore scroll position when transitioning views
  useLayoutEffect(() => {
    const targetY = scrollPositions.current[currentKey] ?? 0;
    isRestoringRef.current = true;

    // Immediate restore attempt
    window.scrollTo({ top: targetY, behavior: 'instant' });

    let attempts = 0;
    let timerId: number | null = null;

    const tryRestore = () => {
      window.scrollTo({ top: targetY, behavior: 'instant' });
      attempts++;
      // If layout height hasn't caught up, retry for a few frames
      if (attempts < 5 && Math.abs(window.scrollY - targetY) > 5) {
        timerId = window.setTimeout(tryRestore, 30);
      } else {
        isRestoringRef.current = false;
      }
    };

    const rafId = requestAnimationFrame(tryRestore);

    return () => {
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      isRestoringRef.current = false;
    };
  }, [currentKey]);

  const navigateTo = (newView: AppView) => {
    setIsDrawerOpen(false);
    scrollPositions.current[currentKey] = window.scrollY;
    saveScrolls(scrollPositions.current);
    setView(newView);
  };

  const handleSelectSource = (sourceId: VocabSourceId) => {
    if (sourceId !== homeSource) {
      scrollPositions.current[currentKey] = window.scrollY;
      saveScrolls(scrollPositions.current);
    }
    if (isBanglaSource(sourceId)) {
      setUniverse('bangla');
      setActiveBanglaSource(sourceId);
      warmSourceNow(sourceId);
      try {
        localStorage.setItem('vocab_builder_active_universe', 'bangla');
        localStorage.setItem('vocab_builder_active_bangla_source', sourceId);
      } catch (e) {
        console.error(e);
      }
      return;
    }

    setActiveSource(sourceId);
    warmSourceNow(sourceId);
    try {
      localStorage.setItem('vocab_builder_active_source', sourceId);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSelectUniverse = (nextUniverse: AppUniverse) => {
    scrollPositions.current[currentKey] = window.scrollY;
    saveScrolls(scrollPositions.current);
    setIsDrawerOpen(false);
    setUniverse(nextUniverse);
    try {
      localStorage.setItem('vocab_builder_active_universe', nextUniverse);
    } catch {
      // ignore
    }
    if (nextUniverse === 'bangla') {
      warmSourceNow(activeBanglaSource);
    } else {
      warmSourceNow(activeSource);
    }
    setView({ type: 'home' });
  };

  const handleGoHome = () => {
    if (view.type === 'home') {
      scrollPositions.current[currentKey] = 0;
      saveScrolls(scrollPositions.current);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigateTo({ type: 'home' });
    }
  };

  const handleOpenFavourites = (sourceId: VocabSourceId) => {
    handleSelectSource(sourceId);
    navigateTo({ type: 'fav_hub', sourceId });
  };

  const handleSelectSet = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    handleSelectSource(sourceId);
    navigateTo({ type: 'set_hub', sourceId, setNumber, fav });
  };

  const handleSelectLetter = (
    sourceId: 'idioms' | 'prepositions' | 'groupverbs' | 'oneword' | 'bagdhara' | 'ekkothay' | 'biporit' | 'shobdartho' | 'somarthok' | 'somoccharito',
    letter: string
  ) => {
    if (sourceId === 'idioms') {
      const meta = getIdiomLetterMeta(letter);
      if (!meta || !meta.ready) return;
      handleSelectSource('idioms');
      if (meta.totalSets === 1 && meta.tiers[0]?.sets[0]) {
        navigateTo({ type: 'set_hub', sourceId: 'idioms', setNumber: meta.tiers[0].sets[0].setNumber });
      } else {
        navigateTo({ type: 'letter_hub', sourceId: 'idioms', letter: meta.letter });
      }
      return;
    }

    if (sourceId === 'groupverbs') {
      const meta = getGroupVerbLetterMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('groupverbs');
      if (meta.totalSets === 1 && meta.tiers[0]?.sets[0]) {
        navigateTo({ type: 'set_hub', sourceId: 'groupverbs', setNumber: meta.tiers[0].sets[0].setNumber });
      } else {
        navigateTo({ type: 'letter_hub', sourceId: 'groupverbs', letter: meta.letter });
      }
      return;
    }

    if (sourceId === 'oneword') {
      const meta = getOneWordGenreMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('oneword');
      navigateTo({ type: 'letter_hub', sourceId: 'oneword', letter: meta.genreId });
      return;
    }

    if (sourceId === 'bagdhara') {
      const meta = getBagdharaBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('bagdhara');
      navigateTo({ type: 'letter_hub', sourceId: 'bagdhara', letter: meta.bucketId });
      return;
    }

    if (sourceId === 'ekkothay') {
      const meta = getEkkothayBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('ekkothay');
      navigateTo({ type: 'letter_hub', sourceId: 'ekkothay', letter: meta.bucketId });
      return;
    }

    if (sourceId === 'biporit') {
      const meta = getBiporitBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('biporit');
      navigateTo({ type: 'letter_hub', sourceId: 'biporit', letter: meta.bucketId });
      return;
    }

    if (sourceId === 'shobdartho') {
      const meta = getShobdarthoBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('shobdartho');
      navigateTo({ type: 'letter_hub', sourceId: 'shobdartho', letter: meta.bucketId });
      return;
    }

    if (sourceId === 'somarthok') {
      const meta = getSomarthokBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('somarthok');
      navigateTo({ type: 'letter_hub', sourceId: 'somarthok', letter: meta.bucketId });
      return;
    }

    if (sourceId === 'somoccharito') {
      const meta = getSomoccharitoBucketMeta(letter);
      if (!meta || meta.totalSets === 0) return;
      handleSelectSource('somoccharito');
      navigateTo({ type: 'letter_hub', sourceId: 'somoccharito', letter: meta.bucketId });
      return;
    }

    const meta = getPrepositionLetterMeta(letter);
    if (!meta || meta.sets.length === 0) return;
    handleSelectSource('prepositions');
    navigateTo({ type: 'letter_hub', sourceId: 'prepositions', letter: meta.letter });
  };

  const handleStartStudy = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    handleSelectSource(sourceId);
    navigateTo({ type: 'study', sourceId, setNumber, fav });
  };

  const handleStartPractice = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    handleSelectSource(sourceId);
    const modes = getSourcePracticeModes(sourceId);
    if (modes.length === 1) {
      navigateTo({ type: 'practice_drill', sourceId, setNumber, mode: modes[0], fav });
      return;
    }
    navigateTo({ type: 'practice_hub', sourceId, setNumber, fav });
  };

  const handleBackFromPracticeDrill = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    if (getSourcePracticeModes(sourceId).length === 1) {
      navigateTo({ type: 'set_hub', sourceId, setNumber, fav });
      return;
    }
    navigateTo({ type: 'practice_hub', sourceId, setNumber, fav });
  };

  const handleSelectPracticeMode = (
    sourceId: VocabSourceId,
    setNumber: number,
    mode: PracticeModeId,
    fav?: boolean
  ) => {
    handleSelectSource(sourceId);
    navigateTo({ type: 'practice_drill', sourceId, setNumber, mode, fav });
  };

  return (
    <div className={`app-container ${view.type === 'home' ? 'has-sidebar' : ''}`}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Header
        onGoHome={handleGoHome}
        showMenuButton={view.type === 'home'}
        showUniverseSwitcher={view.type === 'home'}
        isDrawerOpen={isDrawerOpen}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        universe={universe}
        onSelectUniverse={handleSelectUniverse}
      />

      <main id="main-content" tabIndex={-1} className="app-main">
        {view.type === 'home' && (
          <HomeView
            universe={universe}
            activeSource={homeSource}
            onSelectSource={handleSelectSource}
            onSelectSet={handleSelectSet}
            onSelectLetter={handleSelectLetter}
            onOpenFavourites={handleOpenFavourites}
            progress={progress}
            favourites={favourites}
            isDrawerOpen={isDrawerOpen}
            onCloseDrawer={() => setIsDrawerOpen(false)}
          />
        )}

        {view.type !== 'home' && (
          <>
            {view.type === 'letter_hub' && (
              <div className="inner-hub-wrap">
                <LetterHubView
                  sourceId={view.sourceId}
                  letter={view.letter}
                  progress={progress}
                  onBackToHome={() => {
                    handleSelectSource(view.sourceId);
                    handleGoHome();
                  }}
                  onSelectSet={(setNumber) => handleSelectSet(view.sourceId, setNumber)}
                  onOpenRevision={
                    view.sourceId === 'groupverbs'
                      ? (ltr) => navigateTo({ type: 'phrasal_revision', letter: ltr })
                      : undefined
                  }
                />
              </div>
            )}

            {view.type === 'fav_hub' && (
              <div className="inner-hub-wrap">
                <FavouritesHubView
                  sourceId={view.sourceId}
                  favourites={favourites}
                  onBackToHome={() => {
                    handleSelectSource(view.sourceId === 'foreign' ? 'idioms' : view.sourceId);
                    handleGoHome();
                  }}
                  onSelectFavSet={(setNumber) => handleSelectSet(view.sourceId, setNumber, true)}
                />
              </div>
            )}

            {view.type === 'set_hub' && (() => {
              const idiomSetMeta = view.sourceId === 'idioms' && !view.fav ? getIdiomSetMeta(view.setNumber) : undefined;
              const idiomLetterMeta = idiomSetMeta ? getIdiomLetterMeta(idiomSetMeta.letter) : undefined;
              const isMultiSetIdiomLetter = Boolean(idiomLetterMeta && idiomLetterMeta.totalSets > 1);
              const prepSetMeta = view.sourceId === 'prepositions' && !view.fav ? getPrepositionSetMeta(view.setNumber) : undefined;
              const prepLetterMeta = prepSetMeta ? getPrepositionLetterMeta(prepSetMeta.letter) : undefined;
              const gvSetMeta = view.sourceId === 'groupverbs' && !view.fav ? getGroupVerbSetMeta(view.setNumber) : undefined;
              const gvLetterMeta = gvSetMeta ? getGroupVerbLetterMeta(gvSetMeta.letter) : undefined;
              const isMultiSetGvLetter = Boolean(gvLetterMeta && gvLetterMeta.totalSets > 1);
              const owsSetMeta = view.sourceId === 'oneword' && !view.fav ? getOneWordSetMeta(view.setNumber) : undefined;
              const owsGenreMeta = owsSetMeta ? getOneWordGenreMeta(owsSetMeta.genreId) : undefined;
              const bagSetMeta = view.sourceId === 'bagdhara' && !view.fav ? getBagdharaSetMeta(view.setNumber) : undefined;
              const bagBucketMeta = bagSetMeta ? getBagdharaBucketMeta(bagSetMeta.bucketId) : undefined;
              const ekSetMeta = view.sourceId === 'ekkothay' && !view.fav ? getEkkothaySetMeta(view.setNumber) : undefined;
              const ekBucketMeta = ekSetMeta ? getEkkothayBucketMeta(ekSetMeta.bucketId) : undefined;
              const bipSetMeta = view.sourceId === 'biporit' && !view.fav ? getBiporitSetMeta(view.setNumber) : undefined;
              const bipBucketMeta = bipSetMeta ? getBiporitBucketMeta(bipSetMeta.bucketId) : undefined;
              const shobSetMeta = view.sourceId === 'shobdartho' && !view.fav ? getShobdarthoSetMeta(view.setNumber) : undefined;
              const shobBucketMeta = shobSetMeta ? getShobdarthoBucketMeta(shobSetMeta.bucketId) : undefined;
              const somarthokSetMeta = view.sourceId === 'somarthok' && !view.fav ? getSomarthokSetMeta(view.setNumber) : undefined;
              const somarthokBucketMeta = somarthokSetMeta ? getSomarthokBucketMeta(somarthokSetMeta.bucketId) : undefined;
              const somSetMeta = view.sourceId === 'somoccharito' && !view.fav ? getSomoccharitoSetMeta(view.setNumber) : undefined;
              const somBucketMeta = somSetMeta ? getSomoccharitoBucketMeta(somSetMeta.bucketId) : undefined;
              const setHubBackLabel = view.fav
                ? 'Back to Favourites'
                : isMultiSetIdiomLetter && idiomLetterMeta
                ? `Back to Letter ${idiomLetterMeta.letter}`
                : prepLetterMeta
                ? `Back to ${prepLetterMeta.displayLabel}`
                : isMultiSetGvLetter && gvLetterMeta
                ? `Back to Letter ${gvLetterMeta.letter}`
                : owsGenreMeta
                ? `Back to ${owsGenreMeta.shortTitle}`
                : bagBucketMeta
                ? `Back to ${bagBucketMeta.displayLabel}`
                : ekBucketMeta
                ? `Back to ${ekBucketMeta.displayLabel}`
                : bipBucketMeta
                ? `Back to ${bipBucketMeta.displayLabel}`
                : shobBucketMeta
                ? `Back to ${shobBucketMeta.displayLabel}`
                : somarthokBucketMeta
                ? `Back to ${somarthokBucketMeta.displayLabel}`
                : somBucketMeta
                ? `Back to ${somBucketMeta.displayLabel}`
                : view.sourceId === 'idioms' || view.sourceId === 'foreign'
                ? 'Back to Idioms & Phrases'
                : view.sourceId === 'prepositions'
                ? 'Back to Appropriate Preposition'
                : view.sourceId === 'groupverbs'
                ? 'Back to Phrasal Verbs'
                : view.sourceId === 'oneword'
                ? 'Back to One Word Substitution'
                : view.sourceId === 'bagdhara'
                ? 'Back to বাগধারা'
                : view.sourceId === 'ekkothay'
                ? 'Back to এক কথায় প্রকাশ'
                : view.sourceId === 'biporit'
                ? 'Back to বিপরীত শব্দ'
                : view.sourceId === 'shobdartho'
                ? 'Back to শব্দার্থ'
                : view.sourceId === 'somarthok'
                ? 'Back to সমার্থক শব্দ'
                : view.sourceId === 'somoccharito'
                ? 'Back to সমোচ্চারিত শব্দ'
                : 'Back to Set List';

              return (
                <div className="inner-hub-wrap">
                  <SetHubView
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    isFavouritesSet={Boolean(view.fav)}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    backLabel={setHubBackLabel}
                    onBackToHome={() => {
                      if (view.fav) {
                        navigateTo({ type: 'fav_hub', sourceId: view.sourceId });
                      } else if (isMultiSetIdiomLetter && idiomLetterMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'idioms', letter: idiomLetterMeta.letter });
                      } else if (prepLetterMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'prepositions', letter: prepLetterMeta.letter });
                      } else if (isMultiSetGvLetter && gvLetterMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'groupverbs', letter: gvLetterMeta.letter });
                      } else if (owsGenreMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'oneword', letter: owsGenreMeta.genreId });
                      } else if (bagBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'bagdhara', letter: bagBucketMeta.bucketId });
                      } else if (ekBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'ekkothay', letter: ekBucketMeta.bucketId });
                      } else if (bipBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'biporit', letter: bipBucketMeta.bucketId });
                      } else if (shobBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'shobdartho', letter: shobBucketMeta.bucketId });
                      } else if (somarthokBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'somarthok', letter: somarthokBucketMeta.bucketId });
                      } else if (somBucketMeta) {
                        navigateTo({ type: 'letter_hub', sourceId: 'somoccharito', letter: somBucketMeta.bucketId });
                      } else {
                        handleSelectSource(view.sourceId === 'foreign' ? 'idioms' : view.sourceId);
                        handleGoHome();
                      }
                    }}
                    onStartStudy={() => handleStartStudy(view.sourceId, view.setNumber, view.fav)}
                    onStartPractice={() => handleStartPractice(view.sourceId, view.setNumber, view.fav)}
                    progress={progress}
                    favourites={favourites}
                  />
                </div>
              );
            })()}

            {view.type === 'study' && (
              <StudyView
                key={`study_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}`}
                sourceId={view.sourceId}
                setNumber={view.setNumber}
                isFavouritesSet={Boolean(view.fav)}
                setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                onBackToSet={() =>
                  navigateTo({ type: 'set_hub', sourceId: view.sourceId, setNumber: view.setNumber, fav: view.fav })
                }
                progress={progress}
                favourites={favourites}
              />
            )}

            {view.type === 'phrasal_revision' && (
              <PhrasalRevisionView
                key={`phrasal_revision_${view.letter}`}
                letter={view.letter}
                backLabel={`Back to Letter ${view.letter}`}
                onBack={() =>
                  navigateTo({ type: 'letter_hub', sourceId: 'groupverbs', letter: view.letter })
                }
              />
            )}

            {view.type === 'practice_hub' && (
              <div className="inner-hub-wrap">
                <PracticeHub
                  sourceId={view.sourceId}
                  setNumber={view.setNumber}
                  setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                  favouriteWordCount={
                    view.fav
                      ? getFavouriteSetSize(favourites.getFavouriteCount(view.sourceId), view.setNumber)
                      : undefined
                  }
                  favouriteIds={view.fav ? favourites.getSourceFavouriteIds(view.sourceId) : undefined}
                  onBackToSet={() =>
                    navigateTo({ type: 'set_hub', sourceId: view.sourceId, setNumber: view.setNumber, fav: view.fav })
                  }
                  onSelectMode={(mode) => handleSelectPracticeMode(view.sourceId, view.setNumber, mode, view.fav)}
                />
              </div>
            )}

            {view.type === 'practice_drill' && (() => {
              const isSingleMode = getSourcePracticeModes(view.sourceId).length === 1;
              const onBack = () => handleBackFromPracticeDrill(view.sourceId, view.setNumber, view.fav);
              return (
              <>
                {view.mode === 'meaning' && (
                  <FindMeaningMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    returnsToSet={isSingleMode}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
                {view.mode === 'sentence' && (
                  <SentenceCompletionMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    returnsToSet={isSingleMode}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
                {view.mode === 'multi_synonym' && (
                  <MultiSynonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
                {view.mode === 'single_synonym' && (
                  <SingleSynonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
                {view.mode === 'single_antonym' && (
                  <SingleAntonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
                {view.mode === 'bangla_mcq' && (
                  <BanglaQuizMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSourceSetLabel(view.sourceId, view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    returnsToSet={isSingleMode}
                    favourites={favourites}
                    onBackToHub={onBack}
                  />
                )}
              </>
              );
            })()}
          </>
        )}
      </main>

      <footer className="app-footer">
        Vocabulary Pro · Active-recall vocabulary training
      </footer>
    </div>
  );
};

export default App;
