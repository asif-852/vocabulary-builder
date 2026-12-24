import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Layers } from 'lucide-react';
import type { VocabWord } from '../data/vocabSchema';
import { getSourceWords, isSourceLoaded, loadSourceWords, prefetchBanglaFont } from '../data/index';
import { DataLoadState } from './DataLoadState';

interface PhrasalRevisionViewProps {
  letter: string;
  backLabel: string;
  onBack: () => void;
}

interface RevisionCard {
  id: string;
  baseVerb: string;
  partNumber: number;
  totalParts: number;
  familyTotal: number;
  entries: VocabWord[];
}

const REVISION_CARD_SIZE = 5;
const MIN_FAMILY_SIZE = 3;
const ROMAN_NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];

function toLowerRoman(n: number): string {
  return ROMAN_NUMERALS[n - 1] ?? String(n);
}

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

export const PhrasalRevisionView: React.FC<PhrasalRevisionViewProps> = ({
  letter,
  backLabel,
  onBack
}) => {
  const [words, setWords] = useState<VocabWord[] | null>(() =>
    isSourceLoaded('groupverbs') ? getSourceWords('groupverbs') : null
  );
  const [loading, setLoading] = useState<boolean>(() => !isSourceLoaded('groupverbs'));
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    prefetchBanglaFont();
    if (isSourceLoaded('groupverbs')) {
      setWords(getSourceWords('groupverbs'));
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    loadSourceWords('groupverbs')
      .then((loaded) => {
        if (!cancelled) {
          setWords(loaded);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load Phrasal Verbs dataset.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const cards = useMemo<RevisionCard[]>(() => {
    if (!words) return [];
    const byFamily = new Map<string, VocabWord[]>();
    for (const w of words) {
      if (w.letter !== letter) continue;
      const root = (w.baseVerb || w.word.split(/\s+/)[0]).trim().toLowerCase();
      const list = byFamily.get(root);
      if (list) {
        list.push(w);
      } else {
        byFamily.set(root, [w]);
      }
    }

    const built: RevisionCard[] = [];
    const sortedFamilies = Array.from(byFamily.entries())
      .filter(([, entries]) => entries.length >= MIN_FAMILY_SIZE)
      .sort(([a], [b]) => a.localeCompare(b));

    for (const [root, entries] of sortedFamilies) {
      const sortedEntries = [...entries].sort((a, b) =>
        a.word.toLowerCase().localeCompare(b.word.toLowerCase())
      );
      const totalParts = Math.ceil(sortedEntries.length / REVISION_CARD_SIZE);
      for (let partIdx = 0; partIdx < totalParts; partIdx++) {
        const chunk = sortedEntries.slice(
          partIdx * REVISION_CARD_SIZE,
          (partIdx + 1) * REVISION_CARD_SIZE
        );
        built.push({
          id: `${letter}_${root}_${partIdx + 1}`,
          baseVerb: root,
          partNumber: partIdx + 1,
          totalParts,
          familyTotal: sortedEntries.length,
          entries: chunk
        });
      }
    }

    return built;
  }, [words, letter]);

  if (loading || error) {
    return (
      <DataLoadState
        loading={loading}
        error={error}
        onRetry={() => setReloadToken((n) => n + 1)}
        onBack={onBack}
        backLabel={backLabel}
      />
    );
  }

  return (
    <PhrasalRevisionContent
      letter={letter}
      backLabel={backLabel}
      onBack={onBack}
      cards={cards}
    />
  );
};

interface PhrasalRevisionContentProps {
  letter: string;
  backLabel: string;
  onBack: () => void;
  cards: RevisionCard[];
}

const PhrasalRevisionContent: React.FC<PhrasalRevisionContentProps> = ({
  letter,
  backLabel,
  onBack,
  cards
}) => {
  const [cardIndex, setCardIndex] = useState(0);
  const [explanationOn, setExplanationOn] = useState(false);
  const [revealedRowIds, setRevealedRowIds] = useState<Set<string>>(() => new Set());

  const safeIndex = Math.min(cardIndex, Math.max(0, cards.length - 1));
  const currentCard = cards[safeIndex];

  useEffect(() => {
    setRevealedRowIds(new Set());
  }, [safeIndex, explanationOn]);

  const toggleExplanation = useCallback(() => {
    setExplanationOn((prev) => !prev);
  }, []);

  const handleRevealRow = useCallback(
    (wordId: string) => {
      if (!currentCard || explanationOn) return;
      setRevealedRowIds((prev) => {
        if (prev.has(wordId)) return prev;
        const next = new Set(prev);
        next.add(wordId);
        if (currentCard.entries.every((entry) => next.has(entry.id))) {
          setExplanationOn(true);
          return new Set();
        }
        return next;
      });
    },
    [currentCard, explanationOn]
  );

  const handlePrev = useCallback(() => {
    setCardIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleNext = useCallback(() => {
    setCardIndex((prev) => Math.min(cards.length - 1, prev + 1));
  }, [cards.length]);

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
        const entry = currentCard?.entries[idx];
        if (entry && !explanationOn) {
          e.preventDefault();
          handleRevealRow(entry.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleExplanation, handleNext, handlePrev, handleRevealRow, currentCard, explanationOn]);

  if (!currentCard) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>
          No verb families with {MIN_FAMILY_SIZE} or more entries found for Letter {letter}.
        </p>
        <button type="button" onClick={onBack} className="pill-button" style={{ marginTop: '12px' }}>
          {backLabel}
        </button>
      </div>
    );
  }

  const displayVerb =
    currentCard.baseVerb.charAt(0).toUpperCase() + currentCard.baseVerb.slice(1);
  const isLastCard = safeIndex === cards.length - 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '760px', margin: '0 auto', width: '100%' }}>
      {/* Top Control Bar */}
      <div className="study-top-bar">
        <button
          type="button"
          onClick={onBack}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>{backLabel}</span>
        </button>

        <div className="study-top-info">
          Letter {letter} Quick Recap | Card {safeIndex + 1} of {cards.length}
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

      {/* Revision Study Card (zero-jump layout matching 5-entry card style) */}
      <div className="study-card ows-study-card gv-rev-card">
        <div className="ows-card-toolbar">
          <div className="gv-rev-family-badge">
            <Layers size={13} />
            <span>{displayVerb}</span>
            <span className="gv-rev-family-count">({currentCard.familyTotal})</span>
          </div>
          {currentCard.totalParts > 1 && (
            <span className="ows-toolbar-label">
              Part {currentCard.partNumber} of {currentCard.totalParts}
            </span>
          )}
        </div>

        <div className="ows-row-list">
          {currentCard.entries.map((entry, idx) => {
            const revealed = explanationOn || revealedRowIds.has(entry.id);
            const meaningsBn = [
              entry.meaningBn,
              ...(entry.otherMeanings?.map((m) => m.meaningBn) ?? [])
            ];
            return (
              <div
                key={entry.id}
                className={`ows-row ${!revealed ? 'is-clickable' : ''}`}
                role={!revealed ? 'button' : undefined}
                tabIndex={!revealed ? 0 : undefined}
                aria-label={!revealed ? `Reveal ${entry.word}` : undefined}
                onClick={!revealed ? () => handleRevealRow(entry.id) : undefined}
                onKeyDown={
                  !revealed
                    ? (e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                          e.preventDefault();
                          handleRevealRow(entry.id);
                        }
                      }
                    : undefined
                }
              >
                <span className="ows-num gv-rev-num" aria-hidden="true">
                  {(currentCard.partNumber - 1) * REVISION_CARD_SIZE + idx + 1}
                </span>
                <div className="ows-row-main">
                  <div className="ows-word">{entry.word}</div>
                  <div className="ows-reveal-slot">
                    {meaningsBn.length === 1 ? (
                      <div
                        className={`ows-bn bangla-text ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {meaningsBn[0]}
                      </div>
                    ) : (
                      <div
                        className={`gv-rev-senses ows-reveal-content ${!revealed ? 'is-hidden' : ''}`}
                        aria-hidden={!revealed}
                      >
                        {meaningsBn.map((bn, sIdx) => (
                          <div key={sIdx} className="gv-rev-sense-line">
                            <span className="gv-rev-roman">{toLowerRoman(sIdx + 1)})</span>
                            <span className="ows-bn bangla-text">{bn}</span>
                          </div>
                        ))}
                      </div>
                    )}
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
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="study-bottom-nav">
        <button
          type="button"
          onClick={handlePrev}
          disabled={safeIndex === 0}
          className="pill-button study-nav-prev"
          style={{
            opacity: safeIndex === 0 ? 0.4 : 1,
            cursor: safeIndex === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        <div className="gv-rev-bottom-counter">
          {safeIndex + 1} / {cards.length}
        </div>

        {isLastCard ? (
          <button
            type="button"
            onClick={onBack}
            className="pill-button active study-nav-next"
            style={{
              backgroundColor: '#4f46e5',
              borderColor: '#4f46e5',
              color: '#ffffff',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Check size={16} />
            <span>Done</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="pill-button active study-nav-next"
            style={{
              backgroundColor: '#4f46e5',
              borderColor: '#4f46e5',
              color: '#ffffff',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>Next</span>
            <ArrowRight size={16} />
          </button>
        )}
      </div>

      <div className="practice-kbd-hint">
        Keys: 1-5 to reveal row {'\u00b7'} Space or E to toggle all {'\u00b7'} {'\u2190'} / {'\u2192'} for cards
      </div>
    </div>
  );
};
