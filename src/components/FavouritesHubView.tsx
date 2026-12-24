import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Star } from 'lucide-react';
import { ResetConfirmButton } from './ResetConfirmButton';
import { VocabSourceId, VocabWord } from '../data/vocabSchema';
import {
  SOURCES_INFO,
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
import {
  FAV_SET_SIZE,
  getFavouriteSetCount,
  getFavouriteSetSize,
  sortFavouriteWords
} from '../data/favourites';
import { getSourceWords, isSourceLoaded, loadSourceWords } from '../data/index';
import type { FavouritesApi } from '../hooks/useFavourites';
import { cardButtonProps } from '../utils/a11y';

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
  const isBagdhara = isBagdharaSource(sourceId);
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
      : sourceId === 'bagdhara' || sourceId === 'ekkothay'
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
    : isBagdhara
    ? 'Back to বাগধারা'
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
  const singularNoun = isPhrase ? 'phrase' : isBiporit || isSomoccharito ? 'pair' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entry' : 'word';
  const pluralNoun = isPhrase ? 'phrases' : isBiporit || isSomoccharito ? 'pairs' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entries' : 'words';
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
        <div>
          <div className={isBangla ? 'hub-card-eyebrow bangla-text' : 'hub-card-eyebrow'}>
            {sourceInfo.title}
          </div>

          <div className="hub-title-row">
            <h2
              className="hub-card-title"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}
            >
              <Star size={19} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0, marginTop: '3px' }} />
              <span>{favLabel}</span>
            </h2>

            {count > 0 && (
              <ResetConfirmButton
                icon="trash"
                triggerLabel="Clear"
                confirmTitle="Clear favourites?"
                confirmActionLabel="Clear"
                enabledTitle="Remove all favourites for this source"
                resetKey={`${sourceId}_${count}`}
                onConfirm={() => favourites.clearSourceFavourites(sourceId)}
              />
            )}
          </div>

          <p className="hub-card-desc">
            {count > 0
              ? `Saved ${pluralNoun} for focused review · sorted ${isBangla ? 'alphabetically' : 'A–Z'}`
              : `No ${pluralNoun} saved yet`}
          </p>
        </div>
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
                {...cardButtonProps(() => onSelectFavSet(k))}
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
