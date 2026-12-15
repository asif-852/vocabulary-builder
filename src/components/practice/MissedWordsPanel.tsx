import React from 'react';
import { Star } from 'lucide-react';
import type { VocabWord } from '../../data/vocabSchema';
import type { FavouritesApi } from '../../hooks/useFavourites';

interface MissedWordsPanelProps {
  missedWords: VocabWord[];
  favourites: FavouritesApi;
  isPhrase?: boolean;
  pluralLabel?: string;
}

export const MissedWordsPanel: React.FC<MissedWordsPanelProps> = ({
  missedWords,
  favourites,
  isPhrase = false,
  pluralLabel
}) => {
  if (missedWords.length === 0) return null;

  const allFav = missedWords.every(w => favourites.isFavourite(w.id));
  const headingNoun = pluralLabel ?? (isPhrase ? 'Phrases' : 'Words');

  return (
    <div
      style={{
        width: '100%',
        textAlign: 'left',
        backgroundColor: '#fffbeb',
        border: '1px solid #fcd34d',
        borderRadius: 'var(--radius-md)',
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <strong style={{ color: '#92400e', fontSize: '0.95rem' }}>
          {headingNoun} you missed ({missedWords.length})
        </strong>
        <button
          type="button"
          className="pill-button"
          disabled={allFav}
          onClick={() => favourites.addFavourites(missedWords.map(w => w.id))}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.8rem',
            opacity: allFav ? 0.6 : 1,
            cursor: allFav ? 'default' : 'pointer'
          }}
        >
          {allFav ? '✓ All in Favourites' : (
            <>
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              <span>Add all to Favourites</span>
            </>
          )}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {missedWords.map(w => {
          const fav = favourites.isFavourite(w.id);
          return (
            <div
              key={w.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                backgroundColor: '#ffffff',
                border: '1px solid #fde68a',
                borderRadius: 'var(--radius-sm)',
                padding: '6px 10px'
              }}
            >
              <div style={{ minWidth: 0, display: 'flex', flexDirection: w.antonymPair ? 'row' : 'column', gap: w.antonymPair ? '6px' : '2px', flexWrap: 'wrap', alignItems: w.antonymPair ? 'baseline' : 'flex-start' }}>
                <strong
                  className={/[\u0980-\u09FF]/.test(w.word) ? 'bangla-text' : undefined}
                  style={{ color: 'var(--text-primary)', lineHeight: 1.35 }}
                >
                  {w.word}
                </strong>
                <span className="bangla-text" style={{ color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1.4 }}>
                  {w.antonymPair ? `↔ ${w.antonymPair.right}` : w.meaningBn}
                </span>
              </div>
              <button
                type="button"
                aria-pressed={fav}
                aria-label={fav ? `Remove ${w.word} from favourites` : `Add ${w.word} to favourites`}
                title={fav ? 'Remove from favourites' : 'Add to favourites'}
                onClick={() => favourites.toggleFavourite(w.id)}
                style={{ display: 'inline-flex', padding: '4px', flexShrink: 0 }}
              >
                <Star size={18} fill={fav ? '#f59e0b' : 'none'} color={fav ? '#f59e0b' : '#94a3b8'} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
