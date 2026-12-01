import React, { Suspense, lazy, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { VocabSourceId } from './data/vocabSchema';
import { getFavouriteSetSize } from './data/favourites';
import { useStudyProgress } from './hooks/useStudyProgress';
import { useFavourites } from './hooks/useFavourites';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import type { PracticeModeId } from './components/practice/PracticeHub';

const FavouritesHubView = lazy(() =>
  import('./components/FavouritesHubView').then(m => ({ default: m.FavouritesHubView }))
);
const SetHubView = lazy(() =>
  import('./components/SetHubView').then(m => ({ default: m.SetHubView }))
);
const StudyView = lazy(() =>
  import('./components/StudyView').then(m => ({ default: m.StudyView }))
);
const PracticeHub = lazy(() =>
  import('./components/practice/PracticeHub').then(m => ({ default: m.PracticeHub }))
);
const FindMeaningMode = lazy(() =>
  import('./components/practice/FindMeaningMode').then(m => ({ default: m.FindMeaningMode }))
);
const SentenceCompletionMode = lazy(() =>
  import('./components/practice/SentenceCompletionMode').then(m => ({ default: m.SentenceCompletionMode }))
);
const MultiSynonymMode = lazy(() =>
  import('./components/practice/MultiSynonymMode').then(m => ({ default: m.MultiSynonymMode }))
);
const SingleSynonymMode = lazy(() =>
  import('./components/practice/SingleSynonymMode').then(m => ({ default: m.SingleSynonymMode }))
);
const SingleAntonymMode = lazy(() =>
  import('./components/practice/SingleAntonymMode').then(m => ({ default: m.SingleAntonymMode }))
);

const ViewFallback: React.FC = () => (
  <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
    Loading view...
  </div>
);

type AppView =
  | { type: 'home' }
  | { type: 'fav_hub'; sourceId: VocabSourceId }
  | { type: 'set_hub'; sourceId: VocabSourceId; setNumber: number; fav?: boolean }
  | { type: 'study'; sourceId: VocabSourceId; setNumber: number; fav?: boolean }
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

function getViewKey(v: AppView, source: VocabSourceId): string {
  switch (v.type) {
    case 'home':
      return `home_${source}`;
    case 'fav_hub':
      return `fav_hub_${v.sourceId}`;
    case 'set_hub':
      return `${v.fav ? 'fav_' : ''}set_hub_${v.sourceId}_${v.setNumber}`;
    case 'study':
      return `${v.fav ? 'fav_' : ''}study_${v.sourceId}_${v.setNumber}`;
    case 'practice_hub':
      return `${v.fav ? 'fav_' : ''}practice_hub_${v.sourceId}_${v.setNumber}`;
    case 'practice_drill':
      return `${v.fav ? 'fav_' : ''}drill_${v.sourceId}_${v.setNumber}_${v.mode}`;
  }
}

const formatSetLabel = (setNumber: number, fav?: boolean) =>
  fav ? `Favourites Set ${setNumber}` : `Set ${setNumber}`;

export const App: React.FC = () => {
  const [view, setView] = useState<AppView>({ type: 'home' });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activeSource, setActiveSource] = useState<VocabSourceId>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_active_source');
      if (saved === 'gre333' || saved === 'wordsmart1' || saved === 'wordsmart2') {
        return saved as VocabSourceId;
      }
    } catch {
      // ignore
    }
    return 'gre333';
  });
  const progress = useStudyProgress();
  const favourites = useFavourites();

  const scrollPositions = useRef<Record<string, number>>(loadSavedScrolls());
  const isRestoringRef = useRef<boolean>(false);
  const currentKey = getViewKey(view, activeSource);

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
    if (sourceId !== activeSource) {
      scrollPositions.current[currentKey] = window.scrollY;
      saveScrolls(scrollPositions.current);
    }
    setActiveSource(sourceId);
    try {
      localStorage.setItem('vocab_builder_active_source', sourceId);
    } catch (e) {
      console.error(e);
    }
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

  const handleStartStudy = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    handleSelectSource(sourceId);
    navigateTo({ type: 'study', sourceId, setNumber, fav });
  };

  const handleStartPractice = (sourceId: VocabSourceId, setNumber: number, fav?: boolean) => {
    handleSelectSource(sourceId);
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
      <Header
        onGoHome={handleGoHome}
        showMenuButton={view.type === 'home'}
        isDrawerOpen={isDrawerOpen}
        onOpenDrawer={() => setIsDrawerOpen(true)}
      />

      <main className="app-main">
        {view.type === 'home' && (
          <HomeView
            activeSource={activeSource}
            onSelectSource={handleSelectSource}
            onSelectSet={handleSelectSet}
            onOpenFavourites={handleOpenFavourites}
            progress={progress}
            favourites={favourites}
            isDrawerOpen={isDrawerOpen}
            onCloseDrawer={() => setIsDrawerOpen(false)}
          />
        )}

        {view.type !== 'home' && (
          <Suspense fallback={<ViewFallback />}>
            {view.type === 'fav_hub' && (
              <div className="inner-hub-wrap">
                <FavouritesHubView
                  sourceId={view.sourceId}
                  favourites={favourites}
                  onBackToHome={() => {
                    handleSelectSource(view.sourceId);
                    handleGoHome();
                  }}
                  onSelectFavSet={(setNumber) => handleSelectSet(view.sourceId, setNumber, true)}
                />
              </div>
            )}

            {view.type === 'set_hub' && (
              <div className="inner-hub-wrap">
                <SetHubView
                  sourceId={view.sourceId}
                  setNumber={view.setNumber}
                  isFavouritesSet={Boolean(view.fav)}
                  setLabel={formatSetLabel(view.setNumber, view.fav)}
                  onBackToHome={() => {
                    if (view.fav) {
                      navigateTo({ type: 'fav_hub', sourceId: view.sourceId });
                    } else {
                      handleSelectSource(view.sourceId);
                      handleGoHome();
                    }
                  }}
                  onStartStudy={() => handleStartStudy(view.sourceId, view.setNumber, view.fav)}
                  onStartPractice={() => handleStartPractice(view.sourceId, view.setNumber, view.fav)}
                  progress={progress}
                  favourites={favourites}
                />
              </div>
            )}

            {view.type === 'study' && (
              <StudyView
                key={`study_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}`}
                sourceId={view.sourceId}
                setNumber={view.setNumber}
                isFavouritesSet={Boolean(view.fav)}
                setLabel={formatSetLabel(view.setNumber, view.fav)}
                onBackToSet={() =>
                  navigateTo({ type: 'set_hub', sourceId: view.sourceId, setNumber: view.setNumber, fav: view.fav })
                }
                progress={progress}
                favourites={favourites}
              />
            )}

            {view.type === 'practice_hub' && (
              <div className="inner-hub-wrap">
                <PracticeHub
                  sourceId={view.sourceId}
                  setNumber={view.setNumber}
                  setLabel={formatSetLabel(view.setNumber, view.fav)}
                  favouriteWordCount={
                    view.fav
                      ? getFavouriteSetSize(favourites.getFavouriteCount(view.sourceId), view.setNumber)
                      : undefined
                  }
                  onBackToSet={() =>
                    navigateTo({ type: 'set_hub', sourceId: view.sourceId, setNumber: view.setNumber, fav: view.fav })
                  }
                  onSelectMode={(mode) => handleSelectPracticeMode(view.sourceId, view.setNumber, mode, view.fav)}
                />
              </div>
            )}

            {view.type === 'practice_drill' && (
              <>
                {view.mode === 'meaning' && (
                  <FindMeaningMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSetLabel(view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={() =>
                      navigateTo({
                        type: 'practice_hub',
                        sourceId: view.sourceId,
                        setNumber: view.setNumber,
                        fav: view.fav
                      })
                    }
                  />
                )}
                {view.mode === 'sentence' && (
                  <SentenceCompletionMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSetLabel(view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={() =>
                      navigateTo({
                        type: 'practice_hub',
                        sourceId: view.sourceId,
                        setNumber: view.setNumber,
                        fav: view.fav
                      })
                    }
                  />
                )}
                {view.mode === 'multi_synonym' && (
                  <MultiSynonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSetLabel(view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={() =>
                      navigateTo({
                        type: 'practice_hub',
                        sourceId: view.sourceId,
                        setNumber: view.setNumber,
                        fav: view.fav
                      })
                    }
                  />
                )}
                {view.mode === 'single_synonym' && (
                  <SingleSynonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSetLabel(view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={() =>
                      navigateTo({
                        type: 'practice_hub',
                        sourceId: view.sourceId,
                        setNumber: view.setNumber,
                        fav: view.fav
                      })
                    }
                  />
                )}
                {view.mode === 'single_antonym' && (
                  <SingleAntonymMode
                    key={`drill_${view.fav ? 'fav_' : ''}${view.sourceId}_${view.setNumber}_${view.mode}`}
                    sourceId={view.sourceId}
                    setNumber={view.setNumber}
                    setLabel={formatSetLabel(view.setNumber, view.fav)}
                    isFavouritesSet={Boolean(view.fav)}
                    favourites={favourites}
                    onBackToHub={() =>
                      navigateTo({
                        type: 'practice_hub',
                        sourceId: view.sourceId,
                        setNumber: view.setNumber,
                        fav: view.fav
                      })
                    }
                  />
                )}
              </>
            )}
          </Suspense>
        )}
      </main>

      <footer className="app-footer">
        Vocabulary Pro · Active-recall vocabulary training
      </footer>
    </div>
  );
};

export default App;
