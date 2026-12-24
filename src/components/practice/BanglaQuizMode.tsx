import React, { useMemo, useState } from 'react';
import { SentenceCompletionQuestion, VocabSourceId, VocabWord } from '../../data/vocabSchema';
import { getWordSentenceQuestions, isBagdharaSource, isBiporitSource, isEkkothaySource, isShobdarthoSource, isSomarthokSource } from '../../data/catalog';
import { useSetWords } from '../../hooks/useSetWords';
import { usePracticeKeyboard } from '../../hooks/usePracticeKeyboard';
import type { FavouritesApi } from '../../hooks/useFavourites';
import { DataLoadState } from '../DataLoadState';
import { MissedWordsPanel } from './MissedWordsPanel';
import { AlertCircle, ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';

interface BanglaQuizModeProps {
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

const BN_OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'];

const BN_OPTION_KEY_MAP: Record<string, number> = {
  '\u0995': 0,
  '\u0996': 1,
  '\u0997': 2,
  '\u0998': 3,
  '\u09e7': 0,
  '\u09e8': 1,
  '\u09e9': 2,
  '\u09ea': 3
};

const formatEkkothayTheme = (theme?: string): string => {
  if (!theme) return 'বিবিধ';
  if (theme === 'বিবিধ' || theme === 'বিভিন্ন বিষয়') return theme;
  return `থিম: ${theme}`;
};

export const BanglaQuizMode: React.FC<BanglaQuizModeProps> = ({
  sourceId,
  setNumber,
  setLabel,
  favourites,
  isFavouritesSet = false,
  returnsToSet = true,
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

  const isBagdhara = isBagdharaSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);

  if (words.length === 0) {
    return (
      <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', padding: '32px 16px' }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>
          {isBagdhara || isEkkothay ? 'No entries in this set.' : isShobdartho || isSomarthok ? 'No words in this set.' : 'No pairs in this set.'}
        </p>
        <button type="button" onClick={onBackToHub} className="pill-button">{fullBackLabel}</button>
      </div>
    );
  }

  return (
    <BanglaQuizContent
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

const BanglaQuizContent: React.FC<{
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
  const isBagdhara = isBagdharaSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);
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
    if (!sc || currentState.isAnswered || optIndex < 0 || optIndex >= sc.options.length) return;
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
    onPrev: handlePrev,
    extraKeyMap: BN_OPTION_KEY_MAP
  });

  const handleRetry = () => {
    setAnswers({});
    setCurrentIndex(0);
  };

  if (isComplete) {
    const scorePct = questions.length > 0 ? Math.round((totalCorrect / questions.length) * 100) : 0;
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

          <h2 className="practice-summary-title">
            <span className="bangla-text">{setLabel}</span> | Practice Complete!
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
              pluralLabel={isBagdhara || isEkkothay ? 'Entries' : isShobdartho || isSomarthok ? 'Words' : 'Pairs'}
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
          type="button"
          onClick={onBackToHub}
          className="pill-button practice-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>{topBackLabel}</span>
        </button>

        <div className="practice-top-title">
          <span className="bangla-text">{setLabel}</span> | {isBagdhara ? 'Idioms MCQ' : isEkkothay ? 'One-Word MCQ' : isBiporit ? 'Antonyms MCQ' : isShobdartho ? 'Word Meaning MCQ' : isSomarthok ? 'Synonyms MCQ' : 'Confusable Pairs MCQ'}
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
      <div className="practice-card is-bangla-exam">
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
            {isEkkothay ? 'Choose the exact one-word expression:' : isBiporit ? 'Choose the exact antonym:' : isBagdhara || isSomarthok ? 'Choose the correct answer:' : 'Choose the correct meaning:'}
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
                className="practice-option"
                role="button"
                tabIndex={currentState.isAnswered ? -1 : 0}
                aria-disabled={currentState.isAnswered}
                aria-label={`Option ${BN_OPTION_LABELS[optIdx] ?? optIdx + 1}: ${opt}`}
                onClick={() => handleSelectOption(optIdx)}
                onKeyDown={e => {
                  if (!currentState.isAnswered && !e.repeat && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSelectOption(optIdx);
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
            aria-live="polite"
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
            <div className="ek-feedback-head">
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
              {isEkkothay && currentWord.themeBn && (
                <span className="ek-theme-pill-sm bangla-text">
                  {formatEkkothayTheme(currentWord.themeBn)}
                </span>
              )}
            </div>

            {currentWord.antonymPair ? (
              <div className="bip-review-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                <div className="bip-cell">
                  <div className="bip-word-left bangla-text" style={{ fontSize: '1.06rem' }}>
                    {currentWord.antonymPair.left}
                  </div>
                  {currentWord.antonymPair.leftGloss && (
                    <div className="bip-gloss bangla-text">{currentWord.antonymPair.leftGloss}</div>
                  )}
                </div>

                <span className="bip-sep" aria-hidden="true">↔</span>

                <div className="bip-cell">
                  <div className="bip-word-right bangla-text" style={{ fontSize: '1.06rem' }}>
                    {currentWord.antonymPair.right}
                  </div>
                  {currentWord.antonymPair.rightGloss && (
                    <div className="bip-gloss bangla-text">{currentWord.antonymPair.rightGloss}</div>
                  )}
                </div>
              </div>
            ) : cp ? (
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
            ) : currentWord.synonymGroup ? (
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div className="syn-review-head">
                  <span className="bn-headword-sm bangla-text" style={{ fontSize: '1.12rem' }}>
                    {currentWord.word}
                  </span>
                  <span className="syn-count-badge bangla-text" style={{ fontSize: '0.78rem' }}>
                    {String(currentWord.synonymGroup.items.length).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)])}টি প্রতিশব্দ
                  </span>
                </div>
                <div className="syn-review-chips">
                  {currentWord.synonymGroup.items.map((syn, idx) => {
                    const correctOpt = sc.options[sc.correctIndex] ?? '';
                    const isHit = syn.word === correctOpt || sc.sentenceWithBlank.includes(syn.word);
                    return (
                      <span
                        key={`${syn.word}-${idx}`}
                        className={`syn-chip-sm bangla-text ${syn.core ? 'is-core' : ''} ${isHit ? 'is-hit' : ''}`}
                      >
                        {syn.word}
                      </span>
                    );
                  })}
                </div>
                {currentWord.synonymGroup.trap && (
                  <div className="syn-review-trap bangla-text">
                    <span style={{ flexShrink: 0, marginTop: '2px', display: 'inline-flex' }}>
                      <AlertCircle size={15} />
                    </span>
                    <div>
                      <strong>বিভ্রান্তি সতর্কতা:</strong> {currentWord.synonymGroup.trap}
                    </div>
                  </div>
                )}
              </div>
            ) : isEkkothay ? (
              <div className="ek-review-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                <div className="ek-phrase-col">
                  <div className="ek-phrase-text bangla-text" style={{ fontSize: '0.98rem' }}>
                    {currentWord.meaningBn}
                  </div>
                </div>
                <div className="ek-word-col">
                  <div className="ek-target-wrap">
                    <span className="ek-arrow" aria-hidden="true">→</span>
                    <span className="ek-word-pill bangla-text" style={{ fontSize: '1.06rem' }}>
                      {currentWord.word}
                    </span>
                  </div>
                </div>
              </div>
            ) : isBagdhara ? (
              <div className="bag-row-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                <div className="bag-head-col" style={{ borderRightColor: '#e2e8f0' }}>
                  <div className="bn-headword-sm bangla-text" style={{ fontSize: '1.08rem' }}>
                    {currentWord.word}
                  </div>
                </div>
                <div className="bag-meaning-col">
                  <div className="bn-meaning-sm bangla-text" style={{ fontSize: '0.96rem' }}>
                    {currentWord.meaningBn}
                  </div>
                  {currentWord.examples[0]?.bn && (
                    <div className="bn-example-line bangla-text" style={{ fontSize: '0.88rem' }}>
                      <span className="bn-example-tag">প্রয়োগ:</span> {currentWord.examples[0].bn}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="shob-row-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
                <div className="shob-word-col">
                  <div className="bn-headword-sm bangla-text" style={{ fontSize: '1.08rem' }}>
                    {currentWord.word}
                  </div>
                </div>
                <div className="shob-meaning-col">
                  <div className="bn-meaning-sm bangla-text" style={{ fontSize: '0.96rem' }}>
                    {currentWord.meaningBn}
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
        {`Keys: 1-${sc.options.length} or A-${String.fromCharCode(64 + sc.options.length)} to answer · Enter or → for next`}
      </div>
    </div>
  );
};
