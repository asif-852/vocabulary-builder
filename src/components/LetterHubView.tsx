import React from 'react';
import { ArrowLeft, CheckCircle2, Layers } from 'lucide-react';
import {
  getGroupVerbLetterMeta,
  getGroupVerbLetterWordIds,
  getIdiomLetterMeta,
  getIdiomLetterWordIds,
  getOneWordGenreMeta,
  getOneWordGenreWordIds,
  getPrepositionLetterMeta,
  getPrepositionLetterWordIds,
  getBagdharaBucketMeta,
  getBagdharaBucketWordIds,
  getEkkothayBucketMeta,
  getEkkothayBucketWordIds,
  getBiporitBucketMeta,
  getBiporitBucketWordIds,
  getShobdarthoBucketMeta,
  getShobdarthoBucketWordIds,
  getSomarthokBucketMeta,
  getSomarthokBucketWordIds,
  getSomoccharitoBucketMeta,
  getSomoccharitoBucketWordIds
} from '../data/catalog';
import { prefetchSourceWords } from '../data/index';
import { clearSavedStudyIndices, useStudyProgress } from '../hooks/useStudyProgress';
import { ResetConfirmButton } from './ResetConfirmButton';
import { cardButtonProps } from '../utils/a11y';

interface LetterHubViewProps {
  sourceId: 'idioms' | 'prepositions' | 'groupverbs' | 'oneword' | 'bagdhara' | 'ekkothay' | 'biporit' | 'shobdartho' | 'somarthok' | 'somoccharito';
  letter: string;
  progress: ReturnType<typeof useStudyProgress>;
  onBackToHome: () => void;
  onSelectSet: (setNumber: number) => void;
  onOpenRevision?: (letter: string) => void;
}

export const LetterHubView: React.FC<LetterHubViewProps> = ({
  sourceId,
  letter,
  progress,
  onBackToHome,
  onSelectSet,
  onOpenRevision
}) => {
  const isPrep = sourceId === 'prepositions';
  const isGroupVerb = sourceId === 'groupverbs';
  const isOneWord = sourceId === 'oneword';
  const isBagdhara = sourceId === 'bagdhara';
  const isEkkothay = sourceId === 'ekkothay';
  const isBiporit = sourceId === 'biporit';
  const isShobdartho = sourceId === 'shobdartho';
  const isSomarthok = sourceId === 'somarthok';
  const isSomoccharito = sourceId === 'somoccharito';
  const backLabel = isPrep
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
    : 'Back to Idioms & Phrases';

  if (isBagdhara) {
    const meta = getBagdharaBucketMeta(letter);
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
              <span className="bangla-text">{backLabel}</span>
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
            Group not found.
          </div>
        </div>
      );
    }

    const bucketWordIds = getBagdharaBucketWordIds(meta.bucketId);
    const bucketProg = progress.getIdsProgress(bucketWordIds);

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
            <span className="bangla-text">{backLabel}</span>
          </button>
        </div>

        {/* Bucket Header & Progress Card */}
        <div className="hub-header-card">
          <div>
            <div className="hub-card-eyebrow bangla-text">
              বাগধারা
            </div>
            <div className="hub-title-row">
              <h2 className="hub-card-title bangla-text">
                বর্ণগুচ্ছ: {meta.displayLabel}
              </h2>
              <ResetConfirmButton
                disabled={bucketProg.studiedCount === 0}
                confirmTitle="Reset group progress?"
                disabledTitle="No study progress to reset in this group"
                enabledTitle="Reset study progress for this group"
                resetKey={`bagdhara_${meta.bucketId}`}
                onConfirm={() => {
                  progress.resetIdsProgress(bucketWordIds);
                  clearSavedStudyIndices('bagdhara', meta.tiers.flatMap(t => t.sets.map(s => s.setNumber)));
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 500 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Group Progress: <strong>{bucketProg.studiedCount}</strong> / {bucketProg.totalCount} entries
              </span>
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                {bucketProg.percentage}%
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${bucketProg.percentage}%`,
                  backgroundColor: bucketProg.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Tiers & Card-Aligned Sets */}
        {meta.tiers.map(t => (
          <section key={t.tier} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 className="hub-section-title">
              Tier {t.tier} | {t.description}
            </h3>

            <div className="home-set-grid">
              {t.sets.map(s => {
                const setProg = progress.getSetProgress('bagdhara', s.setNumber);
                return (
                  <div
                    key={s.setNumber}
                    className="card-hover-accent"
                    onClick={() => onSelectSet(s.setNumber)}
                    {...cardButtonProps(() => onSelectSet(s.setNumber))}
                    onMouseEnter={() => prefetchSourceWords('bagdhara')}
                    onTouchStart={() => prefetchSourceWords('bagdhara')}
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
                      transition: 'border-color 0.15s ease, transform 0.15s ease',
                      boxShadow: 'var(--shadow-sm)'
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
                      {s.wordCount} {s.wordCount === 1 ? 'entry' : 'entries'} · {s.cardCount} {s.cardCount === 1 ? 'card' : 'cards'}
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
        ))}
      </div>
    );
  }

  if (isEkkothay || isBiporit || isShobdartho || isSomarthok || isSomoccharito) {
    const meta = isEkkothay
      ? getEkkothayBucketMeta(letter)
      : isBiporit
      ? getBiporitBucketMeta(letter)
      : isShobdartho
      ? getShobdarthoBucketMeta(letter)
      : isSomarthok
      ? getSomarthokBucketMeta(letter)
      : getSomoccharitoBucketMeta(letter);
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
              <span className="bangla-text">{backLabel}</span>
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
            Group not found.
          </div>
        </div>
      );
    }

    const bucketWordIds = isEkkothay
      ? getEkkothayBucketWordIds(meta.bucketId)
      : isBiporit
      ? getBiporitBucketWordIds(meta.bucketId)
      : isShobdartho
      ? getShobdarthoBucketWordIds(meta.bucketId)
      : isSomarthok
      ? getSomarthokBucketWordIds(meta.bucketId)
      : getSomoccharitoBucketWordIds(meta.bucketId);
    const bucketProg = progress.getIdsProgress(bucketWordIds);
    const unitSingular = isEkkothay ? 'entry' : isShobdartho || isSomarthok ? 'word' : 'pair';
    const unitPlural = isEkkothay ? 'entries' : isShobdartho || isSomarthok ? 'words' : 'pairs';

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
            <span className="bangla-text">{backLabel}</span>
          </button>
        </div>

        {/* Bucket Header & Progress Card */}
        <div className="hub-header-card">
          <div>
            <div className="hub-card-eyebrow bangla-text">
              {isEkkothay ? 'এক কথায় প্রকাশ' : isBiporit ? 'বিপরীত শব্দ' : isShobdartho ? 'শব্দার্থ' : isSomarthok ? 'সমার্থক শব্দ' : 'সমোচ্চারিত ভিন্নার্থক শব্দ'}
            </div>
            <div className="hub-title-row">
              <h2 className="hub-card-title bangla-text">
                বর্ণগুচ্ছ: {meta.displayLabel}
              </h2>
              <ResetConfirmButton
                disabled={bucketProg.studiedCount === 0}
                confirmTitle="Reset group progress?"
                disabledTitle="No study progress to reset in this group"
                enabledTitle="Reset study progress for this group"
                resetKey={`${sourceId}_${meta.bucketId}`}
                onConfirm={() => {
                  progress.resetIdsProgress(bucketWordIds);
                  clearSavedStudyIndices(sourceId, meta.sets.map(s => s.setNumber));
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 500 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Group Progress: <strong>{bucketProg.studiedCount}</strong> / {bucketProg.totalCount} {unitPlural}
              </span>
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                {bucketProg.percentage}%
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${bucketProg.percentage}%`,
                  backgroundColor: bucketProg.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Flat Sets Grid */}
        <div className="home-set-grid">
          {meta.sets.map(s => {
            const setProg = progress.getSetProgress(sourceId, s.setNumber);
            const cardCount = 'cardCount' in s && typeof s.cardCount === 'number'
              ? s.cardCount
              : isSomarthok
              ? s.wordCount
              : Math.ceil(s.wordCount / 5);
            return (
              <div
                key={s.setNumber}
                className="card-hover-accent"
                onClick={() => onSelectSet(s.setNumber)}
                {...cardButtonProps(() => onSelectSet(s.setNumber))}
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
                  transition: 'border-color 0.15s ease, transform 0.15s ease',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    Set {s.bucketSetNumber}
                  </span>
                  {setProg.status === 'completed' && (
                    <CheckCircle2 size={16} color="var(--success)" />
                  )}
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {s.wordCount} {s.wordCount === 1 ? unitSingular : unitPlural} · {cardCount} {cardCount === 1 ? 'card' : 'cards'}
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
        <div className="hub-header-card">
          <div>
            <div className="hub-card-eyebrow">
              Appropriate Preposition
            </div>
            <div className="hub-title-row">
              <h2 className="hub-card-title">
                {meta.displayLabel}
              </h2>
              <ResetConfirmButton
                disabled={letterProg.studiedCount === 0}
                confirmTitle="Reset letter progress?"
                disabledTitle="No study progress to reset for this letter"
                enabledTitle="Reset study progress for this letter"
                resetKey={`prepositions_${meta.letter}`}
                onConfirm={() => {
                  progress.resetIdsProgress(letterWordIds);
                  clearSavedStudyIndices('prepositions', meta.sets.map(s => s.setNumber));
                }}
              />
            </div>
            <p className="prep-legend" style={{ marginTop: '4px' }}>
              Note: sb = somebody | sth = something
            </p>
          </div>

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
                className="card-hover-accent"
                onClick={() => onSelectSet(s.setNumber)}
                {...cardButtonProps(() => onSelectSet(s.setNumber))}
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
                  transition: 'border-color 0.15s ease, transform 0.15s ease',
                  boxShadow: 'var(--shadow-sm)'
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

  if (isOneWord) {
    const meta = getOneWordGenreMeta(letter);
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
            Genre not found.
          </div>
        </div>
      );
    }

    const genreWordIds = getOneWordGenreWordIds(meta.genreId);
    const genreProg = progress.getIdsProgress(genreWordIds);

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

        {/* Genre Header & Progress Card */}
        <div className="hub-header-card">
          <div>
            <div className="hub-card-eyebrow">
              One Word Substitution
            </div>
            <div className="hub-title-row">
              <h2 className="hub-card-title">
                {meta.title}
              </h2>
              <ResetConfirmButton
                disabled={genreProg.studiedCount === 0}
                confirmTitle="Reset genre progress?"
                disabledTitle="No study progress to reset in this genre"
                enabledTitle="Reset study progress for this genre"
                resetKey={`oneword_${meta.genreId}`}
                onConfirm={() => {
                  progress.resetIdsProgress(genreWordIds);
                  clearSavedStudyIndices('oneword', meta.tiers.flatMap(t => t.sets.map(s => s.setNumber)));
                }}
              />
            </div>
            <p className="hub-card-desc">
              {meta.subtitle}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 500 }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Genre Progress: <strong>{genreProg.studiedCount}</strong> / {genreProg.totalCount} entries
              </span>
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                {genreProg.percentage}%
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${genreProg.percentage}%`,
                  backgroundColor: genreProg.status === 'completed' ? 'var(--success)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Tiers & Clustered Sets */}
        {meta.tiers.map(t => (
          <section key={t.tier} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 className="hub-section-title">
              Tier {t.tier} | {t.description}
            </h3>

            <div className="home-set-grid">
              {t.sets.map(s => {
                const setProg = progress.getSetProgress('oneword', s.setNumber);
                return (
                  <div
                    key={s.setNumber}
                    className="card-hover-accent"
                    onClick={() => onSelectSet(s.setNumber)}
                    {...cardButtonProps(() => onSelectSet(s.setNumber))}
                    onMouseEnter={() => prefetchSourceWords('oneword')}
                    onTouchStart={() => prefetchSourceWords('oneword')}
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
                      transition: 'border-color 0.15s ease, transform 0.15s ease',
                      boxShadow: 'var(--shadow-sm)'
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
                      {s.wordCount} {s.wordCount === 1 ? 'entry' : 'entries'} · {s.cardCount} {s.cardCount === 1 ? 'card' : 'cards'}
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
        ))}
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
      <div className="hub-header-card">
        <div>
          <div className="hub-card-eyebrow">
            {isGroupVerb ? 'Phrasal Verbs' : 'Idioms and Phrases'}
          </div>
          <div className="hub-title-row">
            <h2 className="hub-card-title">
              Letter {meta.letter}
            </h2>
            <ResetConfirmButton
              disabled={letterProg.studiedCount === 0}
              confirmTitle="Reset letter progress?"
              disabledTitle="No study progress to reset for this letter"
              enabledTitle="Reset study progress for this letter"
              resetKey={`${sourceId}_${meta.letter}`}
              onConfirm={() => {
                progress.resetIdsProgress(letterWordIds);
                clearSavedStudyIndices(sourceId, meta.tiers.flatMap(t => t.sets.map(s => s.setNumber)));
              }}
            />
          </div>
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
              <h3 className="hub-section-title">
                Tier {t.tier} | {t.description}
              </h3>
            )}

            <div className="home-set-grid">
              {t.sets.map(s => {
                const setProg = progress.getSetProgress(sourceId, s.setNumber);
                return (
                  <div
                    key={s.setNumber}
                    className="card-hover-accent"
                    onClick={() => onSelectSet(s.setNumber)}
                    {...cardButtonProps(() => onSelectSet(s.setNumber))}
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
                      transition: 'border-color 0.15s ease, transform 0.15s ease',
                      boxShadow: 'var(--shadow-sm)'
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

      {/* Quick Recap Tile for Phrasal Verbs (tiered letters only, placed after all tiers) */}
      {isGroupVerb &&
        onOpenRevision &&
        meta.totalTiers > 1 &&
        'revisionFamilyCount' in meta &&
        meta.revisionCardCount > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 className="hub-section-title">
              Quick Recap | Grouped by base verb
            </h3>
            <div className="home-set-grid">
              <div
                className="card-hover-recap"
                onClick={() => onOpenRevision(meta.letter)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenRevision(meta.letter);
                  }
                }}
                style={{
                  backgroundColor: '#eef2ff',
                  border: '1px solid #a5b4fc',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  transition: 'border-color 0.15s ease, transform 0.15s ease',
                  boxShadow: 'var(--shadow-sm)'
                }}
                onMouseEnter={() => prefetchSourceWords('groupverbs')}
                onTouchStart={() => prefetchSourceWords('groupverbs')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Layers size={15} color="#4f46e5" />
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#312e81' }}>
                    Quick Recap
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#4338ca' }}>
                  {meta.revisionFamilyCount} {meta.revisionFamilyCount === 1 ? 'group' : 'groups'}
                </div>
              </div>
            </div>
          </section>
        )}
    </div>
  );
};
