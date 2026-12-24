import React, { useMemo, useState } from 'react';
import { SentenceCompletionQuestion, VocabWord, VocabSourceId } from '../../data/vocabSchema';
import { getWordSentenceQuestions, isGroupVerbSource, isOneWordSource, isPrepositionSource } from '../../data/catalog';
import { useSetWords } from '../../hooks/useSetWords';
import { usePracticeKeyboard } from '../../hooks/usePracticeKeyboard';
import type { FavouritesApi } from '../../hooks/useFavourites';
import { DataLoadState } from '../DataLoadState';
import { MissedWordsPanel } from './MissedWordsPanel';
import { ArrowLeft, ArrowRight, RotateCcw, Check, X } from 'lucide-react';

interface SentenceCompletionModeProps {
  sourceId: VocabSourceId;
  setNumber: number;
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet?: boolean;
  returnsToSet?: boolean;
  onBackToHub: () => void;
}

interface QuestionState {
  selectedIndex: number | null;
  isAnswered: boolean;
  isCorrect: boolean;
}

export const SentenceCompletionMode: React.FC<SentenceCompletionModeProps> = ({
  sourceId,
  setNumber,
  setLabel,
  favourites,
  isFavouritesSet = false,
  returnsToSet = false,
  onBackToHub
}) => {
  const topBackLabel = returnsToSet ? 'Back to Set' : 'Practice Modes';
  const fullBackLabel = returnsToSet ? 'Back to Set' : 'Back to Practice Modes';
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
        backLabel={topBackLabel}
      />
    );
  }

  if (words.length === 0) {
    return (
      <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', padding: '32px 16px' }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>No words in this set.</p>
        <button type="button" onClick={onBackToHub} className="pill-button">{fullBackLabel}</button>
      </div>
    );
  }

  return (
    <SentenceCompletionContent
      sourceId={sourceId}
      setLabel={setLabel}
      favourites={favourites}
      isFavouritesSet={isFavouritesSet}
      returnsToSet={returnsToSet}
      onBackToHub={onBackToHub}
      words={words}
    />
  );
};

const SentenceCompletionContent: React.FC<{
  sourceId: VocabSourceId;
  setLabel: string;
  favourites: FavouritesApi;
  isFavouritesSet: boolean;
  returnsToSet: boolean;
  onBackToHub: () => void;
  words: VocabWord[];
}> = ({ sourceId, setLabel, favourites, isFavouritesSet, returnsToSet, onBackToHub, words }) => {
  const topBackLabel = returnsToSet ? 'Back to Set' : 'Practice Modes';
  const fullBackLabel = returnsToSet ? 'Back to Set' : 'Back to Practice Modes';
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isOneWord = isOneWordSource(sourceId);
  const isCompactMode = isPrep || isGroupVerb || isOneWord;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, QuestionState>>({});

  const questions = useMemo<{ word: VocabWord; sc: SentenceCompletionQuestion }[]>(() => {
    const perWord = words.map(w => getWordSentenceQuestions(w).map(sc => ({ word: w, sc })));
    const maxPasses = perWord.reduce((m, list) => Math.max(m, list.length), 0);
    const ordered: { word: VocabWord; sc: SentenceCompletionQuestion }[] = [];
    for (let pass = 0; pass < maxPasses; pass++) {
      for (const list of perWord) {
        if (pass < list.length) {
          const item = list[pass];
          const prev = ordered[ordered.length - 1];
          if (prev && prev.word.id === item.word.id && words.length >= 2 && ordered.length >= 2) {
            let insertAt = -1;
            for (let j = ordered.length - 1; j >= 1; j--) {
              if (ordered[j - 1].word.id !== item.word.id && ordered[j].word.id !== item.word.id) {
                insertAt = j;
                break;
              }
            }
            if (insertAt !== -1) {
              ordered.splice(insertAt, 0, item);
              continue;
            }
          }
          ordered.push(item);
        }
      }
    }
    return ordered;
  }, [words]);

  const currentItem = questions[currentIndex];
  const currentWord = currentItem?.word;
  const sc = currentItem ? currentItem.sc : null;
  const currentState = answers[currentIndex] || { selectedIndex: null, isAnswered: false, isCorrect: false };

  const totalCorrect = Object.values(answers).filter(a => a.isCorrect).length;
  const isComplete = currentIndex >= questions.length;

  const handleSelectOption = (optIndex: number) => {
    if (!sc || currentState.isAnswered || optIndex >= sc.options.length) return;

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

  usePracticeKeyboard({
    enabled: !isComplete && Boolean(sc),
    optionCount: !isComplete && sc ? sc.options.length : 0,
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
    const seenMissed = new Set<string>();
    const missedWords: VocabWord[] = [];
    questions.forEach((item, i) => {
      if (answers[i]?.isAnswered && !answers[i].isCorrect && !seenMissed.has(item.word.id)) {
        seenMissed.add(item.word.id);
        missedWords.push(item.word);
      }
    });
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
            {setLabel} | {isOneWord ? 'One Word Complete!' : 'Sentence Completion Complete!'}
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
              {fullBackLabel}
            </button>
          </div>

          {!isFavouritesSet && (
            <MissedWordsPanel
              missedWords={missedWords}
              favourites={favourites}
              pluralLabel={isPrep ? 'Prepositions' : isGroupVerb ? 'Phrasal Verbs' : isOneWord ? 'Substitutions' : undefined}
            />
          )}
        </div>
      </div>
    );
  }

  if (!currentWord || !sc) {
    return null;
  }

  const optionCount = sc.options.length;
  const letters = ['A', 'B', 'C', 'D', 'E'];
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
          <span>{topBackLabel}</span>
        </button>

        <div className="practice-top-title">
          {setLabel} | {isOneWord ? 'One Word' : 'Sentence Completion'}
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

      {/* Main Card */}
      <div className="practice-card">
        {/* Sentence Prompt */}
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            {isOneWord ? 'Choose the exact word:' : 'Fill in the blank:'}
          </div>
          <div style={{
            fontSize: '1.15rem',
            lineHeight: 1.6,
            color: 'var(--text-primary)',
            marginTop: '8px',
            backgroundColor: '#f8fafc',
            padding: '16px 18px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid #e2e8f0'
          }}>
            {sc.sentenceWithBlank}
          </div>
        </div>

        {/* 5 Options A-E */}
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
                aria-label={`Option ${letters[optIdx]}: ${opt}`}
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
                  padding: '12px 16px',
                  minHeight: '46px',
                  cursor: currentState.isAnswered ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  transition: 'background-color 0.15s, border-color 0.15s'
                }}
              >
                <div style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  backgroundColor: currentState.isAnswered && isCorrect
                    ? '#16a34a'
                    : currentState.isAnswered && isSelected
                    ? '#dc2626'
                    : '#f1f5f9',
                  color: (currentState.isAnswered && (isCorrect || isSelected))
                    ? '#ffffff'
                    : 'var(--text-secondary)',
                  flexShrink: 0
                }}>
                  {letters[optIdx]}
                </div>

                <div style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: '2px 10px'
                }}>
                  <div style={{ fontSize: '1rem', fontWeight: 600, color: textColor }}>
                    {opt}
                  </div>
                  {/* Inline Bangla meaning hint if answered (vocab books only) */}
                  {!isCompactMode && currentState.isAnswered && sc.optionMeaningsBn?.[optIdx] && (
                    <span className="bangla-text" style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 400 }}>
                      ({sc.optionMeaningsBn[optIdx]})
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 6.3 Post-Answer Explanation Box */}
        {currentState.isAnswered && (
          <div aria-live="polite" style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: 'var(--radius-md)',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            {/* Header: Result */}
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

            {isCompactMode ? (
              (() => {
                const meaningBn = isGroupVerb ? (sc.senseMeaningBn ?? currentWord.meaningBn) : currentWord.meaningBn;
                return (
                  <div style={{
                    fontSize: '0.95rem',
                    color: '#0f172a',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    alignItems: 'flex-start'
                  }}>
                    <strong>{currentWord.word}</strong>
                    {meaningBn && (
                      <span className="bangla-text" style={{ color: '#475569', fontWeight: 400 }}>
                        ({meaningBn})
                      </span>
                    )}
                    {isPrep && currentWord.preferenceNote && (
                      <div className="prep-practice-note">
                        Note: {currentWord.preferenceNote}
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <>
                {/* English Explanation */}
                {sc.explanationEn && (
                  <div style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                    <strong>Explanation: </strong>
                    <span>{sc.explanationEn}</span>
                  </div>
                )}

                {/* 3. Bangla Sentence Translation */}
                {sc.sentenceTranslationBn && (
                  <div className="bangla-text" style={{ fontSize: '0.925rem', color: '#475569', borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
                    <strong>বঙ্গানুবাদ: </strong>
                    <span>{sc.sentenceTranslationBn}</span>
                  </div>
                )}
              </>
            )}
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
