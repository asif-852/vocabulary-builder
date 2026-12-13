import React, { useMemo, useState } from 'react';
import { SentenceCompletionQuestion, VocabSourceId, VocabWord } from '../../data/vocabSchema';
import { getWordSentenceQuestions } from '../../data/catalog';
import { useSetWords } from '../../hooks/useSetWords';
import type { FavouritesApi } from '../../hooks/useFavourites';
import { DataLoadState } from '../DataLoadState';
import { MissedWordsPanel } from './MissedWordsPanel';
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';

interface BanglaQuizModeProps {
  sourceId: VocabSourceId;
  setNumber: number;
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet?: boolean;
  onBackToHub: () => void;
}

interface QuestionState {
  selectedIndex: number | null;
  isAnswered: boolean;
  isCorrect: boolean;
}

const BN_OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'];

export const BanglaQuizMode: React.FC<BanglaQuizModeProps> = ({
  sourceId,
  setNumber,
  setLabel,
  favourites,
  isFavouritesSet = false,
  onBackToHub
}) => {
  const { words, loading, error, retry } = useSetWords(
    sourceId,
    setNumber,
    isFavouritesSet
      ? { favouriteIds: favourites.getSourceFavouriteIds(sourceId), freezeFavourites: true }
      : undefined
  );

  if (loading || error) {
    return (
      <DataLoadState
        loading={loading}
        error={error}
        onRetry={retry}
        onBack={onBackToHub}
        backLabel="Practice Modes"
      />
    );
  }

  if (words.length === 0) {
    return (
      <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', padding: '32px 16px' }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>No pairs in this set.</p>
        <button onClick={onBackToHub} className="pill-button">Back to Practice Modes</button>
      </div>
    );
  }

  return (
    <BanglaQuizContent
      setLabel={setLabel}
      favourites={favourites}
      isFavouritesSet={isFavouritesSet}
      onBackToHub={onBackToHub}
      words={words}
    />
  );
};

const BanglaQuizContent: React.FC<{
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet: boolean;
  onBackToHub: () => void;
  words: VocabWord[];
}> = ({ setLabel, favourites, isFavouritesSet, onBackToHub, words }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, QuestionState>>({});

  const questions = useMemo<{ word: VocabWord; sc: SentenceCompletionQuestion }[]>(() => {
    const out: { word: VocabWord; sc: SentenceCompletionQuestion }[] = [];
    for (const w of words) {
      const list = getWordSentenceQuestions(w);
      if (list.length > 0) {
        out.push({ word: w, sc: list[0] });
      }
    }
    return out;
  }, [words]);

  const currentItem = questions[currentIndex];
  const currentWord = currentItem?.word;
  const sc = currentItem ? currentItem.sc : null;
  const currentState = answers[currentIndex] || { selectedIndex: null, isAnswered: false, isCorrect: false };

  const totalCorrect = Object.values(answers).filter(a => a.isCorrect).length;
  const isComplete = currentIndex >= questions.length;

  const handleSelectOption = (optIndex: number) => {
    if (!sc || currentState.isAnswered) return;
    const isCorrect = optIndex === sc.correctIndex;
    setAnswers(prev => ({
      ...prev,
      [currentIndex]: {
        selectedIndex: optIndex,
        isAnswered: true,
        isCorrect
      }
    }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      setCurrentIndex(questions.length);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleRetry = () => {
    setAnswers({});
    setCurrentIndex(0);
  };

  if (isComplete) {
    const scorePct = questions.length > 0 ? Math.round((totalCorrect / questions.length) * 100) : 0;
    const missedWords = questions
      .filter((_, i) => answers[i]?.isAnswered && !answers[i].isCorrect)
      .map(q => q.word);

    return (
      <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', padding: '32px 16px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
            padding: '36px 24px',
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px'
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: scorePct >= 70 ? '#f0fdf4' : 'var(--practice-bg)',
              color: scorePct >= 70 ? '#16a34a' : 'var(--practice-cta)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              fontWeight: 700
            }}
          >
            {scorePct}%
          </div>

          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            <span className="bangla-text">{setLabel}</span>: Practice Complete!
          </h2>

          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>
            You answered <strong>{totalCorrect}</strong> of <strong>{questions.length}</strong> questions correctly.
          </p>

          <div style={{ display: 'flex', gap: '12px', marginTop: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              onClick={handleRetry}
              className="pill-button"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <RotateCcw size={16} />
              <span>Retry this set</span>
            </button>
            <button
              onClick={onBackToHub}
              className="pill-button active"
              style={{ backgroundColor: 'var(--practice-accent)', borderColor: 'var(--practice-accent)' }}
            >
              Back to Practice Modes
            </button>
          </div>

          {!isFavouritesSet && (
            <MissedWordsPanel
              missedWords={missedWords}
              favourites={favourites}
              pluralLabel="Pairs"
            />
          )}
        </div>
      </div>
    );
  }

  if (!currentWord || !sc) {
    return null;
  }

  const cp = currentWord.confusablePair;

  const renderTwinHighlighted = (word: string, parts: [string, string, string]) => {
    if (parts[1] === '') return word;
    return (
      <>
        {parts[0]}
        <span className="diff-hi">{parts[1]}</span>
        {parts[2]}
      </>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '720px', margin: '0 auto', width: '100%' }}>
      {/* Top Bar */}
      <div className="practice-top-bar">
        <button
          onClick={onBackToHub}
          className="pill-button practice-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Practice Modes</span>
        </button>

        <div className="practice-top-title">
          <span className="bangla-text">{setLabel}</span>: Confusable Pairs MCQ
        </div>

        <div className="practice-top-score">
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--practice-cta)' }}>
            Score: {totalCorrect}
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Q {currentIndex + 1} of {questions.length}
          </span>
        </div>
      </div>

      {/* Main Question Card */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderLeft: '4px solid var(--practice-accent)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px'
        }}
      >
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            Choose the correct meaning:
          </div>
          <div
            className="bangla-text"
            style={{
              fontSize: '1.18rem',
              lineHeight: 1.65,
              color: 'var(--text-primary)',
              fontWeight: 400,
              marginTop: '8px',
              backgroundColor: '#f8fafc',
              padding: '16px 18px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid #e2e8f0'
            }}
          >
            {sc.sentenceWithBlank}
          </div>
        </div>

        {/* 4 Bengali Options ক-ঘ */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {sc.options.map((opt, optIdx) => {
            const isSelected = currentState.selectedIndex === optIdx;
            const isCorrect = optIdx === sc.correctIndex;

            let bg = '#ffffff';
            let borderColor = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (currentState.isAnswered) {
              if (isCorrect) {
                bg = 'var(--success-bg)';
                borderColor = 'var(--success)';
                textColor = '#15803d';
              } else if (isSelected) {
                bg = 'var(--danger-bg)';
                borderColor = 'var(--danger)';
                textColor = '#b91c1c';
              }
            }

            return (
              <div
                key={optIdx}
                onClick={() => handleSelectOption(optIdx)}
                style={{
                  backgroundColor: bg,
                  border: `1.5px solid ${borderColor}`,
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                  minHeight: '46px',
                  cursor: currentState.isAnswered ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  transition: 'background-color 0.15s, border-color 0.15s'
                }}
              >
                <div
                  className="bangla-text"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.95rem',
                    fontWeight: 400,
                    backgroundColor: currentState.isAnswered && isCorrect
                      ? '#16a34a'
                      : currentState.isAnswered && isSelected
                      ? '#dc2626'
                      : '#f1f5f9',
                    color: currentState.isAnswered && (isCorrect || isSelected)
                      ? '#ffffff'
                      : 'var(--text-secondary)',
                    flexShrink: 0
                  }}
                >
                  {BN_OPTION_LABELS[optIdx] ?? optIdx + 1}
                </div>

                <div
                  className="bangla-text"
                  style={{ fontSize: '1.05rem', fontWeight: 400, color: textColor, lineHeight: 1.5, flex: 1 }}
                >
                  {opt}
                </div>
              </div>
            );
          })}
        </div>

        {/* Post-Answer Twin Contrast Box */}
        {currentState.isAnswered && (
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: 'var(--radius-md)',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {currentState.isCorrect ? (
                <>
                  <Check size={18} color="#16a34a" />
                  <strong style={{ color: '#15803d' }}>Correct!</strong>
                </>
              ) : (
                <>
                  <X size={18} color="#dc2626" />
                  <strong style={{ color: '#b91c1c' }}>Incorrect.</strong>
                </>
              )}
            </div>

            {cp && (
              <div className="som-pair-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                <div className="som-half">
                  <div className="som-word bangla-text" style={{ fontSize: '1.06rem' }}>
                    {renderTwinHighlighted(cp.first.word, cp.first.parts)}
                  </div>
                  <div className="som-meaning bangla-text" style={{ fontSize: '0.94rem' }}>
                    {cp.first.meaningBn}
                  </div>
                </div>

                <div className="som-divider" aria-hidden="true" />

                <div className="som-half">
                  <div className="som-word bangla-text" style={{ fontSize: '1.06rem' }}>
                    {renderTwinHighlighted(cp.second.word, cp.second.parts)}
                  </div>
                  <div className="som-meaning bangla-text" style={{ fontSize: '0.94rem' }}>
                    {cp.second.meaningBn}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="pill-button"
          style={{ opacity: currentIndex === 0 ? 0.4 : 1, cursor: currentIndex === 0 ? 'not-allowed' : 'pointer' }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        <button
          onClick={handleNext}
          className="pill-button active"
          style={{ backgroundColor: 'var(--practice-accent)', borderColor: 'var(--practice-accent)' }}
        >
          <span>{currentIndex === questions.length - 1 ? 'Finish Drill' : 'Next'}</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
