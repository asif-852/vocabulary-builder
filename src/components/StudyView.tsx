import React, { useState, useEffect, useCallback, useRef } from 'react';
import { VocabWord, VocabSourceId } from '../data/vocabSchema';
import {
  isGroupVerbSource,
  isOneWordSource,
  isPhraseSource,
  isPrepositionSource,
  isBagdharaSource,
  isEkkothaySource,
  isBiporitSource,
  isShobdarthoSource,
  isSomarthokSource,
  isSomoccharitoSource
} from '../data/catalog';
import {
  formatPrepositionDisplay,
  getSlotTooltip,
  parsePrepositionPattern
} from '../utils/prepositionPattern';
import { useSetWords } from '../hooks/useSetWords';
import { useStudyProgress } from '../hooks/useStudyProgress';
import type { FavouritesApi } from '../hooks/useFavourites';
import { DataLoadState } from './DataLoadState';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Minus, Plus, Star, Volume2 } from 'lucide-react';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(
    target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
  );
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('button, a, [role="button"], [role="checkbox"]'))
  );
}

function hasOpenOverlay(): boolean {
  return Boolean(document.querySelector('[role="alertdialog"], [role="menu"]'));
}

interface StudyViewProps {
  sourceId: VocabSourceId;
  setNumber: number;
  isFavouritesSet?: boolean;
  setLabel: string;
  onBackToSet: () => void;
  progress: ReturnType<typeof useStudyProgress>;
  favourites: FavouritesApi;
}

export const StudyView: React.FC<StudyViewProps> = (props) => {
  const favIds = props.isFavouritesSet
    ? props.favourites.getSourceFavouriteIds(props.sourceId)
    : undefined;
  const { words, loading, error, retry } = useSetWords(
    props.sourceId,
    props.setNumber,
    favIds ? { favouriteIds: favIds, freezeFavourites: true } : undefined
  );

  if (loading || error) {
    return (
      <DataLoadState
        loading={loading}
        error={error}
        onRetry={retry}
        onBack={props.onBackToSet}
        backLabel="Back to Set"
      />
    );
  }

  if (isOneWordSource(props.sourceId)) {
    return <OneWordStudyViewContent {...props} words={words} />;
  }

  if (isBagdharaSource(props.sourceId)) {
    return <BagdharaStudyViewContent {...props} words={words} />;
  }

  if (isEkkothaySource(props.sourceId)) {
    return <EkkothayStudyViewContent {...props} words={words} />;
  }

  if (isBiporitSource(props.sourceId)) {
    return <BiporitStudyViewContent {...props} words={words} />;
  }

  if (isShobdarthoSource(props.sourceId)) {
    return <ShobdarthoStudyViewContent {...props} words={words} />;
  }

  if (isSomarthokSource(props.sourceId)) {
    return <SomarthokStudyViewContent {...props} words={words} />;
  }

  if (isSomoccharitoSource(props.sourceId)) {
    return <SomoccharitoStudyViewContent {...props} words={words} />;
  }

  return <StudyViewContent {...props} words={words} />;
};

const OWS_CARD_SIZE = 5;
type OwsRecallMode = 'exam' | 'meaning';

const OneWordStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo<VocabWord[][]>(() => {
    const out: VocabWord[][] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      out.push(words.slice(i, i + OWS_CARD_SIZE));
    }
    return out;
  }, [words]);

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return Math.floor(parsed / OWS_CARD_SIZE);
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? Math.floor(firstUnstudied / OWS_CARD_SIZE) : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [recallMode, setRecallMode] = useState<OwsRecallMode>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_ows_recall_mode');
      return saved === 'meaning' ? 'meaning' : 'exam';
    } catch {
      return 'exam';
    }
  });
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cardIndex, cards.length]);

  useEffect(() => {
    if (isFavouritesSet || cards.length === 0) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(cardIndex * OWS_CARD_SIZE)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, cardIndex, cards.length, isFavouritesSet]);

  const cardWords: VocabWord[] = cards[cardIndex] ?? [];

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedRowIds(new Set());
  }, [persistExplanationPref]);

  const handleChangeRecallMode = useCallback((mode: OwsRecallMode) => {
    setRecallMode(mode);
    setRevealedRowIds(new Set());
    try {
      localStorage.setItem('vocab_builder_ows_recall_mode', mode);
    } catch {
      // ignore
    }
  }, []);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (cardWords.length === 0 || explanationOn) return;

      setRevealedRowIds(prev => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (cardWords.every(w => next.has(w.id))) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [cardWords, explanationOn, persistExplanationPref]
  );

  const handleToggleRowFavourite = useCallback(
    (wordId: string) => {
      const wasFav = favourites.isFavourite(wordId);
      favourites.toggleFavourite(wordId);
      setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
    },
    [favourites]
  );

  const handleNext = useCallback(() => {
    if (cardWords.length > 0 && !isFavouritesSet) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No entries found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = cardIndex * OWS_CARD_SIZE + 1;
  const endEntryNum = startEntryNum + cardWords.length - 1;
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          {setLabel} | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Answer (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Answer on' : 'Answer off'}</span>
        </button>
      </div>

      {/* 5-Entry Batch Study Card */}
      <div className="study-card ows-study-card">
        {/* Card Header: Entry Range & Study Direction Switch */}
        <div className="ows-card-toolbar has-mode-switch">
          <span className="ows-toolbar-label">
            Entries {startEntryNum}–{endEntryNum} of {words.length}
          </span>
          <div
            className={`ows-mode-switch ${explanationOn ? 'is-disabled' : ''}`}
            role="group"
            aria-label="Study direction"
            title={explanationOn ? 'Turn off Answer to switch study direction' : undefined}
          >
            <button
              type="button"
              className={`ows-mode-btn ${recallMode === 'exam' ? 'active' : ''}`}
              aria-pressed={recallMode === 'exam'}
              disabled={explanationOn}
              onClick={() => handleChangeRecallMode('exam')}
            >
              Explanation → Word
            </button>
            <button
              type="button"
              className={`ows-mode-btn ${recallMode === 'meaning' ? 'active' : ''}`}
              aria-pressed={recallMode === 'meaning'}
              disabled={explanationOn}
              onClick={() => handleChangeRecallMode('meaning')}
            >
              Word → Meaning
            </button>
          </div>
        </div>

        {/* 1-5 Numbered Rows */}
        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);

            return (
              <div
                key={w.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div
                  className="ows-row-main"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  {/* Line 1: Core Word + (Bangla meaning) */}
                  {recallMode === 'exam' ? (
                    <div className="ows-reveal-slot">
                      <div
                        className={`ows-head-line ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        <span className="ows-word">{w.word}</span>
                        {w.meaningBn && (
                          <span className="bangla-text ows-bn">({w.meaningBn})</span>
                        )}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  ) : (
                    <div className="ows-head-line">
                      <span className="ows-word">{w.word}</span>
                      {w.meaningBn && (
                        <span
                          className={`bangla-text ows-bn ${!revealed ? 'ows-inline-hidden' : ''}`}
                          aria-hidden={!revealed}
                        >
                          ({w.meaningBn})
                        </span>
                      )}
                    </div>
                  )}

                  {/* Line 2: Detailed Explanation */}
                  {recallMode === 'exam' ? (
                    <div className="ows-def">{w.meaningEn}</div>
                  ) : (
                    <div className="ows-reveal-slot">
                      <div
                        className={`ows-def ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {w.meaningEn}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

interface EkkothayCard {
  words: VocabWord[];
  offset: number;
  themeOffset: number;
  themeTotal: number;
  theme: string;
}

function buildEkkothayCards(words: VocabWord[], isFavouritesSet: boolean): EkkothayCard[] {
  if (words.length === 0) return [];
  if (isFavouritesSet) {
    const out: EkkothayCard[] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      const slice = words.slice(i, i + OWS_CARD_SIZE);
      const themes = new Set(slice.map(w => w.themeBn || 'বিবিধ'));
      out.push({
        words: slice,
        offset: i,
        themeOffset: i,
        themeTotal: words.length,
        theme: themes.size === 1 ? Array.from(themes)[0] : 'বিভিন্ন বিষয়'
      });
    }
    return out;
  }

  const themeGroups = new Map<string, VocabWord[]>();
  for (const w of words) {
    const t = w.themeBn || 'বিবিধ';
    const existing = themeGroups.get(t);
    if (existing) {
      existing.push(w);
    } else {
      themeGroups.set(t, [w]);
    }
  }

  const orderedRuns: [string, VocabWord[]][] = [];
  for (const [t, list] of themeGroups.entries()) {
    if (t !== 'বিবিধ') orderedRuns.push([t, list]);
  }
  const bibidhList = themeGroups.get('বিবিধ');
  if (bibidhList) {
    orderedRuns.push(['বিবিধ', bibidhList]);
  }

  const cards: EkkothayCard[] = [];
  let offset = 0;
  for (const [t, run] of orderedRuns) {
    const sizes: number[] = [];
    let rem = run.length;
    while (rem > 0) {
      if (rem <= 5) {
        sizes.push(rem);
        rem = 0;
      } else if (rem === 6) {
        sizes.push(3, 3);
        rem = 0;
      } else {
        sizes.push(5);
        rem -= 5;
      }
    }
    let pos = 0;
    for (const sz of sizes) {
      cards.push({
        words: run.slice(pos, pos + sz),
        offset,
        themeOffset: pos,
        themeTotal: run.length,
        theme: t
      });
      pos += sz;
      offset += sz;
    }
  }
  return cards;
}

const formatEkkothayTheme = (theme?: string): string => {
  if (!theme) return 'বিবিধ';
  if (theme === 'বিবিধ' || theme === 'বিভিন্ন বিষয়') return theme;
  return `থিম: ${theme}`;
};

const EkkothayStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo(
    () => buildEkkothayCards(words, isFavouritesSet),
    [words, isFavouritesSet]
  );

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          const foundIdx = cards.findIndex(
            c => parsed >= c.offset && parsed < c.offset + c.words.length
          );
          if (foundIdx >= 0) return foundIdx;
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudiedIdx = cards.findIndex(c => c.words.some(w => !progress.isWordStudied(w.id)));
    return firstUnstudiedIdx >= 0 ? firstUnstudiedIdx : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cardIndex, cards.length]);

  const currentCard = cards[cardIndex];
  const cardWords: VocabWord[] = currentCard?.words ?? [];

  useEffect(() => {
    if (isFavouritesSet || !currentCard) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(currentCard.offset)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, currentCard, isFavouritesSet]);

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedRowIds(new Set());
  }, [persistExplanationPref]);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (cardWords.length === 0 || explanationOn) return;

      setRevealedRowIds(prev => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (cardWords.every(w => next.has(w.id))) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [cardWords, explanationOn, persistExplanationPref]
  );

  const handleToggleRowFavourite = useCallback(
    (wordId: string) => {
      const wasFav = favourites.isFavourite(wordId);
      favourites.toggleFavourite(wordId);
      setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
    },
    [favourites]
  );

  const handleNext = useCallback(() => {
    if (cardWords.length > 0 && !isFavouritesSet) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || !currentCard || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No entries found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = currentCard.themeOffset + 1;
  const endEntryNum = currentCard.themeOffset + cardWords.length;
  const totalGroupEntries = currentCard.themeTotal;
  const cardTheme = currentCard.theme;
  const isMixedFavCard = cardTheme === 'বিভিন্ন বিষয়';
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Answer (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Answer on' : 'Answer off'}</span>
        </button>
      </div>

      {/* 5-Entry Thematic Batch Study Card */}
      <div className="study-card ows-study-card">
        <div className="ows-card-toolbar ek-card-toolbar">
          <div className="ows-toolbar-left">
            <span className="ows-toolbar-label">
              {totalGroupEntries !== words.length && cardTheme !== 'বিবিধ' && cardTheme !== 'বিভিন্ন বিষয়'
                ? startEntryNum === endEntryNum
                  ? `Theme entry ${startEntryNum} of ${totalGroupEntries}`
                  : `Theme entries ${startEntryNum}–${endEntryNum} of ${totalGroupEntries}`
                : startEntryNum === endEntryNum
                ? `Entry ${startEntryNum} of ${totalGroupEntries}`
                : `Entries ${startEntryNum}–${endEntryNum} of ${totalGroupEntries}`}
            </span>
          </div>
          <div className="ows-toolbar-right">
            <span className="ek-theme-pill bangla-text">{formatEkkothayTheme(cardTheme)}</span>
          </div>
        </div>

        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);

            return (
              <div
                key={w.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div
                  className="ek-row-grid"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  <div className="ek-phrase-col">
                    <div className="ek-phrase-text bangla-text">{w.meaningBn}</div>
                    {isMixedFavCard && w.themeBn && (
                      <span className="ek-theme-pill-sm bangla-text">{formatEkkothayTheme(w.themeBn)}</span>
                    )}
                  </div>

                  <div className="ek-word-col">
                    <div className="ows-reveal-slot">
                      <div
                        className={`ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        <div className="ek-target-wrap">
                          <span className="ek-arrow" aria-hidden="true">→</span>
                          <span className="ek-word-pill bangla-text">{w.word}</span>
                        </div>
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const BagdharaStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo<VocabWord[][]>(() => {
    const out: VocabWord[][] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      out.push(words.slice(i, i + OWS_CARD_SIZE));
    }
    return out;
  }, [words]);

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return Math.floor(parsed / OWS_CARD_SIZE);
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? Math.floor(firstUnstudied / OWS_CARD_SIZE) : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [explanationOn, setExplanationOn] = useState<boolean>(true);
  const [examplesOn, setExamplesOn] = useState<boolean>(false);
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cards.length, cardIndex]);

  useEffect(() => {
    if (isFavouritesSet || words.length === 0) return;
    try {
      const wordIdx = Math.min(cardIndex * OWS_CARD_SIZE, words.length - 1);
      localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, String(wordIdx));
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, cardIndex, words.length, isFavouritesSet]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 1600);
  }, []);

  const cardWords = cards[cardIndex] ?? [];

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => !prev);
    setRevealedRowIds(new Set());
  }, []);

  const handleRevealRow = useCallback((wordId: string) => {
    if (explanationOn) return;
    setRevealedRowIds(prev => {
      if (prev.has(wordId)) return prev;
      const next = new Set(prev);
      next.add(wordId);
      return next;
    });
  }, [explanationOn]);

  const handleToggleRowFavourite = useCallback((wordId: string) => {
    const wasFav = favourites.isFavourite(wordId);
    favourites.toggleFavourite(wordId);
    showToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
  }, [favourites, showToast]);

  const handleNext = useCallback(() => {
    if (cardWords.length > 0) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No entries found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = cardIndex * OWS_CARD_SIZE + 1;
  const endEntryNum = startEntryNum + cardWords.length - 1;
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Meanings (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Meanings on' : 'Meanings off'}</span>
        </button>
      </div>

      {/* 5-Entry Bagdhara Batch Card */}
      <div className="study-card ows-study-card">
        <div className="ows-card-toolbar">
          <div className="ows-toolbar-left">
            <span className="ows-toolbar-label">
              Entries {startEntryNum}–{endEntryNum} of {words.length}
            </span>
          </div>
          <div className="ows-toolbar-right">
            <button
              type="button"
              className={`bn-quiet-toggle bangla-text ${examplesOn ? 'active' : ''}`}
              aria-pressed={examplesOn}
              onClick={() => setExamplesOn(prev => !prev)}
              title="Show or hide usage sentences"
            >
              বাক্য {examplesOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);
            const exBn = w.examples[0]?.bn;

            return (
              <div
                key={w.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div
                  className="bag-row-grid"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  <div className="bag-head-col">
                    <div className="bn-headword-sm bangla-text">{w.word}</div>
                  </div>
                  <div className="bag-meaning-col">
                    <div className="ows-reveal-slot">
                      <div
                        className={`ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        <div className="bn-meaning-sm bangla-text">{w.meaningBn}</div>
                        {examplesOn && exBn && (
                          <div className="bn-example-line bangla-text">
                            <span className="bn-example-tag">প্রয়োগ:</span> {exBn}
                          </div>
                        )}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const ShobdarthoStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo<VocabWord[][]>(() => {
    const out: VocabWord[][] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      out.push(words.slice(i, i + OWS_CARD_SIZE));
    }
    return out;
  }, [words]);

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return Math.floor(parsed / OWS_CARD_SIZE);
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? Math.floor(firstUnstudied / OWS_CARD_SIZE) : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cardIndex, cards.length]);

  useEffect(() => {
    if (isFavouritesSet || cards.length === 0) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(cardIndex * OWS_CARD_SIZE)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, cardIndex, cards.length, isFavouritesSet]);

  const cardWords: VocabWord[] = cards[cardIndex] ?? [];

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedRowIds(new Set());
  }, [persistExplanationPref]);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (cardWords.length === 0 || explanationOn) return;

      setRevealedRowIds(prev => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (cardWords.every(w => next.has(w.id))) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [cardWords, explanationOn, persistExplanationPref]
  );

  const handleToggleRowFavourite = useCallback(
    (wordId: string) => {
      const wasFav = favourites.isFavourite(wordId);
      favourites.toggleFavourite(wordId);
      setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
    },
    [favourites]
  );

  const handleNext = useCallback(() => {
    if (cardWords.length > 0 && !isFavouritesSet) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No words found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = cardIndex * OWS_CARD_SIZE + 1;
  const endEntryNum = startEntryNum + cardWords.length - 1;
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Meanings (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Meanings on' : 'Meanings off'}</span>
        </button>
      </div>

      {/* 5-Entry Responsive Lexicon Study Card */}
      <div className="study-card ows-study-card">
        <div className="ows-card-toolbar">
          <div className="ows-toolbar-left">
            <span className="ows-toolbar-label">
              Words {startEntryNum}–{endEntryNum} of {words.length}
            </span>
          </div>
        </div>

        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);

            return (
              <div
                key={w.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div
                  className="shob-row-grid"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  <div className="shob-word-col">
                    <div className="bn-headword-sm bangla-text">{w.word}</div>
                  </div>
                  <div className="shob-meaning-col">
                    <div className="ows-reveal-slot">
                      <div
                        className={`bn-meaning-sm bangla-text ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {w.meaningBn}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const SomoccharitoStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo<VocabWord[][]>(() => {
    const out: VocabWord[][] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      out.push(words.slice(i, i + OWS_CARD_SIZE));
    }
    return out;
  }, [words]);

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return Math.floor(parsed / OWS_CARD_SIZE);
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? Math.floor(firstUnstudied / OWS_CARD_SIZE) : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [diffHighlightOn, setDiffHighlightOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_somoccharito_diff_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cardIndex, cards.length]);

  useEffect(() => {
    if (isFavouritesSet || cards.length === 0) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(cardIndex * OWS_CARD_SIZE)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, cardIndex, cards.length, isFavouritesSet]);

  const cardWords: VocabWord[] = cards[cardIndex] ?? [];

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedRowIds(new Set());
  }, [persistExplanationPref]);

  const toggleDiffHighlight = useCallback(() => {
    setDiffHighlightOn(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vocab_builder_somoccharito_diff_pref', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (cardWords.length === 0 || explanationOn) return;

      setRevealedRowIds(prev => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (cardWords.every(w => next.has(w.id))) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [cardWords, explanationOn, persistExplanationPref]
  );

  const handleToggleRowFavourite = useCallback(
    (wordId: string) => {
      const wasFav = favourites.isFavourite(wordId);
      favourites.toggleFavourite(wordId);
      setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
    },
    [favourites]
  );

  const handleNext = useCallback(() => {
    if (cardWords.length > 0 && !isFavouritesSet) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No pairs found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = cardIndex * OWS_CARD_SIZE + 1;
  const endEntryNum = startEntryNum + cardWords.length - 1;
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));
  const cardHasDiff = cardWords.some(
    w => Boolean(w.confusablePair?.first.parts?.[1] || w.confusablePair?.second.parts?.[1])
  );

  const renderTwinWord = (word: string, parts?: [string, string, string]) => {
    if (!parts || !diffHighlightOn || parts[1] === '') {
      return word;
    }
    return (
      <>
        {parts[0]}
        <span className="diff-hi">{parts[1]}</span>
        {parts[2]}
      </>
    );
  };

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Meanings (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Meanings on' : 'Meanings off'}</span>
        </button>
      </div>

      {/* 5-Pair Twin-Contrast Study Card */}
      <div className="study-card ows-study-card">
        <div className="ows-card-toolbar">
          <span className="ows-toolbar-label">
            Pairs {startEntryNum}–{endEntryNum} of {words.length}
          </span>
          <button
            type="button"
            className={`bn-quiet-toggle bangla-text ${diffHighlightOn && cardHasDiff ? 'active' : ''}`}
            aria-pressed={diffHighlightOn && cardHasDiff}
            disabled={!cardHasDiff}
            onClick={toggleDiffHighlight}
            title={
              cardHasDiff
                ? 'Highlight spelling difference between confusable pairs'
                : 'No spelling differences to highlight on this card'
            }
          >
            পার্থক্য চিহ্ন {diffHighlightOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);
            const first = w.confusablePair?.first;
            const second = w.confusablePair?.second;

            return (
              <div
                key={w.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div
                  className="som-pair-grid"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  <div className="som-half">
                    <div className="som-word bangla-text">
                      {renderTwinWord(first?.word ?? w.word, first?.parts)}
                    </div>
                    <div className="ows-reveal-slot">
                      <div
                        className={`som-meaning bangla-text ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {first?.meaningBn ?? w.meaningBn}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  </div>

                  <div className="som-divider" aria-hidden="true" />

                  <div className="som-half">
                    <div className="som-word bangla-text">
                      {renderTwinWord(second?.word ?? '', second?.parts)}
                    </div>
                    <div className="ows-reveal-slot">
                      <div
                        className={`som-meaning bangla-text ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {second?.meaningBn ?? ''}
                      </div>
                      <div
                        className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                        aria-hidden={revealed}
                      >
                        <Eye size={13} />
                        <span>Hidden</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const BiporitStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const cards = React.useMemo<VocabWord[][]>(() => {
    const out: VocabWord[][] = [];
    for (let i = 0; i < words.length; i += OWS_CARD_SIZE) {
      out.push(words.slice(i, i + OWS_CARD_SIZE));
    }
    return out;
  }, [words]);

  const getInitialCardIndex = (): number => {
    if (cards.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return Math.floor(parsed / OWS_CARD_SIZE);
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? Math.floor(firstUnstudied / OWS_CARD_SIZE) : 0;
  };

  const [cardIndex, setCardIndex] = useState<number>(getInitialCardIndex);
  const [glossOn, setGlossOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_biporit_gloss_pref');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cardIndex >= cards.length && cards.length > 0) {
      setCardIndex(cards.length - 1);
    }
  }, [cardIndex, cards.length]);

  useEffect(() => {
    if (isFavouritesSet || cards.length === 0) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(cardIndex * OWS_CARD_SIZE)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, cardIndex, cards.length, isFavouritesSet]);

  const cardWords: VocabWord[] = cards[cardIndex] ?? [];

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedRowIds(new Set());
  }, [persistExplanationPref]);

  const toggleGloss = useCallback(() => {
    setGlossOn(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vocab_builder_biporit_gloss_pref', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (cardWords.length === 0 || explanationOn) return;

      setRevealedRowIds(prev => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (cardWords.every(w => next.has(w.id))) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [cardWords, explanationOn, persistExplanationPref]
  );

  const handleToggleRowFavourite = useCallback(
    (wordId: string) => {
      const wasFav = favourites.isFavourite(wordId);
      favourites.toggleFavourite(wordId);
      setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
    },
    [favourites]
  );

  const handleNext = useCallback(() => {
    if (cardWords.length > 0 && !isFavouritesSet) {
      progress.markMultipleWordsStudied(cardWords.map(w => w.id), true);
    }
    setRevealedRowIds(new Set());
    if (cardIndex < cards.length - 1) {
      setCardIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [cardWords, cardIndex, cards.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (cardIndex > 0) {
      setRevealedRowIds(new Set());
      setCardIndex(prev => prev - 1);
    }
  }, [cardIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= '5') {
        if (e.repeat) return;
        const idx = parseInt(e.key, 10) - 1;
        if (idx < cardWords.length) {
          e.preventDefault();
          handleRevealRow(cardWords[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, cardWords]);

  if (words.length === 0 || cardWords.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No pairs found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const startEntryNum = cardIndex * OWS_CARD_SIZE + 1;
  const endEntryNum = startEntryNum + cardWords.length - 1;
  const cardWordIds = cardWords.map(w => w.id);
  const isCardStudied = cardWordIds.every(id => progress.isWordStudied(id));
  const cardHasVisibleGloss = cardWords.some(
    w =>
      Boolean(w.antonymPair?.leftGloss) ||
      (Boolean(w.antonymPair?.rightGloss) && (explanationOn || revealedRowIds.has(w.id)))
  );

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {cardIndex + 1} of {cards.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Antonyms (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Antonyms on' : 'Antonyms off'}</span>
        </button>
      </div>

      {/* 5-Pair Aligned Split-Row Study Card */}
      <div className="study-card ows-study-card">
        <div className="ows-card-toolbar">
          <div className="ows-toolbar-left">
            <span className="ows-toolbar-label">
              Pairs {startEntryNum}–{endEntryNum} of {words.length}
            </span>
          </div>
          <div className="ows-toolbar-right">
            <button
              type="button"
              className={`bn-quiet-toggle bangla-text ${glossOn && cardHasVisibleGloss ? 'active' : ''}`}
              aria-pressed={glossOn && cardHasVisibleGloss}
              disabled={!cardHasVisibleGloss}
              onClick={toggleGloss}
              title={
                cardHasVisibleGloss
                  ? 'Show or hide micro-gloss for archaic words'
                  : 'No micro-gloss hints available on this card'
              }
            >
              অর্থ ইঙ্গিত {glossOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="bip-col-header bangla-text">
          <span />
          <span>মূল শব্দ</span>
          <span />
          <span className="bip-col-right-label">বিপরীত শব্দ</span>
          <span />
        </div>

        <div className="ows-row-list">
          {cardWords.map((w, idx) => {
            const revealed = explanationOn || revealedRowIds.has(w.id);
            const isFav = favourites.isFavourite(w.id);
            const leftWord = w.antonymPair?.left ?? w.word;
            const rightWord = w.antonymPair?.right ?? w.meaningBn;
            const leftGloss = w.antonymPair?.leftGloss;
            const rightGloss = w.antonymPair?.rightGloss;

            const rightContent = (
              <div className="bip-cell">
                <div className="bip-word-right bangla-text">{rightWord}</div>
                {glossOn && rightGloss && (
                  <div className="bip-gloss bangla-text">{rightGloss}</div>
                )}
              </div>
            );

            return (
              <div
                key={w.id}
                className={`bip-row ${!revealed ? 'is-clickable' : ''}`}
                onClick={!revealed ? () => handleRevealRow(w.id) : undefined}
              >
                <span className="ows-num" aria-hidden="true">
                  {startEntryNum + idx}
                </span>

                <div className="bip-cell">
                  <div className="bip-word-left bangla-text">{leftWord}</div>
                  {glossOn && leftGloss && (
                    <div className="bip-gloss bangla-text">{leftGloss}</div>
                  )}
                </div>

                <span className="bip-sep" aria-hidden="true">↔</span>

                <div
                  className="bip-cell"
                  role={!revealed ? 'button' : undefined}
                  tabIndex={!revealed ? 0 : undefined}
                  aria-label={!revealed ? `Reveal entry ${startEntryNum + idx}` : undefined}
                  onKeyDown={
                    !revealed
                      ? (e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                            e.preventDefault();
                            handleRevealRow(w.id);
                          }
                        }
                      : undefined
                  }
                  style={!revealed ? { borderRadius: '6px' } : undefined}
                >
                  <div className="ows-reveal-slot">
                    <div
                      className={`ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                      aria-hidden={!revealed}
                    >
                      {rightContent}
                    </div>
                    <div
                      className={`ows-reveal-mask ${revealed ? 'is-hidden' : ''}`}
                      aria-hidden={revealed}
                    >
                      <Eye size={13} />
                      <span>Hidden</span>
                    </div>
                  </div>
                </div>

                <div className="ows-row-actions">
                  <button
                    type="button"
                    className={`ows-star-btn ${isFav ? 'starred' : ''}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Remove ${leftWord} from favourites` : `Add ${leftWord} to favourites`}
                    title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRowFavourite(w.id);
                    }}
                  >
                    <Star size={15} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation & Card Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={cardIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: cardIndex === 0 ? 0.4 : 1,
            cursor: cardIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markMultipleWordsStudied(cardWordIds, !isCardStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isCardStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isCardStudied ? '#f0fdf4' : '#ffffff',
              color: isCardStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isCardStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isCardStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isCardStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isCardStudied ? 'Card studied' : 'Mark card as studied'}</span>
            <span className="study-studied-short">{isCardStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{cardIndex === cards.length - 1 ? 'Finish Set' : 'Next'}</span>
          {cardIndex === cards.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function toBengaliDigits(n: number): string {
  return String(n).replace(/\d/g, d => BN_DIGITS[Number(d)] ?? d);
}

const SomarthokStudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {
  const getInitialIndex = (): number => {
    if (words.length === 0 || isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? firstUnstudied : 0;
  };

  const [currentIndex, setCurrentIndex] = useState<number>(getInitialIndex);
  const [letterHintOn, setLetterHintOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_somarthok_hint_pref');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [revealedChipIndices, setRevealedChipIndices] = useState<Set<number>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (currentIndex >= words.length && words.length > 0) {
      setCurrentIndex(words.length - 1);
    }
  }, [currentIndex, words.length]);

  useEffect(() => {
    if (isFavouritesSet || words.length === 0) return;
    try {
      localStorage.setItem(
        `vocab_builder_study_idx_${sourceId}_${setNumber}`,
        String(currentIndex)
      );
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, currentIndex, words.length, isFavouritesSet]);

  const currentWord: VocabWord | undefined = words[currentIndex];
  const synItems = currentWord?.synonymGroup?.items ?? [];

  const persistExplanationPref = useCallback((val: boolean) => {
    try {
      localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      persistExplanationPref(next);
      return next;
    });
    setRevealedChipIndices(new Set());
  }, [persistExplanationPref]);

  const toggleLetterHint = useCallback(() => {
    setLetterHintOn(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vocab_builder_somarthok_hint_pref', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleRevealChip = useCallback(
    (idx: number) => {
      if (synItems.length === 0 || explanationOn) return;
      setRevealedChipIndices(prev => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        if (next.size >= synItems.length) {
          setExplanationOn(true);
          persistExplanationPref(true);
          return new Set();
        }
        return next;
      });
    },
    [synItems.length, explanationOn, persistExplanationPref]
  );

  const handleToggleFavourite = useCallback(() => {
    if (!currentWord) return;
    const wasFav = favourites.isFavourite(currentWord.id);
    favourites.toggleFavourite(currentWord.id);
    setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
  }, [currentWord, favourites]);

  const handleNext = useCallback(() => {
    if (currentWord && !isFavouritesSet) {
      progress.markWordStudied(currentWord.id, true);
    }
    setRevealedChipIndices(new Set());
    if (currentIndex < words.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [currentWord, currentIndex, words.length, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setRevealedChipIndices(new Set());
      setCurrentIndex(prev => prev - 1);
    }
  }, [currentIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'f' || e.key === 'F') {
        if (e.repeat) return;
        e.preventDefault();
        handleToggleFavourite();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleToggleFavourite]);

  if (!currentWord) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No words found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const isFav = favourites.isFavourite(currentWord.id);
  const isStudied = progress.isWordStudied(currentWord.id);
  const hasCoreChips = synItems.some(item => Boolean(item.core));
  const trap = currentWord.synonymGroup?.trap;
  const revealedCount = explanationOn ? synItems.length : revealedChipIndices.size;
  const letterHintAvailable =
    !explanationOn &&
    revealedCount < synItems.length &&
    synItems.some(item => Boolean(item.hint));

  return (
    <div className="study-view-shell">
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        <div className="study-top-info">
          <span className="bangla-text">{setLabel}</span> | Card {currentIndex + 1} of {words.length}
        </div>

        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title="Toggle Synonyms (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Synonyms on' : 'Synonyms off'}</span>
        </button>
      </div>

      {/* Single-Headword Synonym Chip Cloud Card */}
      <div className="study-card">
        <button
          type="button"
          onClick={handleToggleFavourite}
          aria-pressed={isFav}
          aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
          title={isFav ? 'Remove from favourites (F)' : 'Add to favourites (F)'}
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: isFav ? '#fffbeb' : '#ffffff',
            border: `1px solid ${isFav ? '#fcd34d' : 'var(--border-color)'}`,
            transition: 'background-color 0.15s, border-color 0.15s'
          }}
        >
          <Star size={18} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
        </button>

        <div className="syn-head-row">
          <h2 className="syn-headword bangla-text">{currentWord.word}</h2>
          <span className="syn-count-badge bangla-text">
            {toBengaliDigits(synItems.length)}টি প্রতিশব্দ
          </span>
        </div>

        <div className="syn-control-strip">
          {explanationOn ? (
            hasCoreChips ? (
              <div className="syn-legend bangla-text">
                <span className="syn-core-dot" aria-hidden="true" />
                <span>পরীক্ষায় বেশি আসে</span>
              </div>
            ) : (
              <div className="syn-legend bangla-text">
                <span>সমার্থক শব্দসমূহ</span>
              </div>
            )
          ) : (
            <div className="syn-legend bangla-text">
              <span>{revealedCount} / {synItems.length} revealed · চিপে ট্যাপ করুন</span>
            </div>
          )}

          <button
            type="button"
            className={`bn-quiet-toggle bangla-text ${letterHintOn && letterHintAvailable ? 'active' : ''}`}
            aria-pressed={letterHintOn && letterHintAvailable}
            disabled={!letterHintAvailable}
            onClick={toggleLetterHint}
            title={
              letterHintAvailable
                ? 'Show first letter inside hidden synonym chips'
                : 'Turn off Synonyms to use first-letter hints'
            }
          >
            অক্ষর ইঙ্গিত {letterHintOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="syn-chip-cloud">
          {synItems.map((syn, idx) => {
            const revealed = explanationOn || revealedChipIndices.has(idx);
            const maskText = letterHintOn && syn.hint ? `${syn.hint}···` : '•••';

            return (
              <button
                key={`${syn.word}-${idx}`}
                type="button"
                className={`syn-chip bangla-text ${revealed ? (syn.core ? 'is-core' : '') : 'is-masked'}`}
                onClick={!revealed ? () => handleRevealChip(idx) : undefined}
                tabIndex={revealed ? -1 : 0}
                aria-label={revealed ? syn.word : `Reveal synonym ${idx + 1}`}
              >
                <span className={`syn-chip-text ${revealed ? '' : 'is-hidden'}`} aria-hidden={!revealed}>
                  {syn.word}
                </span>
                <span className={`syn-chip-mask ${revealed ? 'is-hidden' : ''}`} aria-hidden={revealed}>
                  {maskText}
                </span>
              </button>
            );
          })}
        </div>

        {trap && (
          <div className="syn-trap-box">
            <div
              className={`syn-trap-inner bangla-text ${explanationOn ? '' : 'is-hidden'}`}
              aria-hidden={!explanationOn}
            >
              <span style={{ flexShrink: 0, marginTop: '2px', display: 'inline-flex' }}>
                <AlertCircle size={16} />
              </span>
              <div>
                <strong>বিভ্রান্তি সতর্কতা:</strong> {trap}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation & Studied Toggle */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: currentIndex === 0 ? 0.4 : 1,
            cursor: currentIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markWordStudied(currentWord.id, !isStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isStudied ? '#f0fdf4' : '#ffffff',
              color: isStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isStudied ? 'Marked as studied' : 'Mark as studied'}</span>
            <span className="study-studied-short">{isStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{currentIndex === words.length - 1 ? 'Finish Set' : 'Next'}</span>
          {currentIndex === words.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        Keys: Space or E to toggle {'\u00b7'} F to star {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

const StudyViewContent: React.FC<StudyViewProps & { words: VocabWord[] }> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  onBackToSet,
  progress,
  favourites,
  words
}) => {

  const getInitialIndex = (): number => {
    if (isFavouritesSet) return 0;
    try {
      const saved = localStorage.getItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < words.length) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    // If no saved index, resume at the first unstudied word, or start at 0
    const firstUnstudied = words.findIndex(w => !progress.isWordStudied(w.id));
    return firstUnstudied >= 0 ? firstUnstudied : 0;
  };

  const [currentIndex, setCurrentIndex] = useState<number>(getInitialIndex);
  const [explanationOn, setExplanationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_explanation_pref');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const [activeAudioId, setActiveAudioId] = useState<'word' | number | null>(null);
  const [visibleExamples, setVisibleExamples] = useState<[boolean, boolean]>(() => {
    try {
      const saved = localStorage.getItem('vocab_builder_mobile_example_vis');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 2) {
          return [Boolean(parsed[0]), Boolean(parsed[1])];
        }
      }
    } catch {
      // ignore
    }
    return [true, true];
  });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Save current word index so navigating away and returning preserves the visited word
  useEffect(() => {
    if (isFavouritesSet) return;
    try {
      localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, currentIndex.toString());
    } catch {
      // ignore
    }
  }, [sourceId, setNumber, currentIndex, isFavouritesSet]);

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  // Stop any ongoing speech when navigating between words or when unmounting
  useEffect(() => {
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setActiveAudioId(null);
  }, [currentIndex, explanationOn, ttsSupported]);

  const handleToggleAudio = useCallback((id: 'word' | number, textToSpeak: string) => {
    if (!ttsSupported) return;

    // If any audio is currently playing, clicking any button stops it and returns to idle
    if (activeAudioId !== null) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      setActiveAudioId(null);
      return;
    }

    // Otherwise (idle), start playing the clicked audio
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = 'en-US';
      utterance.rate = id === 'word' ? 0.85 : 0.9;

      utterance.onend = () => {
        setActiveAudioId(null);
      };

      utterance.onerror = () => {
        setActiveAudioId(null);
      };

      setActiveAudioId(id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setActiveAudioId(null);
    }
  }, [activeAudioId, ttsSupported]);

  const currentWord: VocabWord | undefined = words[currentIndex];

  const toggleExplanation = useCallback(() => {
    setExplanationOn(prev => {
      const next = !prev;
      try {
        localStorage.setItem('vocab_builder_explanation_pref', JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  }, []);

  const toggleExampleAt = useCallback((idx: number) => {
    setVisibleExamples(prev => {
      const next: [boolean, boolean] = [
        idx === 0 ? !prev[0] : prev[0],
        idx === 1 ? !prev[1] : prev[1]
      ];
      try {
        localStorage.setItem('vocab_builder_mobile_example_vis', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!next[idx] && activeAudioId === idx) {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        setActiveAudioId(null);
      }
      return next;
    });
  }, [activeAudioId]);

  const handleToggleFavourite = useCallback(() => {
    if (!currentWord) return;
    const wasFav = favourites.isFavourite(currentWord.id);
    favourites.toggleFavourite(currentWord.id);
    setToast(wasFav ? 'Removed from Favourites' : 'Added to Favourites');
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1500);
  }, [currentWord, favourites]);

  const handleNext = useCallback(() => {
    if (currentWord && !isFavouritesSet) {
      progress.markWordStudied(currentWord.id, true);
    }
    if (currentIndex < words.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      // Finished set - reset saved index back to 0 so next study begins fresh
      if (!isFavouritesSet) {
        try {
          localStorage.setItem(`vocab_builder_study_idx_${sourceId}_${setNumber}`, '0');
        } catch {
          // ignore
        }
      }
      onBackToSet();
    }
  }, [currentIndex, words.length, currentWord, progress, onBackToSet, sourceId, setNumber, isFavouritesSet]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  }, [currentIndex]);

  const isPhrase = isPhraseSource(sourceId);
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        hasOpenOverlay()
      ) {
        return;
      }
      if (e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'e' || e.key === 'E') {
        if (e.repeat) return;
        e.preventDefault();
        toggleExplanation();
      } else if (e.key === 'f' || e.key === 'F') {
        if (e.repeat) return;
        e.preventDefault();
        handleToggleFavourite();
      } else if (e.key === 'a' || e.key === 'A') {
        if (e.repeat) return;
        if (
          currentWord &&
          explanationOn &&
          ttsSupported &&
          ((!isPhrase && !isPrep && !isGroupVerb) || Boolean(currentWord.origin))
        ) {
          e.preventDefault();
          handleToggleAudio('word', currentWord.word);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    toggleExplanation,
    handleToggleFavourite,
    handleToggleAudio,
    handleNext,
    handlePrev,
    currentWord,
    explanationOn,
    ttsSupported,
    isPhrase,
    isPrep,
    isGroupVerb
  ]);

  if (!currentWord) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No words found for this set.</p>
        <button type="button" onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const hasWordAudio = (!isPhrase && !isPrep && !isGroupVerb) || Boolean(currentWord.origin);
  const isStudied = progress.isWordStudied(currentWord.id);
  const isFav = favourites.isFavourite(currentWord.id);
  const prepTokens = isPrep ? parsePrepositionPattern(currentWord.pattern, currentWord.word) : [];

  const renderAudioButton = (id: 'word' | number, text: string, label: string, marginTop = false) => {
    const isPlaying = activeAudioId === id;
    const buttonLabel = !ttsSupported
      ? 'Audio not supported in this browser'
      : isPlaying
      ? 'Stop audio'
      : label;
    return (
      <button
        type="button"
        disabled={!ttsSupported}
        onClick={() => handleToggleAudio(id, text)}
        title={buttonLabel}
        aria-label={buttonLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '22px',
          height: '22px',
          borderRadius: '50%',
          backgroundColor: isPlaying ? '#dbeafe' : '#f1f5f9',
          color: isPlaying ? '#2563eb' : '#64748b',
          border: isPlaying ? '1px solid #93c5fd' : '1px solid #e2e8f0',
          cursor: !ttsSupported ? 'not-allowed' : 'pointer',
          opacity: !ttsSupported ? 0.45 : 1,
          flexShrink: 0,
          marginTop: marginTop ? '2px' : undefined,
          transition: 'background-color 0.15s, color 0.15s, border-color 0.15s'
        }}
      >
        <Volume2 size={13} strokeWidth={isPlaying ? 2.5 : 2} />
      </button>
    );
  };

  return (
    <div className="study-view-shell">
      {/* 5.1 Top Control Bar */}
      <div className="study-top-bar">
        {/* Left: Back to Set */}
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        {/* Center: Set X | Word/Phrase/Entry Y of Z */}
        <div className="study-top-info">
          {setLabel} | {isPhrase ? 'Phrase' : isPrep || isGroupVerb ? 'Entry' : 'Word'} {currentIndex + 1} of {words.length}
        </div>

        {/* Right: Explanation / Answer Toggle Switch */}
        <button
          type="button"
          onClick={toggleExplanation}
          className={`pill-button study-top-toggle ${explanationOn ? 'active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: explanationOn ? '#0f172a' : '#ffffff',
            color: explanationOn ? '#ffffff' : '#0f172a',
            borderColor: '#0f172a'
          }}
          title={isPrep ? 'Toggle Answer (Shortcut: Space or E)' : 'Toggle Explanation (Shortcut: Space or E)'}
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>
            {isPrep
              ? explanationOn ? 'Answer on' : 'Answer off'
              : explanationOn ? 'Explanation on' : 'Explanation off'}
          </span>
        </button>
      </div>

      {/* 5.2 The Study Word Card */}
      {/* ZERO-JUMP LAYOUT STABILITY CONTAINER */}
      <div
        className={`study-card ${isPrep ? 'is-prep' : ''} ${!explanationOn ? 'is-tap-reveal' : ''}`}
        onClick={
          !explanationOn
            ? (e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                toggleExplanation();
              }
            : undefined
        }
      >
        <button
          type="button"
          onClick={handleToggleFavourite}
          aria-pressed={isFav}
          aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
          title={isFav ? 'Remove from favourites (F)' : 'Add to favourites (F)'}
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: isFav ? '#fffbeb' : '#ffffff',
            border: `1px solid ${isFav ? '#fcd34d' : 'var(--border-color)'}`,
            transition: 'background-color 0.15s, border-color 0.15s'
          }}
        >
          <Star size={18} color={isFav ? '#f59e0b' : '#94a3b8'} fill={isFav ? '#f59e0b' : 'none'} />
        </button>

        {/* WORD HEADER ROW: English word is anchored at top-left.
            Bangla meaning appears inline beside it when explanation is on.
            Word never jumps! */}
        <div className="study-word-header">
          {isPrep ? (
            <h2 className="prep-expression-heading">
              {prepTokens.map((tok, idx) => {
                if (tok.type === 'prep') {
                  return explanationOn ? (
                    <span key={idx} className="prep-revealed-pill">
                      {formatPrepositionDisplay(tok.value)}
                    </span>
                  ) : (
                    <span key={idx} className="prep-blank" aria-label="hidden preposition">
                      &nbsp;
                    </span>
                  );
                }
                if (tok.type === 'slot') {
                  return (
                    <span
                      key={idx}
                      className="prep-slot-chip"
                      title={getSlotTooltip(tok.value)}
                    >
                      {tok.value}
                    </span>
                  );
                }
                return <span key={idx}>{tok.value}</span>;
              })}
            </h2>
          ) : (
            <h2
              className={isPhrase || isGroupVerb ? 'phrase-expression-heading' : 'vocab-expression-heading'}
            >
              {currentWord.word}
            </h2>
          )}

          {/* Bangla meaning: always placed on the next row below the English headword */}
          {explanationOn && currentWord.meaningBn && (
            <span
              className={
                isPrep
                  ? 'bangla-text prep-bangla-inline'
                  : isPhrase || isGroupVerb
                  ? 'bangla-text phrase-bangla-inline'
                  : 'bangla-text vocab-bangla-inline'
              }
            >
              ({currentWord.meaningBn})
            </span>
          )}
        </div>

        {/* EXPLANATION BODY:
            Hidden or rendered when Explanation is On.
            Because it is placed strictly BELOW the Word Header Row,
            toggling it on/off does not alter the (X, Y) top-left coordinates of currentWord.word! */}
        {explanationOn ? (
          <div className="study-expl-body">
            {/* Metadata Sub-header (POS + pronunciation for vocab books; POS only for prepositions; origin | TTS for foreign phrases) */}
            {!isPhrase && !isPrep && !isGroupVerb ? (
              <div style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 400
              }}>
                <span>{currentWord.partOfSpeech}</span>
                <span>|</span>
                <span style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{currentWord.pronunciationEn}</span>
                {renderAudioButton('word', currentWord.word, `Listen to "${currentWord.word}"`)}
              </div>
            ) : isPrep && currentWord.partOfSpeech ? (
              <div style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 400
              }}>
                <span>{currentWord.partOfSpeech}</span>
              </div>
            ) : currentWord.origin ? (
              <div style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 400
              }}>
                <span style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  padding: '2px 8px',
                  borderRadius: '4px'
                }}>
                  {currentWord.origin}
                </span>
                <span>|</span>
                {renderAudioButton('word', currentWord.word, `Listen to "${currentWord.word}"`)}
              </div>
            ) : null}

            {/* Concise Meaning */}
            <div style={{ fontSize: '1.05rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
              <strong style={{ color: '#0f172a' }}>Meaning: </strong>
              <span>{currentWord.meaningEn}</span>
            </div>

            {/* Synonyms & Antonyms Block */}
            {(currentWord.synonyms.length > 0 || (!isPhrase && !isPrep && !isGroupVerb && (currentWord.antonyms?.length ?? 0) > 0)) && (
              <div className="study-syn-ant-block">
                {currentWord.synonyms.length > 0 && (
                  <div>
                    <strong style={{ color: '#166534' }}>
                      {isPrep ? 'Synonymous Phrases: ' : 'Synonyms: '}
                    </strong>
                    <span style={{ color: '#1f2937' }}>
                      {currentWord.synonyms.join(', ')}
                    </span>
                  </div>
                )}
                {!isPhrase && !isPrep && !isGroupVerb && (currentWord.antonyms?.length ?? 0) > 0 && (
                  <div>
                    <strong style={{ color: '#991b1b' }}>Antonyms: </strong>
                    <span style={{ color: '#1f2937' }}>
                      {currentWord.antonyms!.join(', ')}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Exam Preference Note (higher priority than Compare) or Related Forms (Appropriate Preposition) */}
            {isPrep && currentWord.preferenceNote ? (
              <div className="prep-preference-note">
                Note: {currentWord.preferenceNote}
              </div>
            ) : isPrep && currentWord.relatedForms && currentWord.relatedForms.length > 0 ? (
              <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {currentWord.relatedForms.join(' · ')}
              </div>
            ) : null}

            {/* Contronym Note (vocab books only) */}
            {!isPhrase && !isPrep && !isGroupVerb && currentWord.contronymNote && (
              <div className="prep-preference-note">
                Note: {currentWord.contronymNote}
              </div>
            )}

            {/* Contextual Demo Sentences with Audio (collapsible independently on mobile <= 640px) */}
            {currentWord.examples.length > 0 && (
              <div className="study-ex-block">
                <div className="study-ex-divider">
                  <span className="study-ex-line" aria-hidden="true" />
                  <div className="study-ex-toggle-group">
                    {currentWord.examples.map((_, exIdx) => {
                      const shown = visibleExamples[exIdx] ?? true;
                      const numLabel = currentWord.examples.length > 1 ? ` ${exIdx + 1}` : '';
                      return (
                        <button
                          key={exIdx}
                          type="button"
                          className={`study-ex-toggle-btn ${!shown ? 'is-collapsed' : ''}`}
                          aria-label={`${shown ? 'Hide' : 'Show'} example sentence${numLabel}`}
                          aria-pressed={!shown}
                          title={`${shown ? 'Hide' : 'Show'} sentence${numLabel}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExampleAt(exIdx);
                          }}
                        >
                          {shown ? (
                            <Minus size={13} strokeWidth={2.2} />
                          ) : (
                            <Plus size={13} strokeWidth={2.2} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {currentWord.examples.map((ex, exIdx) => {
                  const shown = visibleExamples[exIdx] ?? true;
                  return (
                    <div key={exIdx} className={`study-ex-item ${!shown ? 'is-mobile-hidden' : ''}`}>
                      {renderAudioButton(exIdx, ex.en, 'Listen to sentence', true)}
                      <div>
                        <span style={{ color: '#0f172a' }}>{ex.en} </span>
                        {ex.bn && (
                          <span className="bangla-text" style={{ color: '#475569' }}>
                            ({ex.bn})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Additional meanings (no sentences) for multi-meaning group verbs */}
            {isGroupVerb && currentWord.otherMeanings && currentWord.otherMeanings.length > 0 && (
              <div className="gv-other-meanings">
                <div className="gv-other-title">Other Meanings</div>
                <ol className="gv-other-list">
                  {currentWord.otherMeanings.map((m, mIdx) => (
                    <li key={mIdx} className="gv-other-item">
                      <span>{m.meaningEn} </span>
                      <span className="bangla-text gv-other-bn">({m.meaningBn})</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ) : (
          /* When explanation is OFF, show optional disambiguator + subtle prompt */
          <>
            {isPrep && currentWord.disambiguator && (
              <div className="prep-disambiguator">
                Sense: {currentWord.disambiguator}
              </div>
            )}
            <div style={{
              marginTop: isPrep && currentWord.disambiguator ? '14px' : '24px',
              color: 'var(--text-muted)',
              fontSize: '0.85rem',
              userSelect: 'none'
            }}>
              <span className="practice-hint-desktop">
                Tap card, press Space / E, or toggle button to reveal {isPrep ? 'answer' : 'meaning'}
              </span>
              <span className="practice-hint-touch">
                Tap card or toggle button to reveal {isPrep ? 'answer' : 'meaning'}
              </span>
            </div>
          </>
        )}
      </div>

      {/* 5.3 Bottom Navigation & Study Progress Tracking */}
      <div className="study-bottom-nav">
        {/* Previous Button */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: currentIndex === 0 ? 0.4 : 1,
            cursor: currentIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        {/* Studied Toggle Pill */}
        {isFavouritesSet ? (
          <div aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={() => progress.markWordStudied(currentWord.id, !isStudied)}
            className="pill-button study-nav-studied"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: 'var(--radius-full)',
              fontWeight: 500,
              border: isStudied ? '1px solid #86efac' : '1px solid var(--border-color)',
              backgroundColor: isStudied ? '#f0fdf4' : '#ffffff',
              color: isStudied ? '#15803d' : 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              border: isStudied ? '1px solid #16a34a' : '1px solid #94a3b8',
              backgroundColor: isStudied ? '#16a34a' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}>
              {isStudied && <Check size={10} strokeWidth={3} />}
            </div>
            <span className="study-studied-full">{isStudied ? 'Marked as studied' : 'Mark as studied'}</span>
            <span className="study-studied-short">{isStudied ? 'Studied' : 'Mark studied'}</span>
          </button>
        )}

        {/* Next / Finish Button */}
        <button
          type="button"
          onClick={handleNext}
          className="pill-button active study-nav-next"
          style={{
            backgroundColor: '#2563eb',
            borderColor: '#2563eb',
            color: '#ffffff',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{currentIndex === words.length - 1 ? 'Finish Set' : 'Next'}</span>
          {currentIndex === words.length - 1 ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </div>

      <div className="practice-kbd-hint">
        {hasWordAudio
          ? `Keys: Space or E to toggle \u00b7 F to star \u00b7 A for audio \u00b7 \u2190 / \u2192 for cards`
          : `Keys: Space or E to toggle \u00b7 F to star \u00b7 \u2190 / \u2192 for cards`}
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.85rem',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
