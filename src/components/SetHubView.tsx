import React, { useEffect } from 'react';
import { VocabSourceId } from '../data/vocabSchema';
import {
  SOURCES_INFO,
  getForeignSetMeta,
  getGroupVerbSetMeta,
  getSetWordIds,
  getSetWordRange,
  getSomarthokSetMeta,
  getSourcePracticeModes,
  getWordSentenceQuestions,
  isGroupVerbSource,
  isOneWordSource,
  isPhraseSource,
  isPrepositionSource,
  isBanglaSource,
  isBagdharaSource,
  isEkkothaySource,
  isBiporitSource,
  isShobdarthoSource,
  isSomarthokSource,
  isSomoccharitoSource
} from '../data/catalog';
import { getFavouriteSetSize } from '../data/favourites';
import { useSetWords } from '../hooks/useSetWords';
import { clearSavedStudyIndices, useStudyProgress } from '../hooks/useStudyProgress';
import type { FavouritesApi } from '../hooks/useFavourites';
import { DataLoadState } from './DataLoadState';
import { ResetConfirmButton } from './ResetConfirmButton';
import { cardButtonProps, hasOpenOverlay, isEditableTarget } from '../utils/a11y';
import { ArrowLeft, BookOpen, CheckCircle, GraduationCap, Star } from 'lucide-react';

interface SetHubViewProps {
  sourceId: VocabSourceId;
  setNumber: number;
  isFavouritesSet?: boolean;
  setLabel: string;
  backLabel?: string;
  onBackToHome: () => void;
  onStartStudy: () => void;
  onStartPractice: () => void;
  progress: ReturnType<typeof useStudyProgress>;
  favourites: FavouritesApi;
}

export const SetHubView: React.FC<SetHubViewProps> = ({
  sourceId,
  setNumber,
  isFavouritesSet = false,
  setLabel,
  backLabel: customBackLabel,
  onBackToHome,
  onStartStudy,
  onStartPractice,
  progress,
  favourites
}) => {
  const sourceInfo = SOURCES_INFO[sourceId];
  const isPhrase = isPhraseSource(sourceId);
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isOneWord = isOneWordSource(sourceId);
  const isBagdhara = isBagdharaSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);
  const isSomoccharito = isSomoccharitoSource(sourceId);
  const isBangla = isBanglaSource(sourceId);
  const favIds = isFavouritesSet ? favourites.getSourceFavouriteIds(sourceId) : undefined;
  const { words: setWords, loading, error, retry } = useSetWords(
    sourceId,
    setNumber,
    favIds ? { favouriteIds: favIds } : undefined
  );
  const { startWordIndex, endWordIndex, wordCount } = getSetWordRange(sourceId, setNumber);
  const expectedWordCount = isFavouritesSet
    ? getFavouriteSetSize(favIds ? favIds.length : 0, setNumber)
    : wordCount;
  const displayedWordCount = loading ? expectedWordCount : setWords.length;
  const setProgress = progress.getSetProgress(sourceId, setNumber);
  const backLabel = customBackLabel ?? (isFavouritesSet ? 'Back to Favourites' : 'Back to Set List');
  const singularNoun = isPhrase ? 'phrase' : isBiporit || isSomoccharito ? 'pair' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entry' : 'word';
  const pluralNoun = isPhrase ? 'phrases' : isBiporit || isSomoccharito ? 'pairs' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entries' : 'words';
  const foreignMeta = sourceId === 'foreign' ? getForeignSetMeta(setNumber) : undefined;
  const setSubtitle = isFavouritesSet
    ? `${displayedWordCount} ${displayedWordCount === 1 ? singularNoun : pluralNoun} · sorted ${isBangla ? 'alphabetically' : 'A–Z'}`
    : sourceId === 'foreign'
    ? (foreignMeta?.rangeLabel ?? `Phrases ${startWordIndex}–${endWordIndex}`)
    : !isPhrase && !isPrep && !isGroupVerb && !isOneWord && !isBangla
    ? `Words ${startWordIndex}–${endWordIndex}`
    : null;
  const ekkothayThemes = isEkkothay
    ? (() => {
        const uniq = Array.from(new Set(setWords.map(w => w.themeBn || 'বিবিধ')));
        return [
          ...uniq.filter(t => t !== 'বিবিধ'),
          ...uniq.filter(t => t === 'বিবিধ')
        ];
      })()
    : [];
  const titlePipeIdx = setLabel.indexOf(' | ');
  const splitSetTitleOnMobile =
    titlePipeIdx !== -1 && (isOneWord || setLabel.includes(' | Tier '));
  const primarySetTitle = splitSetTitleOnMobile ? setLabel.slice(0, titlePipeIdx) : setLabel;
  const secondarySetTitle = splitSetTitleOnMobile ? setLabel.slice(titlePipeIdx + 3) : '';
  const isSinglePracticeMode = getSourcePracticeModes(sourceId).length === 1;
  const practiceQuestionCount = isGroupVerb
    ? (!isFavouritesSet
        ? (getGroupVerbSetMeta(setNumber)?.questionCount ?? displayedWordCount)
        : (!loading
            ? (setWords.reduce((sum, w) => sum + getWordSentenceQuestions(w).length, 0) || displayedWordCount)
            : expectedWordCount))
    : isSomarthok
    ? (!isFavouritesSet
        ? (getSomarthokSetMeta(setNumber)?.questionCount ?? displayedWordCount)
        : (!loading
            ? (setWords.reduce((sum, w) => sum + getWordSentenceQuestions(w).length, 0) || displayedWordCount)
            : expectedWordCount))
    : displayedWordCount;

  const shortcutsDisabled = Boolean(error) || (isFavouritesSet && expectedWordCount === 0);

  useEffect(() => {
    if (shortcutsDisabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (isEditableTarget(e.target) || hasOpenOverlay()) return;

      if (e.key === '1' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        onStartStudy();
      } else if (e.key === '2' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        onStartPractice();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcutsDisabled, onStartStudy, onStartPractice]);

  if (error) {
    return (
      <DataLoadState
        loading={false}
        error={error}
        onRetry={retry}
        onBack={onBackToHome}
        backLabel={backLabel}
      />
    );
  }

  if (isFavouritesSet && expectedWordCount === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div>
          <button
            type="button"
            onClick={onBackToHome}
            className="pill-button"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <ArrowLeft size={16} />
            <span>{backLabel}</span>
          </button>
        </div>
        <div style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: '28px 24px',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          This favourites set is empty now.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top back navigation */}
      <div>
        <button
          type="button"
          onClick={onBackToHome}
          className="pill-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span className={isBangla ? 'bangla-text' : undefined}>{backLabel}</span>
        </button>
      </div>

      {/* Set Details Card */}
      <div className="hub-header-card">
        <div>
          <div
            className={isBangla ? 'hub-card-eyebrow bangla-text' : 'hub-card-eyebrow'}
            style={{
              color: isFavouritesSet ? '#92400e' : undefined
            }}
          >
            {isFavouritesSet ? `${sourceInfo.title} | Favourites` : sourceInfo.title}
          </div>
          <div className="hub-title-row">
            <h2 className={isBangla ? 'hub-card-title bangla-text' : 'hub-card-title'}>
              {splitSetTitleOnMobile ? (
                <>
                  <span className="set-title-primary">{primarySetTitle}</span>
                  <span className="set-title-sep" aria-hidden="true"> | </span>
                  <span className="set-title-secondary">{secondarySetTitle}</span>
                </>
              ) : (
                setLabel
              )}
            </h2>
            {!isFavouritesSet && (
              <ResetConfirmButton
                disabled={setProgress.studiedCount === 0}
                confirmTitle="Reset set progress?"
                disabledTitle="No study progress to reset in this set"
                enabledTitle="Reset study progress for this set"
                resetKey={`${sourceId}_${setNumber}`}
                onConfirm={() => {
                  progress.resetIdsProgress(getSetWordIds(sourceId, setNumber));
                  clearSavedStudyIndices(sourceId, [setNumber]);
                }}
              />
            )}
          </div>
          {setSubtitle && (
            <p className="hub-card-desc">
              {setSubtitle}
            </p>
          )}
        </div>

        {/* Study Progress Indicator */}
        {!isFavouritesSet && (
          <div style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Set Study Status
              </span>
              <span style={{
                fontSize: '0.8rem',
                fontWeight: 600,
                color: setProgress.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
              }}>
                {setProgress.studiedCount} / {setProgress.totalCount} ({setProgress.percentage}%)
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${setProgress.percentage}%`,
                  backgroundColor: setProgress.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        )}

        {/* Two Primary Action Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: '16px',
          marginTop: '8px'
        }}>
          {/* 1. Study Card */}
          <div
            className="card-hover-action"
            onClick={onStartStudy}
            {...cardButtonProps(onStartStudy, '1. Study')}
            style={{
              border: '2px solid #2563eb',
              backgroundColor: '#eff6ff',
              borderRadius: 'var(--radius-md)',
              padding: '20px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                backgroundColor: '#2563eb',
                color: '#ffffff',
                padding: '6px',
                borderRadius: '6px',
                display: 'flex'
              }}>
                <BookOpen size={20} />
              </div>
              <h3 className="hub-action-title" style={{ color: '#1e3a8a' }}>
                1. Study
              </h3>
            </div>
            <p style={{ fontSize: '0.875rem', color: '#1e40af', lineHeight: 1.5 }}>
              {isPhrase
                ? 'Learn phrases one by one with concise meaning, synonyms, and contextual sentences.'
                : isPrep
                ? 'Learn appropriate prepositions with active-recall blanks, object cues (sb/sth), meanings, and contextual sentences.'
                : isGroupVerb
                ? 'Learn phrasal verbs with primary Bengali and English meanings, demo sentences, and additional usages.'
                : isOneWord
                ? 'Learn substitutions in clustered 5-entry cards with active-recall word and meaning toggles.'
                : isBagdhara
                ? 'Study 5-entry idiom batch cards with active-recall meaning reveals and usage sentence toggle.'
                : isEkkothay
                ? 'Study 5-entry thematic batch cards with active-recall one-word reveals.'
                : isBiporit
                ? 'Study 5-pair aligned antonym cards with optional micro-gloss hints for archaic words.'
                : isShobdartho
                ? 'Study 5-word lexicon cards with active-recall meaning reveal.'
                : isSomarthok
                ? 'Study single-headword synonym chip clouds with high-yield highlights, first-letter hints, and confusion warnings.'
                : isSomoccharito
                ? 'Study 5-pair twin-contrast cards side-by-side with optional spelling difference highlighting.'
                : 'Learn words one by one with pronunciation, concise meaning, synonyms, antonyms, and contextual sentences.'}
            </p>
            <div style={{
              marginTop: 'auto',
              paddingTop: '8px',
              display: 'flex',
              alignItems: 'center',
              fontWeight: 600,
              fontSize: '0.875rem',
              color: '#2563eb'
            }}>
              Start Studying →
            </div>
          </div>

          {/* 2. Practice Card (D4 · Deep Dusty Violet) */}
          <div
            className="card-hover-action"
            onClick={onStartPractice}
            {...cardButtonProps(onStartPractice, '2. Practice')}
            style={{
              border: '2px solid var(--practice-border)',
              backgroundColor: 'var(--practice-bg)',
              borderRadius: 'var(--radius-md)',
              padding: '20px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                backgroundColor: 'var(--practice-accent)',
                color: '#ffffff',
                padding: '6px',
                borderRadius: '6px',
                display: 'flex'
              }}>
                <GraduationCap size={20} />
              </div>
              <h3 className="hub-action-title" style={{ color: 'var(--practice-title)' }}>
                2. Practice
              </h3>
            </div>
            <p style={{ fontSize: '0.875rem', color: 'var(--practice-desc)', lineHeight: 1.5 }}>
              {isPhrase
                ? 'Pick the right meaning for each phrase from 4 options, with instant answer feedback.'
                : isPrep
                ? 'Fill in the blank with the appropriate preposition from 4 options, with instant feedback.'
                : isGroupVerb
                ? 'Complete each sentence with the right particle or phrasal verb from 4 options, covering every sense.'
                : isOneWord
                ? 'Choose the exact one-word substitution for each expression from 4 exam-style options.'
                : isBagdhara
                ? 'Choose the exact meaning of each Bengali idiom from 4 exam-style options.'
                : isEkkothay
                ? 'Choose the exact Bengali one-word expression for each phrase from 4 exam-style options.'
                : isBiporit
                ? 'Pick the exact Bengali antonym for each word from 4 exam-style options.'
                : isShobdartho
                ? 'Choose the exact meaning of each Bengali word from 4 exam-style options.'
                : isSomarthok
                ? 'Identify the right synonym or spot the odd word out across 4-option exam-style Bengali MCQs.'
                : isSomoccharito
                ? 'Choose the exact meaning of each confusable Bengali word from 4 exam-style options.'
                : 'Test your mastery of this set across 5 exam-style practice modes: Meaning, Sentence Completion, and Synonyms/Antonyms.'}
            </p>
            <div style={{
              marginTop: 'auto',
              paddingTop: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
              fontWeight: 600,
              fontSize: '0.875rem',
              color: 'var(--practice-cta)'
            }}>
              <span>{isSinglePracticeMode ? 'Start Practice →' : 'Choose Practice Mode →'}</span>
              {isSinglePracticeMode && practiceQuestionCount > 0 && (
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  backgroundColor: 'rgba(106, 79, 179, 0.1)',
                  color: 'var(--practice-desc)'
                }}>
                  {practiceQuestionCount} {practiceQuestionCount === 1 ? 'question' : 'questions'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="practice-kbd-hint">Keys: 1 or S to study · 2 or P to practice</div>

        {/* Word preview list within set */}
        <div style={{ marginTop: '16px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
          {isEkkothay && !loading && ekkothayThemes.length > 0 && (
            <div style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
                {ekkothayThemes.length === 1 ? 'Theme' : 'Themes'} in{' '}
                <span className="bangla-text">{setLabel}</span>
                {ekkothayThemes.length > 1 ? ` (${ekkothayThemes.length})` : ''}:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {ekkothayThemes.map(theme => (
                  <span key={theme} className="ek-theme-pill bangla-text">
                    {theme}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
            {isPhrase ? 'Phrases' : isBiporit || isSomoccharito ? 'Pairs' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'Entries' : 'Words'} in{' '}
            <span className={isBangla ? 'bangla-text' : undefined}>{setLabel}</span> ({displayedWordCount}){isFavouritesSet ? ' · tap ★ to remove' : ''}:
          </div>
          {loading ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }} aria-hidden="true">
              {Array.from({ length: displayedWordCount }, (_, idx) => (
                <span
                  key={idx}
                  style={{
                    width: '68px',
                    height: '25px',
                    borderRadius: '4px',
                    backgroundColor: '#f1f5f9',
                    border: '1px solid #e2e8f0',
                    display: 'inline-block'
                  }}
                />
              ))}
            </div>
          ) : (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px'
            }}>
              {setWords.map(w => {
                if (isFavouritesSet) {
                  return (
                    <span
                      key={w.id}
                      style={{
                        fontSize: '0.8rem',
                        padding: '3px 6px 3px 8px',
                        borderRadius: '4px',
                        backgroundColor: '#f1f5f9',
                        color: 'var(--text-secondary)',
                        border: '1px solid #e2e8f0',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span className={isBangla ? 'bangla-text' : undefined}>{w.word}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${w.word} from favourites`}
                        title="Remove from favourites"
                        onClick={() => favourites.removeFavourite(w.id)}
                        style={{ display: 'inline-flex', padding: '1px' }}
                      >
                        <Star size={12} fill="#f59e0b" color="#f59e0b" />
                      </button>
                    </span>
                  );
                }

                const studied = progress.isWordStudied(w.id);
                return (
                  <span
                    key={w.id}
                    className={isBangla ? 'bangla-text' : undefined}
                    style={{
                      fontSize: '0.8rem',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      backgroundColor: studied ? '#f0fdf4' : '#f1f5f9',
                      color: studied ? '#15803d' : 'var(--text-secondary)',
                      border: studied ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    {studied && <CheckCircle size={10} />}
                    {w.word}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
