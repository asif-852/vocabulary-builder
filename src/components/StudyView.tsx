import React, { useState, useEffect, useCallback, useRef } from 'react';
import { VocabWord, VocabSourceId } from '../data/vocabSchema';
import { isPhraseSource } from '../data/catalog';
import { useSetWords } from '../hooks/useSetWords';
import { useStudyProgress } from '../hooks/useStudyProgress';
import type { FavouritesApi } from '../hooks/useFavourites';
import { DataLoadState } from './DataLoadState';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Star, Volume2 } from 'lucide-react';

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

  return <StudyViewContent {...props} words={words} />;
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

  // Stop any ongoing speech when navigating between words or when unmounting
  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setActiveAudioId(null);
  }, [currentIndex, explanationOn]);

  const handleToggleAudio = useCallback((id: 'word' | number, textToSpeak: string) => {
    if (!('speechSynthesis' in window)) return;

    // If any audio is currently playing, clicking any button stops it and returns to idle
    if (activeAudioId !== null) {
      window.speechSynthesis.cancel();
      setActiveAudioId(null);
      return;
    }

    // Otherwise (idle), start playing the clicked audio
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
  }, [activeAudioId]);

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

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === ' ' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        toggleExplanation();
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleToggleFavourite();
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
  }, [toggleExplanation, handleToggleFavourite, handleNext, handlePrev]);

  if (!currentWord) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <p>No words found for this set.</p>
        <button onClick={onBackToSet} className="pill-button" style={{ marginTop: '12px' }}>
          Back to Set
        </button>
      </div>
    );
  }

  const isPhrase = isPhraseSource(sourceId);
  const isStudied = progress.isWordStudied(currentWord.id);
  const isFav = favourites.isFavourite(currentWord.id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '760px', margin: '0 auto', width: '100%' }}>
      {/* 5.1 Top Control Bar */}
      <div className="study-top-bar">
        {/* Left: Back to Set */}
        <button
          onClick={onBackToSet}
          className="pill-button study-top-back"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>

        {/* Center: Set X · Word/Phrase Y of Z */}
        <div className="study-top-info">
          {setLabel} · {isPhrase ? 'Phrase' : 'Word'} {currentIndex + 1} of {words.length}
        </div>

        {/* Right: Explanation Toggle Switch */}
        <button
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
          title="Toggle Explanation (Shortcut: Space or E)"
        >
          {explanationOn ? <Eye size={15} /> : <EyeOff size={15} />}
          <span>{explanationOn ? 'Explanation on' : 'Explanation off'}</span>
        </button>
      </div>

      {/* 5.2 The Study Word Card */}
      {/* ZERO-JUMP LAYOUT STABILITY CONTAINER */}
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

        {/* WORD HEADER ROW: English word is anchored at top-left.
            Bangla meaning appears inline beside it when explanation is on.
            Word never jumps! */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            gap: '8px',
            lineHeight: 1.2,
            paddingRight: '48px'
          }}
        >
          <h2
            style={{
              fontSize: '2rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
              margin: 0,
              padding: 0
            }}
          >
            {currentWord.word}
          </h2>

          {isPhrase && (
            <button
              type="button"
              onClick={() => handleToggleAudio('word', currentWord.word)}
              title={activeAudioId === 'word' ? "Stop audio" : `Listen to "${currentWord.word}"`}
              aria-label={activeAudioId === 'word' ? "Stop audio" : `Listen to "${currentWord.word}"`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                backgroundColor: activeAudioId === 'word' ? '#dbeafe' : '#f1f5f9',
                color: activeAudioId === 'word' ? '#2563eb' : '#64748b',
                border: activeAudioId === 'word' ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                cursor: 'pointer',
                flexShrink: 0,
                alignSelf: 'center',
                transition: 'background-color 0.15s, color 0.15s, border-color 0.15s'
              }}
            >
              <Volume2 size={13} strokeWidth={activeAudioId === 'word' ? 2.5 : 2} />
            </button>
          )}

          {/* Inline Bangla meaning: only visible when explanation is ON */}
          {explanationOn && currentWord.meaningBn && (
            <span
              className="bangla-text"
              style={{
                fontSize: '1.25rem',
                color: '#334155',
                fontWeight: 500
              }}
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
          <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Metadata Sub-header (POS + pronunciation for vocab books; subtle origin badge for foreign phrases) */}
            {!isPhrase ? (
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
                <button
                  type="button"
                  onClick={() => handleToggleAudio('word', currentWord.word)}
                  title={activeAudioId === 'word' ? "Stop audio" : `Listen to "${currentWord.word}"`}
                  aria-label={activeAudioId === 'word' ? "Stop audio" : `Listen to "${currentWord.word}"`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    backgroundColor: activeAudioId === 'word' ? '#dbeafe' : '#f1f5f9',
                    color: activeAudioId === 'word' ? '#2563eb' : '#64748b',
                    border: activeAudioId === 'word' ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                    cursor: 'pointer',
                    flexShrink: 0,
                    transition: 'background-color 0.15s, color 0.15s, border-color 0.15s'
                  }}
                >
                  <Volume2 size={13} strokeWidth={activeAudioId === 'word' ? 2.5 : 2} />
                </button>
              </div>
            ) : currentWord.origin ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
              </div>
            ) : null}

            {/* Concise Meaning */}
            <div style={{ fontSize: '1.05rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
              <strong style={{ color: '#0f172a' }}>Meaning: </strong>
              <span>{currentWord.meaningEn}</span>
            </div>

            {/* Synonyms & Antonyms Block */}
            {(currentWord.synonyms.length > 0 || (!isPhrase && (currentWord.antonyms?.length ?? 0) > 0)) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.95rem' }}>
                {currentWord.synonyms.length > 0 && (
                  <div>
                    <strong style={{ color: '#166534' }}>Synonyms: </strong>
                    <span style={{ color: '#1f2937' }}>
                      {currentWord.synonyms.join(', ')}
                    </span>
                  </div>
                )}
                {!isPhrase && (currentWord.antonyms?.length ?? 0) > 0 && (
                  <div>
                    <strong style={{ color: '#991b1b' }}>Antonyms: </strong>
                    <span style={{ color: '#1f2937' }}>
                      {currentWord.antonyms!.join(', ')}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Contextual Demo Sentences with Audio */}
            <div style={{
              marginTop: '12px',
              paddingTop: '14px',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              {currentWord.examples.map((ex, exIdx) => {
                const isPlaying = activeAudioId === exIdx;
                return (
                  <div key={exIdx} style={{ fontSize: '0.95rem', lineHeight: 1.55, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(exIdx, ex.en)}
                      title={isPlaying ? "Stop audio" : "Listen to sentence"}
                      aria-label={isPlaying ? "Stop audio" : "Listen to sentence"}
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
                        cursor: 'pointer',
                        flexShrink: 0,
                        marginTop: '2px',
                        transition: 'background-color 0.15s, color 0.15s, border-color 0.15s'
                      }}
                    >
                      <Volume2 size={13} strokeWidth={isPlaying ? 2.5 : 2} />
                    </button>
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
          </div>
        ) : (
          /* When explanation is OFF, show an empty placeholder or subtle prompt that keeps layout clean */
          <div style={{
            marginTop: '24px',
            color: 'var(--text-light)',
            fontSize: '0.85rem',
            userSelect: 'none'
          }}>
            <span>(Explanation is off · Press Space or E or toggle button to reveal meaning)</span>
          </div>
        )}
      </div>

      {/* 5.3 Bottom Navigation & Study Progress Tracking */}
      <div className="study-bottom-nav">
        {/* Previous Button */}
        <button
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
            <span>{isStudied ? 'Marked as studied' : 'Mark as studied'}</span>
          </button>
        )}

        {/* Next / Finish Button */}
        <button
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
