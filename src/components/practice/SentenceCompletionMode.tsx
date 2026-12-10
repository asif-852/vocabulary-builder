import React, { useMemo, useState } from 'react';
import { SentenceCompletionQuestion, VocabWord, VocabSourceId } from '../../data/vocabSchema';
import { getWordSentenceQuestions, isGroupVerbSource, isPrepositionSource } from '../../data/catalog';
import { useSetWords } from '../../hooks/useSetWords';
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
        <button onClick={onBackToHub} className="pill-button">Back to Practice Modes</button>
      </div>
    );
  }

  return (
    <SentenceCompletionContent
      sourceId={sourceId}
      setLabel={setLabel}
      favourites={favourites}
      isFavouritesSet={isFavouritesSet}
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
  onBackToHub: () => void;
  words: VocabWord[];
}> = ({ sourceId, setLabel, favourites, isFavouritesSet, onBackToHub, words }) => {
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isCompactMode = isPrep || isGroupVerb;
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

  const totalAnswered = Object.values(answers).filter(a => a.isAnswered).length;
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
      <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', padding: '32px 16px' }}>
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-color)',
          padding: '36px 24px',
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px'
        }}>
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

          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {setLabel}: Sentence Completion Complete!
          </h2>

          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>
            You answered <strong>{totalCorrect}</strong> of <strong>{questions.length}</strong> questions correctly.
          </p>

          <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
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
              pluralLabel={isPrep ? 'Prepositions' : isGroupVerb ? 'Group Verbs' : undefined}
            />
          )}
        </div>
      </div>
    );
  }

  if (!currentWord || !sc) {
    return null;
  }

  const letters = ['A', 'B', 'C', 'D', 'E'];
  const correctLetter = letters[sc.correctIndex];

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
          {setLabel}: Sentence Completion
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
      <div style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border-color)',
        borderLeft: '4px solid var(--practice-accent)',
        borderRadius: 'var(--radius-lg)',
        padding: '24px',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px'
      }}>
        {/* Sentence Prompt */}
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            {isPrep
              ? 'Fill in the blank with the most appropriate preposition:'
              : isGroupVerb
              ? 'Fill in the blank with the most appropriate group verb:'
              : 'Fill in the blank with the most appropriate word:'}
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

                <div style={{ fontSize: '1rem', fontWeight: 600, color: textColor, flex: 1 }}>
                  {opt}
                </div>

                {/* Inline Bangla meaning hint if answered (vocab books only) */}
                {!isCompactMode && currentState.isAnswered && sc.optionMeaningsBn?.[optIdx] && (
                  <span className="bangla-text" style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    ({sc.optionMeaningsBn[optIdx]})
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* 6.3 Post-Answer Explanation Box */}
        {currentState.isAnswered && (
          <div style={{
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{
                  fontSize: '0.95rem',
                  color: '#0f172a',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                  alignItems: 'baseline'
                }}>
                  <strong>{currentWord.word}</strong>
                  {(isGroupVerb ? (sc.senseMeaningBn ?? currentWord.meaningBn) : currentWord.meaningBn) && (
                    <span className="bangla-text" style={{ color: '#475569' }}>
                      ({isGroupVerb ? (sc.senseMeaningBn ?? currentWord.meaningBn) : currentWord.meaningBn})
                    </span>
                  )}
                </div>
                {isGroupVerb && (sc.senseMeaningEn ?? currentWord.meaningEn) && (
                  <div style={{ fontSize: '0.88rem', color: '#334155', lineHeight: 1.45 }}>
                    {sc.senseMeaningEn ?? currentWord.meaningEn}
                  </div>
                )}
              </div>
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
