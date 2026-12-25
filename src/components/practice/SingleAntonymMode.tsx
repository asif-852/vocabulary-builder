import React, { useState, useMemo } from 'react';
import { VocabWord, VocabSourceId } from '../../data/vocabSchema';
import { getSingleAntonymQuestion } from '../../data/index';
import { useSetWords } from '../../hooks/useSetWords';
import { usePracticeKeyboard } from '../../hooks/usePracticeKeyboard';
import type { FavouritesApi } from '../../hooks/useFavourites';
import { DataLoadState } from '../DataLoadState';
import { MissedWordsPanel } from './MissedWordsPanel';
import { ArrowLeft, ArrowRight, RotateCcw, Check, X } from 'lucide-react';

interface SingleAntonymModeProps {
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

export const SingleAntonymMode: React.FC<SingleAntonymModeProps> = ({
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
        <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>No words in this set.</p>
        <button type="button" onClick={onBackToHub} className="pill-button">Back to Practice Modes</button>
      </div>
    );
  }

  return (
    <SingleAntonymContent
      setLabel={setLabel}
      favourites={favourites}
      isFavouritesSet={isFavouritesSet}
      onBackToHub={onBackToHub}
      words={words}
    />
  );
};

const SingleAntonymContent: React.FC<{
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet: boolean;
  onBackToHub: () => void;
  words: VocabWord[];
}> = ({ setLabel, favourites, isFavouritesSet, onBackToHub, words }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, QuestionState>>({});

  const questions = useMemo(() => {
    return words.map(w => ({
      targetWord: w,
      qData: getSingleAntonymQuestion(w)
    }));
  }, [words]);

  const currentQ = questions[currentIndex];
  const currentState = answers[currentIndex] || { selectedIndex: null, isAnswered: false, isCorrect: false };

  const totalCorrect = Object.values(answers).filter(a => a.isCorrect).length;
  const isComplete = currentIndex >= questions.length;

  const handleSelectOption = (optIndex: number) => {
    if (!currentQ || currentState.isAnswered) return;
    const opt = currentQ.qData.options[optIndex];
    if (!opt) return;

    const isCorrect = opt.isCorrect;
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

  usePracticeKeyboard({
    enabled: !isComplete,
    optionCount: !isComplete && currentQ ? currentQ.qData.options.length : 0,
    onSelect: handleSelectOption,
    canAdvance: currentState.isAnswered,
    onNext: handleNext,
    onPrev: handlePrev
  });

  const handleRetry = () => {
    setAnswers({});
    setCurrentIndex(0);
  };

  if (isComplete) {
    const scorePct = Math.round((totalCorrect / questions.length) * 100);
    const missedWords = questions
      .filter((_, i) => answers[i]?.isAnswered && !answers[i].isCorrect)
      .map(q => q.targetWord);
    return (
      <div className="practice-summary-wrap">
        <div className="practice-summary-card">
          <div style={{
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
          }}>
            {scorePct}%
          </div>

          <h2 className="practice-summary-title">
            {setLabel} | Antonym Complete!
          </h2>

          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>
            You got <strong>{totalCorrect}</strong> of <strong>{questions.length}</strong> correct.
          </p>

          <div className="practice-summary-actions">
            <button
              type="button"
              onClick={handleRetry}
              className="pill-button"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <RotateCcw size={16} />
              <span>Retry this set</span>
            </button>
            <button
              type="button"
              onClick={onBackToHub}
              className="pill-button active"
              style={{ backgroundColor: 'var(--practice-accent)', borderColor: 'var(--practice-accent)' }}
            >
              Back to Practice Modes
            </button>
          </div>

          {!isFavouritesSet && <MissedWordsPanel missedWords={missedWords} favourites={favourites} />}
        </div>
      </div>
    );
  }

  const optionCount = currentQ.qData.options.length;
  const letters = ['A', 'B', 'C', 'D'];
  const lastLetter = letters[optionCount - 1] ?? String.fromCharCode(64 + optionCount);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '720px', margin: '0 auto', width: '100%' }}>
      {/* Top Bar */}
      <div className="practice-top-bar">
        <button
          type="button"
          onClick={onBackToHub}
          className="pill-button practice-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Practice Modes</span>
        </button>

        <div className="practice-top-title">
          {setLabel} | Antonym (Single)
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
      <div className="practice-card">
        {/* Minimal Prompt */}
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            Choose the <span style={{ color: '#dc2626' }}>opposite</span> meaning:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', marginTop: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
              <h2 className="practice-headword">
                {currentQ.targetWord.word.toUpperCase()}
              </h2>
              {currentState.isAnswered && currentQ.targetWord.partOfSpeech && (
                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  ({currentQ.targetWord.partOfSpeech})
                </span>
              )}
            </div>
            {currentState.isAnswered && currentQ.targetWord.meaningBn && (
              <span className="bangla-text" style={{ fontSize: '1.1rem', color: 'var(--text-primary)', fontWeight: 400 }}>
                ({currentQ.targetWord.meaningBn})
              </span>
            )}
          </div>
        </div>

        {/* 4 Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {currentQ.qData.options.map((opt, optIdx) => {
            let bg = '#ffffff';
            let borderColor = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (currentState.isAnswered) {
              if (opt.isCorrect) {
                bg = 'var(--success-bg)';
                borderColor = 'var(--success)';
                textColor = '#15803d';
              } else if (currentState.selectedIndex === optIdx) {
                bg = 'var(--danger-bg)';
                borderColor = 'var(--danger)';
                textColor = '#b91c1c';
              } else {
                textColor = 'var(--text-muted)';
              }
            }

            return (
              <div
                key={optIdx}
                className="practice-option"
                role="button"
                tabIndex={currentState.isAnswered ? -1 : 0}
                aria-disabled={currentState.isAnswered}
                aria-label={`Option ${letters[optIdx]}: ${opt.word}`}
                onClick={() => handleSelectOption(optIdx)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!currentState.isAnswered) handleSelectOption(optIdx);
                  }
                }}
                style={{
                  backgroundColor: bg,
                  border: `1.5px solid ${borderColor}`,
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px',
                  cursor: currentState.isAnswered ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  transition: 'background-color 0.15s, border-color 0.15s'
                }}
              >
                <div style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  backgroundColor: currentState.isAnswered && opt.isCorrect
                    ? '#16a34a'
                    : currentState.isAnswered && currentState.selectedIndex === optIdx
                    ? '#dc2626'
                    : '#f1f5f9',
                  color: (currentState.isAnswered && (opt.isCorrect || currentState.selectedIndex === optIdx))
                    ? '#ffffff'
                    : 'var(--text-secondary)',
                  flexShrink: 0
                }}>
                  {letters[optIdx]}
                </div>

                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: textColor }}>
                  {opt.word}
                </div>
              </div>
            );
          })}
        </div>

        {/* Post-Answer Explanation Box */}
        {currentState.isAnswered && (
          <div aria-live="polite" style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: 'var(--radius-md)',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}>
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

            <div style={{ fontSize: '0.9rem', color: '#1e293b' }}>
              <strong>{currentQ.targetWord.word}</strong> means: {currentQ.targetWord.meaningEn}
            </div>
            <div style={{ fontSize: '0.9rem', color: '#334155' }}>
              <span className="bangla-text"><strong>বিপরীত শব্দ:</strong> </span>
              <span style={{ color: '#1e293b', fontWeight: 400 }}>
                {(currentQ.targetWord.antonyms?.length ?? 0) > 0
                  ? currentQ.targetWord.antonyms!.join(', ')
                  : currentQ.qData.correctAntonym}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="pill-button"
          style={{ opacity: currentIndex === 0 ? 0.4 : 1, cursor: currentIndex === 0 ? 'not-allowed' : 'pointer' }}
        >
          <ArrowLeft size={16} />
          <span>Previous</span>
        </button>

        <button
          type="button"
          onClick={handleNext}
          className="pill-button active"
          style={{ backgroundColor: 'var(--practice-accent)', borderColor: 'var(--practice-accent)' }}
        >
          <span>{currentIndex === questions.length - 1 ? 'Finish Drill' : 'Next'}</span>
          <ArrowRight size={16} />
        </button>
      </div>

      <div className="practice-kbd-hint">
        {`Keys: 1-${optionCount} or A-${lastLetter} to answer · Enter or → for next`}
      </div>
    </div>
  );
};
