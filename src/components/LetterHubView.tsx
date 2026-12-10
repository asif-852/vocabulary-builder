import React from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import {
  getGroupVerbLetterMeta,
  getGroupVerbLetterWordIds,
  getIdiomLetterMeta,
  getIdiomLetterWordIds,
  getPrepositionLetterMeta,
  getPrepositionLetterWordIds
} from '../data/catalog';
import { prefetchSourceWords } from '../data/index';
import { useStudyProgress } from '../hooks/useStudyProgress';

interface LetterHubViewProps {
  sourceId: 'idioms' | 'prepositions' | 'groupverbs';
  letter: string;
  progress: ReturnType<typeof useStudyProgress>;
  onBackToHome: () => void;
  onSelectSet: (setNumber: number) => void;
}

export const LetterHubView: React.FC<LetterHubViewProps> = ({
  sourceId,
  letter,
  progress,
  onBackToHome,
  onSelectSet
}) => {
  const isPrep = sourceId === 'prepositions';
  const isGroupVerb = sourceId === 'groupverbs';
  const backLabel = isPrep
    ? 'Back to Appropriate Preposition'
    : isGroupVerb
    ? 'Back to Group Verbs'
    : 'Back to Idioms & Phrases';

  if (isPrep) {
    const meta = getPrepositionLetterMeta(letter);
    if (!meta) {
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
            color: 'var(--text-secondary)'
          }}>
            Letter not found.
          </div>
        </div>
      );
    }

    const letterWordIds = getPrepositionLetterWordIds(meta.letter);
    const letterProg = progress.getIdsProgress(letterWordIds);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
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

        {/* Letter Header & Progress Card */}
        <div style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: '22px 24px',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div>
            <div style={{
              fontSize: '0.85rem',
              color: 'var(--text-muted)',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              Appropriate Preposition
            </div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
              {meta.displayLabel}
            </h2>
            <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {meta.totalWords} {meta.totalWords === 1 ? 'entry' : 'entries'} · {meta.totalSets} set{meta.totalSets === 1 ? '' : 's'}
            </p>
          </div>

          <p className="prep-legend">
            Notice: sb = somebody · sth = something
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 500 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Letter Progress: <strong>{letterProg.studiedCount}</strong> / {letterProg.totalCount} entries
              </span>
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                {letterProg.percentage}%
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${letterProg.percentage}%`,
                  backgroundColor: letterProg.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Flat Sets Grid (strictly sets of 25, no tiers) */}
        <div className="home-set-grid">
          {meta.sets.map(s => {
            const setProg = progress.getSetProgress('prepositions', s.setNumber);
            return (
              <div
                key={s.setNumber}
                onClick={() => onSelectSet(s.setNumber)}
                onMouseEnter={() => prefetchSourceWords('prepositions')}
                onTouchStart={() => prefetchSourceWords('prepositions')}
                style={{
                  backgroundColor: '#ffffff',
                  border: setProg.status === 'completed'
                    ? '1px solid #86efac'
                    : '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  transition: 'all 0.15s ease',
                  boxShadow: 'var(--shadow-sm)'
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.borderColor = 'var(--accent-primary)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.borderColor = setProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                  e.currentTarget.style.transform = 'none';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    Set {s.letterSetNumber}
                  </span>
                  {setProg.status === 'completed' && (
                    <CheckCircle2 size={16} color="var(--success)" />
                  )}
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {s.wordCount} {s.wordCount === 1 ? 'entry' : 'entries'}
                </div>

                <div>
                  {setProg.status === 'completed' && (
                    <span className="status-badge completed">
                      Completed ({setProg.studiedCount}/{setProg.totalCount})
                    </span>
                  )}
                  {setProg.status === 'in_progress' && (
                    <span className="status-badge in-progress">
                      In progress ({setProg.studiedCount}/{setProg.totalCount})
                    </span>
                  )}
                  {setProg.status === 'not_started' && (
                    <span className="status-badge not-started">
                      Not started ({s.wordCount})
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const meta = isGroupVerb ? getGroupVerbLetterMeta(letter) : getIdiomLetterMeta(letter);
  const singular = isGroupVerb ? 'entry' : 'phrase';
  const plural = isGroupVerb ? 'entries' : 'phrases';

  if (!meta) {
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
          color: 'var(--text-secondary)'
        }}>
          Letter not found.
        </div>
      </div>
    );
  }

  const letterWordIds = isGroupVerb ? getGroupVerbLetterWordIds(meta.letter) : getIdiomLetterWordIds(meta.letter);
  const letterProg = progress.getIdsProgress(letterWordIds);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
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

      {/* Letter Header & Progress Card */}
      <div style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        padding: '22px 24px',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}>
        <div>
          <div style={{
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.05em'
          }}>
            {isGroupVerb ? 'Group Verbs' : 'Idioms and Phrases'}
          </div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
            Letter {meta.letter}
          </h2>
          <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {meta.totalWords} {meta.totalWords === 1 ? singular : plural} · {meta.totalTiers} tier{meta.totalTiers === 1 ? '' : 's'} · {meta.totalSets} set{meta.totalSets === 1 ? '' : 's'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 500 }}>
            <span style={{ color: 'var(--text-secondary)' }}>
              Letter Progress: <strong>{letterProg.studiedCount}</strong> / {letterProg.totalCount} {plural}
            </span>
            <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
              {letterProg.percentage}%
            </span>
          </div>
          <div className="progress-bar-track">
            <div
              className="progress-bar-fill"
              style={{
                width: `${letterProg.percentage}%`,
                backgroundColor: letterProg.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
              }}
            />
          </div>
        </div>
      </div>

      {/* Tiers & Sets */}
      {meta.tiers.map(t => {
        return (
          <section key={t.tier} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {meta.totalTiers > 1 && (
              <h3 style={{
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                padding: '0 2px'
              }}>
                Tier {t.tier} · {t.description}
              </h3>
            )}

            <div className="home-set-grid">
              {t.sets.map(s => {
                const setProg = progress.getSetProgress(sourceId, s.setNumber);
                return (
                  <div
                    key={s.setNumber}
                    onClick={() => onSelectSet(s.setNumber)}
                    onMouseEnter={() => prefetchSourceWords(sourceId)}
                    onTouchStart={() => prefetchSourceWords(sourceId)}
                    style={{
                      backgroundColor: '#ffffff',
                      border: setProg.status === 'completed'
                        ? '1px solid #86efac'
                        : '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      padding: '14px 12px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      transition: 'all 0.15s ease',
                      boxShadow: 'var(--shadow-sm)'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.borderColor = 'var(--accent-primary)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.borderColor = setProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                      e.currentTarget.style.transform = 'none';
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                        Set {s.tierSetNumber}
                      </span>
                      {setProg.status === 'completed' && (
                        <CheckCircle2 size={16} color="var(--success)" />
                      )}
                    </div>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {s.wordCount} {s.wordCount === 1 ? singular : plural}
                    </div>

                    <div>
                      {setProg.status === 'completed' && (
                        <span className="status-badge completed">
                          Completed ({setProg.studiedCount}/{setProg.totalCount})
                        </span>
                      )}
                      {setProg.status === 'in_progress' && (
                        <span className="status-badge in-progress">
                          In progress ({setProg.studiedCount}/{setProg.totalCount})
                        </span>
                      )}
                      {setProg.status === 'not_started' && (
                        <span className="status-badge not-started">
                          Not started ({s.wordCount})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
