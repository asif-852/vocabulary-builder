import React, { useState, useMemo } from 'react';
import { VocabWord, VocabSourceId } from '../../data/vocabSchema';
import { getMultiSynonymOptions } from '../../data/index';
import { useSetWords } from '../../hooks/useSetWords';
import { usePracticeKeyboard } from '../../hooks/usePracticeKeyboard';
import type { FavouritesApi } from '../../hooks/useFavourites';
import { DataLoadState } from '../DataLoadState';
import { MissedWordsPanel } from './MissedWordsPanel';
import { ArrowLeft, ArrowRight, RotateCcw, Check, X, AlertCircle } from 'lucide-react';

interface MultiSynonymModeProps {
  sourceId: VocabSourceId;
  setNumber: number;
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet?: boolean;
  onBackToHub: () => void;
}

interface QuestionState {
  selectedIds: string[];
  isSubmitted: boolean;
  isPerfect: boolean;
  isPartial: boolean;
}

export const MultiSynonymMode: React.FC<MultiSynonymModeProps> = ({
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
    <MultiSynonymContent
      setLabel={setLabel}
      favourites={favourites}
      isFavouritesSet={isFavouritesSet}
      onBackToHub={onBackToHub}
      words={words}
    />
  );
};

const MultiSynonymContent: React.FC<{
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
      options: getMultiSynonymOptions(w)
    }));
  }, [words]);

  const currentQ = questions[currentIndex];
  const currentState = answers[currentIndex] || { selectedIds: [], isSubmitted: false, isPerfect: false, isPartial: false };

  const totalCorrect = Object.values(answers).filter(a => a.isPerfect).length;
  const isComplete = currentIndex >= questions.length;

  const handleToggleOption = (optId: string) => {
    if (currentState.isSubmitted) return;

    setAnswers(prev => {
      const prevSelected = prev[currentIndex]?.selectedIds || [];
      const nextSelected = prevSelected.includes(optId)
        ? prevSelected.filter(id => id !== optId)
        : [...prevSelected, optId];

      return {
        ...prev,
        [currentIndex]: {
          selectedIds: nextSelected,
          isSubmitted: false,
          isPerfect: false,
          isPartial: false
        }
      };
    });
  };

  const handleCheckAnswer = () => {
    if (!currentQ || currentState.isSubmitted || currentState.selectedIds.length === 0) return;

    const selectedSet = new Set(currentState.selectedIds);
    const trueSynonymIds = currentQ.options.filter(o => o.isSynonym).map(o => o.id);
    const distractorIds = currentQ.options.filter(o => !o.isSynonym).map(o => o.id);

    // 100% correct if selected all true synonyms and 0 distractors
    const selectedAllTrue = trueSynonymIds.every(id => selectedSet.has(id));
    const selectedZeroDistractors = distractorIds.every(id => !selectedSet.has(id));
    const isPerfect = selectedAllTrue && selectedZeroDistractors;
    const isPartial = !selectedAllTrue && selectedZeroDistractors && currentState.selectedIds.length > 0;

    setAnswers(prev => ({
      ...prev,
      [currentIndex]: {
        selectedIds: currentState.selectedIds,
        isSubmitted: true,
        isPerfect,
        isPartial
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
    optionCount: !isComplete && currentQ ? currentQ.options.length : 0,
    onSelect: idx => {
      if (!currentQ || currentState.isSubmitted) return;
      const opt = currentQ.options[idx];
      if (opt) handleToggleOption(opt.id);
    },
    onSubmit: handleCheckAnswer,
    canSubmit: !currentState.isSubmitted && currentState.selectedIds.length > 0,
    canAdvance: currentState.isSubmitted,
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
      .filter((_, i) => answers[i]?.isSubmitted && !answers[i].isPerfect)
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
            {setLabel} | Synonyms Complete!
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

  const optionCount = currentQ.options.length;
  const lastLetter = String.fromCharCode(64 + optionCount);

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
          {setLabel} | Synonyms (Multiple)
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
        {/* Header & Prompt */}
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            Select the 3 synonyms:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', marginTop: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
              <h2 className="practice-headword">
                {currentQ.targetWord.word.toUpperCase()}
              </h2>
              {currentState.isSubmitted && currentQ.targetWord.partOfSpeech && (
                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  ({currentQ.targetWord.partOfSpeech})
                </span>
              )}
            </div>
            {currentState.isSubmitted && currentQ.targetWord.meaningBn && (
              <span className="bangla-text" style={{ fontSize: '1.1rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                ({currentQ.targetWord.meaningBn})
              </span>
            )}
          </div>
        </div>

        {/* 6 Checkbox Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {currentQ.options.map((opt, optIdx) => {
            const isChecked = currentState.selectedIds.includes(opt.id);
            const optLetter = String.fromCharCode(65 + optIdx);

            let bg = isChecked ? 'var(--practice-bg)' : '#ffffff';
            let borderColor = isChecked ? 'var(--practice-border)' : 'var(--border-color)';
            let checkColor = isChecked ? 'var(--practice-accent)' : '#94a3b8';
            let statusText = '';
            let statusColor = '';

            if (currentState.isSubmitted) {
              if (isChecked && opt.isSynonym) {
                // Correctly checked
                bg = 'var(--success-bg)';
                borderColor = 'var(--success)';
                checkColor = '#16a34a';
                statusText = '✓ Correct';
                statusColor = '#15803d';
              } else if (!isChecked && opt.isSynonym) {
                // Missed synonym
                bg = '#fffbeb';
                borderColor = '#f59e0b';
                checkColor = '#d97706';
                statusText = 'Missed';
                statusColor = '#b45309';
              } else if (isChecked && !opt.isSynonym) {
                // Wrongly checked distractor
                bg = 'var(--danger-bg)';
                borderColor = 'var(--danger)';
                checkColor = '#dc2626';
                statusText = '✗ Wrong';
                statusColor = '#b91c1c';
              } else {
                // Correctly avoided distractor
                bg = '#ffffff';
                borderColor = '#e2e8f0';
              }
            }

            return (
              <div
                key={opt.id}
                className="multi-syn-option practice-option"
                role="checkbox"
                aria-checked={isChecked}
                tabIndex={currentState.isSubmitted ? -1 : 0}
                aria-disabled={currentState.isSubmitted}
                aria-label={`Option ${optLetter}: ${opt.word}`}
                onClick={() => handleToggleOption(opt.id)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!currentState.isSubmitted) handleToggleOption(opt.id);
                  }
                }}
                style={{
                  backgroundColor: bg,
                  border: `1.5px solid ${borderColor}`,
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 14px',
                  cursor: currentState.isSubmitted ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  transition: 'background-color 0.15s, border-color 0.15s'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '4px',
                    border: `2px solid ${checkColor}`,
                    backgroundColor: isChecked ? checkColor : '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    flexShrink: 0
                  }}>
                    {isChecked && <Check size={12} strokeWidth={3} />}
                  </div>

                  <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    gap: '2px 8px',
                    minWidth: 0
                  }}>
                    <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                      {opt.word}
                    </span>

                    {currentState.isSubmitted && opt.meaningBn && (
                      <span className="bangla-text" style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 400, lineHeight: 1.35 }}>
                        ({opt.meaningBn})
                      </span>
                    )}
                  </div>
                </div>

                {statusText && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: statusColor, whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {statusText}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Check Answer Button */}
        {!currentState.isSubmitted ? (
          <button
            type="button"
            onClick={handleCheckAnswer}
            disabled={currentState.selectedIds.length === 0}
            className="check-answer-btn pill-button active"
            style={{
              backgroundColor: currentState.selectedIds.length === 0 ? '#94a3b8' : 'var(--practice-accent)',
              borderColor: currentState.selectedIds.length === 0 ? '#94a3b8' : 'var(--practice-accent)',
              color: '#ffffff',
              padding: '10px 20px',
              fontWeight: 600,
              fontSize: '0.95rem',
              alignSelf: 'flex-start',
              cursor: currentState.selectedIds.length === 0 ? 'not-allowed' : 'pointer'
            }}
          >
            Check Answer
          </button>
        ) : (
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
              {currentState.isPerfect ? (
                <>
                  <Check size={18} color="#16a34a" />
                  <strong style={{ color: '#15803d' }}>Correct!</strong>
                </>
              ) : currentState.isPartial ? (
                <>
                  <AlertCircle size={18} color="#d97706" />
                  <strong style={{ color: '#b45309' }}>Not quite complete.</strong>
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
              <span className="bangla-text"><strong>সমার্থক শব্দ:</strong> </span>
              <span style={{ color: '#1e293b', fontWeight: 400 }}>
                {currentQ.targetWord.synonyms.join(', ')}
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
        {`Keys: 1-${optionCount} or A-${lastLetter} to select · Enter to check, then Enter or → for next`}
      </div>
    </div>
  );
};
