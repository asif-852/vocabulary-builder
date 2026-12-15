import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Star, Trash2 } from 'lucide-react';
import { VocabSourceId, VocabWord } from '../data/vocabSchema';
import {
  SOURCES_INFO,
  isGroupVerbSource,
  isOneWordSource,
  isPhraseSource,
  isPrepositionSource,
  isBanglaSource,
  isEkkothaySource,
  isBiporitSource,
  isShobdarthoSource,
  isSomarthokSource,
  isSomoccharitoSource
} from '../data/catalog';
import {
  FAV_SET_SIZE,
  getFavouriteSetCount,
  getFavouriteSetSize,
  sortFavouriteWords
} from '../data/favourites';
import { getSourceWords, isSourceLoaded, loadSourceWords } from '../data/index';
import type { FavouritesApi } from '../hooks/useFavourites';

interface FavouritesHubViewProps {
  sourceId: VocabSourceId;
  favourites: FavouritesApi;
  onBackToHome: () => void;
  onSelectFavSet: (setNumber: number) => void;
}

export const FavouritesHubView: React.FC<FavouritesHubViewProps> = ({
  sourceId,
  favourites,
  onBackToHome,
  onSelectFavSet
}) => {
  const sourceInfo = SOURCES_INFO[sourceId];
  const isPhrase = isPhraseSource(sourceId);
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isOneWord = isOneWordSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);
  const isSomoccharito = isSomoccharitoSource(sourceId);
  const isBangla = isBanglaSource(sourceId);
  const favLabel =
    sourceId === 'idioms'
      ? 'Favourite Idioms'
      : sourceId === 'foreign'
      ? 'Favourite Foreign Phrases'
      : sourceId === 'prepositions'
      ? 'Favourite Prepositions'
      : sourceId === 'groupverbs'
      ? 'Favourite Phrasal Verbs'
      : sourceId === 'oneword'
      ? 'Favourite Substitutions'
      : sourceId === 'ekkothay'
      ? 'Favourite Entries'
      : sourceId === 'biporit' || sourceId === 'somoccharito'
      ? 'Favourite Pairs'
      : 'Favourite Words';
  const backLabel = isPhrase
    ? 'Back to Idioms & Phrases'
    : isPrep
    ? 'Back to Appropriate Preposition'
    : isGroupVerb
    ? 'Back to Phrasal Verbs'
    : isOneWord
    ? 'Back to One Word Substitution'
    : isEkkothay
    ? 'Back to এক কথায় প্রকাশ'
    : isBiporit
    ? 'Back to বিপরীত শব্দ'
    : isShobdartho
    ? 'Back to শব্দার্থ'
    : isSomarthok
    ? 'Back to সমার্থক শব্দ'
    : isSomoccharito
    ? 'Back to সমোচ্চারিত শব্দ'
    : 'Back to Set List';
  const singularNoun = isPhrase ? 'phrase' : isBiporit || isSomoccharito ? 'pair' : isPrep || isGroupVerb || isOneWord || isEkkothay ? 'entry' : 'word';
  const pluralNoun = isPhrase ? 'phrases' : isBiporit || isSomoccharito ? 'pairs' : isPrep || isGroupVerb || isOneWord || isEkkothay ? 'entries' : 'words';
  const favIds = favourites.getSourceFavouriteIds(sourceId);
  const count = favIds.length;
  const setCount = getFavouriteSetCount(count);

  const [sourceWords, setSourceWords] = useState<VocabWord[] | null>(() =>
    isSourceLoaded(sourceId) ? getSourceWords(sourceId) : null
  );

  useEffect(() => {
    if (isSourceLoaded(sourceId)) {
      setSourceWords(getSourceWords(sourceId));
      return;
    }
    if (count === 0) {
      setSourceWords(null);
      return;
    }

    let cancelled = false;
    setSourceWords(null);
    loadSourceWords(sourceId)
      .then(words => {
        if (!cancelled) setSourceWords(words);
      })
      .catch(() => {
        // Range text simply remains omitted if speculative load fails
      });

    return () => {
      cancelled = true;
    };
  }, [sourceId, count]);

  const sortedFavWords = useMemo(() => {
    if (!sourceWords || count === 0) return null;
    const idSet = new Set(favIds);
    return sortFavouriteWords(sourceWords.filter(w => idSet.has(w.id)));
  }, [sourceWords, favIds, count]);

  const clearWrapRef = useRef<HTMLDivElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setConfirmClear(false);
  }, [sourceId, count]);

  useEffect(() => {
    if (!confirmClear) return;
    const onPointerDown = (e: PointerEvent) => {
      if (clearWrapRef.current && !clearWrapRef.current.contains(e.target as Node)) {
        setConfirmClear(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmClear(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmClear]);

  const handleConfirmClear = () => {
    setConfirmClear(false);
    favourites.clearSourceFavourites(sourceId);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <button
          onClick={onBackToHome}
          className="pill-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span className={isBangla ? 'bangla-text' : undefined}>{backLabel}</span>
        </button>
      </div>

      {/* Header Card */}
      <div
        className="hub-header-card"
        style={{
          borderColor: '#fcd34d',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div className={isBangla ? 'hub-card-eyebrow bangla-text' : 'hub-card-eyebrow'}>
            {sourceInfo.title}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '10px',
              marginTop: '2px'
            }}
          >
            <h2
              className="hub-card-title"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                marginTop: 0,
                minWidth: 0
              }}
            >
              <Star size={19} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0, marginTop: '3px' }} />
              <span>{favLabel}</span>
            </h2>

            {count > 0 && (
              <div className="reset-action-wrap" ref={clearWrapRef}>
                <button
                  type="button"
                  onClick={() => setConfirmClear(prev => !prev)}
                  className={`reset-trigger-btn ${confirmClear ? 'is-open' : ''}`}
                  aria-expanded={confirmClear}
                  aria-haspopup="dialog"
                  title="Remove all favourites for this source"
                >
                  <Trash2 size={13} className="reset-trigger-icon" />
                  <span>Clear</span>
                </button>

                {confirmClear && (
                  <div className="reset-confirm-popover" role="alertdialog" aria-label="Confirm clear favourites">
                    <div className="reset-confirm-title">Clear favourites?</div>
                    <div className="reset-confirm-actions">
                      <button
                        type="button"
                        className="reset-confirm-yes"
                        onClick={handleConfirmClear}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="reset-confirm-cancel"
                        onClick={() => setConfirmClear(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="hub-card-desc">
            {count > 0
              ? `${count} ${count === 1 ? singularNoun : pluralNoun} · ${setCount} set${setCount === 1 ? '' : 's'} · sorted ${isBangla ? 'alphabetically' : 'A–Z'}`
              : `No ${pluralNoun} yet`}
          </p>
        </div>

        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {isPhrase
            ? `Keep tricky or frequently missed ${pluralNoun} here for focused review. Each set works with Study cards and Find the Meaning practice mode.`
            : isPrep
            ? 'Keep tricky or frequently missed prepositions here for focused review. Each set works with Study cards and Sentence Completion practice mode.'
            : isGroupVerb
            ? 'Keep tricky or frequently missed phrasal verbs here for focused review. Each set works with Study cards and Sentence Completion practice mode.'
            : isOneWord
            ? 'Keep tricky or frequently missed substitutions here for focused review. Each set works with 5-entry Study cards and One Word Substitution MCQs.'
            : isEkkothay
            ? 'Keep tricky or frequently missed expressions here for focused review. Each set works with 5-entry thematic Study cards and One-Word Expression MCQ.'
            : isBiporit
            ? 'Keep tricky or frequently missed antonym pairs here for focused review. Each set works with 5-pair Study cards and Antonyms MCQ.'
            : isShobdartho
            ? 'Keep tricky or frequently missed words here for focused review. Each set works with 5-word Study cards and Word Meaning MCQ.'
            : isSomarthok
            ? 'Keep tricky or frequently missed headwords here for focused review. Each set works with synonym chip-cloud Study cards and Synonyms MCQ.'
            : isSomoccharito
            ? 'Keep tricky or frequently missed confusable pairs here for focused review. Each set works with 5-pair Study cards and Confusable Pairs MCQ.'
            : 'Keep tricky or frequently missed words here for focused review. Each set works with Study cards and all 5 practice modes.'}
        </p>
      </div>

      {/* Empty State or Sets Grid */}
      {count === 0 ? (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            padding: '44px 24px',
            boxShadow: 'var(--shadow-sm)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <Star size={48} color="#fcd34d" />
          <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', maxWidth: '460px', lineHeight: 1.5 }}>
            Tap the ☆ at the top-right of any study card, or star the {pluralNoun} you miss in practice, to collect them here.
          </p>
        </div>
      ) : (
        <div className="home-set-grid">
          {Array.from({ length: setCount }, (_, i) => i + 1).map(k => {
            const size = getFavouriteSetSize(count, k);
            const slice = sortedFavWords
              ? sortedFavWords.slice((k - 1) * FAV_SET_SIZE, k * FAV_SET_SIZE)
              : null;
            const rangeText =
              slice && slice.length > 0
                ? slice.length === 1
                  ? slice[0].word
                  : `${slice[0].word} – ${slice[slice.length - 1].word}`
                : null;

            return (
              <div
                key={k}
                className="card-hover-fav"
                onClick={() => onSelectFavSet(k)}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  transition: 'border-color 0.15s ease, transform 0.15s ease',
                  boxShadow: 'var(--shadow-sm)',
                  minWidth: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <Star size={14} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0, marginTop: '3px' }} />
                  <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
                    Favourites Set {k}
                  </span>
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  {size} {size === 1 ? singularNoun : pluralNoun}
                </div>

                {rangeText && (
                  <div
                    className={isBangla ? 'bangla-text' : undefined}
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      ...(isBangla ? { padding: '2px 2px 2px 5px', margin: '-2px 0 -2px -5px' } : {})
                    }}
                    title={rangeText}
                  >
                    {rangeText}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
