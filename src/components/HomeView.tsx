import React, { useEffect, useRef } from 'react';
import { AppUniverse, VocabSourceId } from '../data/vocabSchema';
import {
  BANGLA_SIDEBAR_ITEMS,
  SIDEBAR_SECTIONS,
  SOURCES_INFO,
  getGroupVerbLetterWordIds,
  getIdiomLetterWordIds,
  getOneWordGenreWordIds,
  getPrepositionLetterWordIds,
  getEkkothayBucketWordIds,
  getBiporitBucketWordIds,
  getShobdarthoBucketWordIds,
  getSomarthokBucketWordIds,
  getSomoccharitoBucketWordIds,
  getSourceSetsMeta,
  getSourceWordIds,
  isBanglaSource
} from '../data/catalog';
import {
  FOREIGN_SETS_META,
  IDIOMS_LETTERS_META,
  IDIOMS_TOTAL_CATALOG_WORDS
} from '../data/idiomsMeta';
import { PREPOSITIONS_LETTERS_META } from '../data/prepositionsMeta';
import { GROUPVERBS_LETTERS_META } from '../data/groupVerbsMeta';
import { ONEWORD_GENRES_META } from '../data/oneWordMeta';
import { EKKOTHAY_BUCKETS_META } from '../data/ekkothayMeta';
import { BIPORIT_BUCKETS_META } from '../data/biporitMeta';
import { SHOBDARTHO_BUCKETS_META } from '../data/shobdarthoMeta';
import { SOMARTHOK_BUCKETS_META } from '../data/somarthokMeta';
import { SOMOCCHARITO_BUCKETS_META } from '../data/somoccharitoMeta';
import { prefetchSourceWords } from '../data/index';
import { getFavouriteSetCount } from '../data/favourites';
import { useStudyProgress } from '../hooks/useStudyProgress';
import type { FavouritesApi } from '../hooks/useFavourites';
import { BackupControls } from './BackupControls';
import { RotateCcw, CheckCircle2, Lock, X, BookOpen, Star } from 'lucide-react';

interface HomeViewProps {
  universe: AppUniverse;
  activeSource: VocabSourceId;
  onSelectSource: (sourceId: VocabSourceId) => void;
  onSelectSet: (sourceId: VocabSourceId, setNumber: number) => void;
  onSelectLetter: (
    sourceId: 'idioms' | 'prepositions' | 'groupverbs' | 'oneword' | 'ekkothay' | 'biporit' | 'shobdartho' | 'somarthok' | 'somoccharito',
    letter: string
  ) => void;
  onOpenFavourites: (sourceId: VocabSourceId) => void;
  progress: ReturnType<typeof useStudyProgress>;
  favourites: FavouritesApi;
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  universe,
  activeSource,
  onSelectSource,
  onSelectSet,
  onSelectLetter,
  onOpenFavourites,
  progress,
  favourites,
  isDrawerOpen,
  onCloseDrawer
}) => {
  const sidebarRef = useRef<HTMLElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const activeTab: VocabSourceId = activeSource === 'foreign' ? 'idioms' : activeSource;

  // Lock page scroll & handle Escape key while mobile drawer is open
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.classList.add('drawer-open');
    } else {
      document.body.classList.remove('drawer-open');
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDrawerOpen) {
        onCloseDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('drawer-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen, onCloseDrawer]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isDrawerOpen) return;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !sidebarRef.current) return;
    const dx = Math.min(0, e.touches[0].clientX - touchStartX.current);
    sidebarRef.current.style.transition = 'none';
    sidebarRef.current.style.transform = `translateX(${dx}px)`;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !sidebarRef.current) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    sidebarRef.current.style.transition = '';
    sidebarRef.current.style.transform = '';
    if (dx < -60) {
      onCloseDrawer();
    }
  };

  const handleReset = (sourceId: VocabSourceId, title: string) => {
    if (window.confirm(`Are you sure you want to reset all Study progress for ${title}? This cannot be undone.`)) {
      if (sourceId === 'idioms') {
        progress.resetSourceProgress('idioms');
        progress.resetSourceProgress('foreign');
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (
              key &&
              (key.startsWith('vocab_builder_study_idx_idioms_') ||
                key.startsWith('vocab_builder_study_idx_foreign_'))
            ) {
              localStorage.removeItem(key);
            }
          }
        } catch {
          // ignore
        }
        return;
      }

      progress.resetSourceProgress(sourceId);
      try {
        const prefix = `vocab_builder_study_idx_${sourceId}_`;
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && key.startsWith(prefix)) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        // ignore
      }
    }
  };

  const info = SOURCES_INFO[activeTab];
  const sets =
    activeTab === 'idioms' ||
    activeTab === 'prepositions' ||
    activeTab === 'groupverbs' ||
    activeTab === 'oneword' ||
    activeTab === 'ekkothay' ||
    activeTab === 'biporit' ||
    activeTab === 'shobdartho' ||
    activeTab === 'somarthok' ||
    activeTab === 'somoccharito'
      ? []
      : getSourceSetsMeta(activeTab);
  const idiomsReadyIds = getSourceWordIds('idioms');
  const foreignWordIds = getSourceWordIds('foreign');
  const combinedPhraseProg = progress.getIdsProgress([...idiomsReadyIds, ...foreignWordIds]);
  const idiomsOnlyProg = progress.getIdsProgress(idiomsReadyIds);
  const foreignOnlyProg = progress.getIdsProgress(foreignWordIds);
  const sourceProg = activeTab === 'idioms' ? combinedPhraseProg : progress.getSourceProgress(activeTab);

  const warmSource = () => {
    if (activeTab === 'idioms') {
      prefetchSourceWords('idioms');
      prefetchSourceWords('foreign');
    } else {
      prefetchSourceWords(activeTab);
    }
  };

  return (
    <div className="home-layout">
      {/* Left Sidebar slot (fixed on desktop, slide-in drawer on mobile <= 860px) */}
      <div className="home-sidebar-slot">
        <aside
          id="home-sidebar"
          ref={sidebarRef}
          className={`home-sidebar ${isDrawerOpen ? 'open' : ''}`}
          aria-label="Word libraries"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
        {/* Mobile Drawer Header */}
        <div className="drawer-head">
          <div style={{
            backgroundColor: '#2563eb',
            color: '#ffffff',
            borderRadius: '8px',
            padding: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <BookOpen size={18} />
          </div>
          <div className="drawer-head-title">
            Vocabulary <span className="brand-gradient-text">Pro</span>
          </div>
          <button
            type="button"
            className="mobile-icon-btn drawer-close-btn"
            onClick={onCloseDrawer}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {universe === 'bangla' ? (
          <>
            <div className="sidebar-section-label bangla-text">
              বাংলা বিরচন
            </div>

            <nav className="sidebar-source-list" aria-label="Bangla Birochon">
              {BANGLA_SIDEBAR_ITEMS.map(item => {
                if (!item.ready || !item.sourceId) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled
                      className="sidebar-source-btn is-soon"
                      title="Coming soon"
                    >
                      <span className="sidebar-source-name bangla-text">{item.titleBn}</span>
                      <span className="sidebar-soon-badge">Soon</span>
                    </button>
                  );
                }

                const srcInfo = SOURCES_INFO[item.sourceId];
                const isSelected = activeTab === item.sourceId;
                const srcProg = progress.getSourceProgress(item.sourceId);

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar-source-btn ${isSelected ? 'active' : ''}`}
                    aria-current={isSelected ? 'page' : undefined}
                    onClick={() => {
                      onSelectSource(item.sourceId!);
                      onCloseDrawer();
                    }}
                  >
                    <span className="sidebar-source-name bangla-text">{item.titleBn}</span>
                    <span className="sidebar-source-count">
                      {srcProg.studiedCount}/{srcInfo.totalWords}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        ) : (
          SIDEBAR_SECTIONS.map((section, idx) => (
            <React.Fragment key={section.label}>
              <div
                className="sidebar-section-label"
                style={idx > 0 ? { marginTop: '8px' } : undefined}
              >
                {section.label}
              </div>

              <nav className="sidebar-source-list" aria-label={section.label}>
                {section.sources.map(src => {
                  const srcInfo = SOURCES_INFO[src];
                  const isSelected = activeTab === src;
                  const srcProg = src === 'idioms' ? combinedPhraseProg : progress.getSourceProgress(src);
                  const totalDisplay = src === 'idioms' ? combinedPhraseProg.totalCount : srcInfo.totalWords;

                  return (
                    <button
                      key={src}
                      type="button"
                      className={`sidebar-source-btn ${isSelected ? 'active' : ''}`}
                      aria-current={isSelected ? 'page' : undefined}
                      onClick={() => {
                        onSelectSource(src);
                        onCloseDrawer();
                      }}
                    >
                      <span className="sidebar-source-name">{srcInfo.shortTitle}</span>
                      <span className="sidebar-source-count">
                        {srcProg.studiedCount}/{totalDisplay}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </React.Fragment>
          ))
        )}

        {/* Local Storage Info Card */}
        <div className="storage-info-card">
          <div className="storage-info-title">
            <Lock size={14} />
            <span>Saved on this device</span>
          </div>
          <p className="storage-info-text">
            Your progress is stored privately in this browser. No account or sign-in needed.
          </p>
          <p className="storage-info-text">
            It won&apos;t sync to your other devices, and clearing your browser data will reset it. Export a backup file to keep it safe.
          </p>
          <div style={{ marginTop: '4px' }}>
            <BackupControls progress={progress} favourites={favourites} />
          </div>
        </div>
        </aside>
      </div>

      {/* Mobile Drawer Dimmed Backdrop */}
      <div
        className={`drawer-backdrop ${isDrawerOpen ? 'open' : ''}`}
        onClick={onCloseDrawer}
        aria-hidden="true"
      />

      {/* Active Source Section */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
        {/* Source Header & Progress Card */}
        <div style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <h2
                className={isBanglaSource(activeTab) ? 'bangla-text' : undefined}
                style={{
                  fontSize: isBanglaSource(activeTab) ? '1.52rem' : '1.25rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  lineHeight: isBanglaSource(activeTab) ? 1.3 : undefined
                }}
              >
                {info.title}
              </h2>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                {info.description}
              </p>
            </div>

            <button
              onClick={() => handleReset(activeTab, info.shortTitle)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                padding: '4px 8px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                cursor: 'pointer'
              }}
              title="Reset study progress for this source"
            >
              <RotateCcw size={12} />
              <span>Reset progress</span>
            </button>
          </div>

          {/* Progress Summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.85rem',
              fontWeight: 500
            }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Study Progress: <strong>{sourceProg.studiedCount}</strong> / {sourceProg.totalCount}{' '}
                {activeTab === 'idioms'
                  ? 'phrases'
                  : activeTab === 'biporit' || activeTab === 'somoccharito'
                  ? 'pairs'
                  : activeTab === 'prepositions' || activeTab === 'groupverbs' || activeTab === 'oneword' || activeTab === 'ekkothay'
                  ? 'entries'
                  : 'words'}
              </span>
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                {sourceProg.percentage}%
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${sourceProg.percentage}%` }}
              />
            </div>
          </div>
        </div>

        {activeTab === 'idioms' ? (
          <>
            {/* Section 1: Idioms & Phrases (A-Z) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '0 2px'
              }}>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    English Idioms &amp; Phrases (A–Z)
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {IDIOMS_TOTAL_CATALOG_WORDS} total phrases organized by importance tiers
                  </p>
                </div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {idiomsOnlyProg.studiedCount} / {idiomsOnlyProg.totalCount} studied
                </span>
              </div>

              <div className="home-set-grid">
                {IDIOMS_LETTERS_META.map(letterMeta => {
                  const letterWordIds = getIdiomLetterWordIds(letterMeta.letter);
                  const letterProg = progress.getIdsProgress(letterWordIds);

                  if (!letterMeta.ready) {
                    return (
                      <div
                        key={letterMeta.letter}
                        style={{
                          backgroundColor: '#f8fafc',
                          border: '1px solid var(--border-color)',
                          borderRadius: 'var(--radius-md)',
                          padding: '14px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          opacity: 0.72,
                          cursor: 'default'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                            Letter {letterMeta.letter}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {letterMeta.totalWords} phrase{letterMeta.totalWords === 1 ? '' : 's'}
                        </div>
                        <div>
                          <span className="status-badge not-started">
                            Coming in next batch
                          </span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={letterMeta.letter}
                      onClick={() => onSelectLetter('idioms', letterMeta.letter)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: letterProg.status === 'completed'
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
                        e.currentTarget.style.borderColor = letterProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                          Letter {letterMeta.letter}
                        </span>
                        {letterProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {letterMeta.totalWords} phrase{letterMeta.totalWords === 1 ? '' : 's'}
                      </div>

                      <div>
                        {letterProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({letterProg.studiedCount}/{letterProg.totalCount})
                          </span>
                        )}
                        {letterProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({letterProg.studiedCount}/{letterProg.totalCount})
                          </span>
                        )}
                        {letterProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({letterMeta.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {(() => {
                  const favCount = favourites.getFavouriteCount('idioms');
                  const favSets = getFavouriteSetCount(favCount);
                  return (
                    <div
                      onClick={() => onOpenFavourites('idioms')}
                      style={{
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fcd34d',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)'
                      }}
                      onMouseEnter={(e) => {
                        warmSource();
                        e.currentTarget.style.borderColor = '#f59e0b';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onTouchStart={warmSource}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = '#fcd34d';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Star size={16} fill="#f59e0b" color="#f59e0b" />
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                          Favourite Idioms
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#92400e' }}>
                        {favCount > 0
                          ? `${favCount} phrase${favCount === 1 ? '' : 's'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                          : 'No phrases yet · Tap ☆ on a card'}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Section 2: Foreign Phrases */}
            <div style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '0 2px'
              }}>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Foreign Phrases
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Essential Latin, French, Greek etc. expressions
                  </p>
                </div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {foreignOnlyProg.studiedCount} / {foreignOnlyProg.totalCount} studied
                </span>
              </div>

              <div className="home-set-grid">
                {FOREIGN_SETS_META.map(s => {
                  const setProg = progress.getSetProgress('foreign', s.setNumber);
                  return (
                    <div
                      key={s.setNumber}
                      onClick={() => onSelectSet('foreign', s.setNumber)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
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
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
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
                          Set {s.setNumber}
                        </span>
                        {setProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {s.wordCount} phrase{s.wordCount === 1 ? '' : 's'}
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

                {(() => {
                  const favCount = favourites.getFavouriteCount('foreign');
                  const favSets = getFavouriteSetCount(favCount);
                  return (
                    <div
                      onClick={() => onOpenFavourites('foreign')}
                      style={{
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fcd34d',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)'
                      }}
                      onMouseEnter={(e) => {
                        warmSource();
                        e.currentTarget.style.borderColor = '#f59e0b';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onTouchStart={warmSource}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = '#fcd34d';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Star size={16} fill="#f59e0b" color="#f59e0b" />
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                          Favourite Foreign
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#92400e' }}>
                        {favCount > 0
                          ? `${favCount} phrase${favCount === 1 ? '' : 's'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                          : 'No phrases yet · Tap ☆ on a card'}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </>
        ) : activeTab === 'prepositions' || activeTab === 'groupverbs' ? (
          (() => {
            const letterSourceId = activeTab;
            const lettersMeta = letterSourceId === 'prepositions'
              ? PREPOSITIONS_LETTERS_META
              : GROUPVERBS_LETTERS_META;
            const getLetterIds = letterSourceId === 'prepositions'
              ? getPrepositionLetterWordIds
              : getGroupVerbLetterWordIds;
            const favTitle = letterSourceId === 'prepositions'
              ? 'Favourite Prepositions'
              : 'Favourite Phrasal Verbs';
            const favCount = favourites.getFavouriteCount(letterSourceId);
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-set-grid">
                {lettersMeta.map(letterMeta => {
                  const letterWordIds = getLetterIds(letterMeta.letter);
                  const letterProg = progress.getIdsProgress(letterWordIds);

                  return (
                    <div
                      key={letterMeta.letter}
                      onClick={() => onSelectLetter(letterSourceId, letterMeta.letter)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: letterProg.status === 'completed'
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
                        e.currentTarget.style.borderColor = letterProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                          {letterMeta.displayLabel}
                        </span>
                        {letterProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {letterMeta.totalWords} {letterMeta.totalWords === 1 ? 'entry' : 'entries'}
                      </div>

                      <div>
                        {letterProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({letterProg.studiedCount}/{letterProg.totalCount})
                          </span>
                        )}
                        {letterProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({letterProg.studiedCount}/{letterProg.totalCount})
                          </span>
                        )}
                        {letterProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({letterMeta.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites(letterSourceId)}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)'
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      {favTitle}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'entry' : 'entries'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No entries yet · Tap ☆ on a card'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'oneword' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('oneword');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {ONEWORD_GENRES_META.map(g => {
                  const genreWordIds = getOneWordGenreWordIds(g.genreId);
                  const genreProg = progress.getIdsProgress(genreWordIds);

                  return (
                    <div
                      key={g.genreId}
                      onClick={() => onSelectLetter('oneword', g.genreId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: genreProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = genreProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Genre {g.order}
                        </span>
                        {genreProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
                        {g.shortTitle}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {g.totalWords} entries · {g.totalSets} set{g.totalSets === 1 ? '' : 's'}
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {genreProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({genreProg.studiedCount}/{genreProg.totalCount})
                          </span>
                        )}
                        {genreProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({genreProg.studiedCount}/{genreProg.totalCount})
                          </span>
                        )}
                        {genreProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({g.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('oneword')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Substitutions
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'entry' : 'entries'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No entries yet · Tap ☆ on a row'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'ekkothay' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('ekkothay');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {EKKOTHAY_BUCKETS_META.map(b => {
                  const bucketWordIds = getEkkothayBucketWordIds(b.bucketId);
                  const bucketProg = progress.getIdsProgress(bucketWordIds);

                  return (
                    <div
                      key={b.bucketId}
                      onClick={() => onSelectLetter('ekkothay', b.bucketId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: bucketProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = bucketProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Group {b.order}
                        </span>
                        {bucketProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div
                        className="bangla-text"
                        style={{ fontWeight: 700, fontSize: '1.16rem', color: 'var(--text-primary)', lineHeight: 1.35 }}
                      >
                        {b.displayLabel}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {b.totalWords} entries · {b.totalSets} sets
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {bucketProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({b.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('ekkothay')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Entries
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'entry' : 'entries'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No entries yet · Tap ☆ on a row'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'biporit' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('biporit');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {BIPORIT_BUCKETS_META.map(b => {
                  const bucketWordIds = getBiporitBucketWordIds(b.bucketId);
                  const bucketProg = progress.getIdsProgress(bucketWordIds);

                  return (
                    <div
                      key={b.bucketId}
                      onClick={() => onSelectLetter('biporit', b.bucketId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: bucketProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = bucketProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Group {b.order}
                        </span>
                        {bucketProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div
                        className="bangla-text"
                        style={{ fontWeight: 700, fontSize: '1.16rem', color: 'var(--text-primary)', lineHeight: 1.35 }}
                      >
                        {b.displayLabel}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {b.totalWords} pairs · {b.totalSets} sets
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {bucketProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({b.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('biporit')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Pairs
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'pair' : 'pairs'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No pairs yet · Tap ☆ on a row'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'shobdartho' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('shobdartho');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {SHOBDARTHO_BUCKETS_META.map(b => {
                  const bucketWordIds = getShobdarthoBucketWordIds(b.bucketId);
                  const bucketProg = progress.getIdsProgress(bucketWordIds);

                  return (
                    <div
                      key={b.bucketId}
                      onClick={() => onSelectLetter('shobdartho', b.bucketId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: bucketProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = bucketProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Group {b.order}
                        </span>
                        {bucketProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div
                        className="bangla-text"
                        style={{ fontWeight: 700, fontSize: '1.16rem', color: 'var(--text-primary)', lineHeight: 1.35 }}
                      >
                        {b.displayLabel}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {b.totalWords} words · {b.totalSets} sets
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {bucketProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({b.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('shobdartho')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Words
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'word' : 'words'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No words yet · Tap ☆ on a row'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'somarthok' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('somarthok');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {SOMARTHOK_BUCKETS_META.map(b => {
                  const bucketWordIds = getSomarthokBucketWordIds(b.bucketId);
                  const bucketProg = progress.getIdsProgress(bucketWordIds);

                  return (
                    <div
                      key={b.bucketId}
                      onClick={() => onSelectLetter('somarthok', b.bucketId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: bucketProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = bucketProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Group {b.order}
                        </span>
                        {bucketProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div
                        className="bangla-text"
                        style={{ fontWeight: 700, fontSize: '1.16rem', color: 'var(--text-primary)', lineHeight: 1.35 }}
                      >
                        {b.displayLabel}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {b.totalWords} words · {b.totalSets} sets
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {bucketProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({b.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('somarthok')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Words
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'word' : 'words'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No words yet · Tap ☆ on a card'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'somoccharito' ? (
          (() => {
            const favCount = favourites.getFavouriteCount('somoccharito');
            const favSets = getFavouriteSetCount(favCount);

            return (
              <div className="home-genre-grid">
                {SOMOCCHARITO_BUCKETS_META.map(b => {
                  const bucketWordIds = getSomoccharitoBucketWordIds(b.bucketId);
                  const bucketProg = progress.getIdsProgress(bucketWordIds);

                  return (
                    <div
                      key={b.bucketId}
                      onClick={() => onSelectLetter('somoccharito', b.bucketId)}
                      onMouseEnter={warmSource}
                      onTouchStart={warmSource}
                      style={{
                        backgroundColor: '#ffffff',
                        border: bucketProg.status === 'completed'
                          ? '1px solid #86efac'
                          : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease',
                        boxShadow: 'var(--shadow-sm)',
                        minWidth: 0
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-primary)';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = bucketProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                        e.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)'
                        }}>
                          Group {b.order}
                        </span>
                        {bucketProg.status === 'completed' && (
                          <CheckCircle2 size={16} color="var(--success)" />
                        )}
                      </div>

                      <div
                        className="bangla-text"
                        style={{ fontWeight: 700, fontSize: '1.16rem', color: 'var(--text-primary)', lineHeight: 1.35 }}
                      >
                        {b.displayLabel}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {b.totalWords} pairs · {b.totalSets} sets
                      </div>

                      <div style={{ marginTop: 'auto' }}>
                        {bucketProg.status === 'completed' && (
                          <span className="status-badge completed">
                            Completed ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'in_progress' && (
                          <span className="status-badge in-progress">
                            In progress ({bucketProg.studiedCount}/{bucketProg.totalCount})
                          </span>
                        )}
                        {bucketProg.status === 'not_started' && (
                          <span className="status-badge not-started">
                            Not started ({b.totalWords})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div
                  onClick={() => onOpenFavourites('somoccharito')}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)',
                    minWidth: 0
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Pairs
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e', marginTop: 'auto' }}>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'pair' : 'pairs'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No pairs yet · Tap ☆ on a row'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          /* Standard Book Set Grid */
          <div className="home-set-grid">
            {sets.map(s => {
              const setProg = progress.getSetProgress(activeTab, s.setNumber);

              return (
                <div
                  key={s.setNumber}
                  onClick={() => onSelectSet(activeTab, s.setNumber)}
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
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = 'var(--accent-primary)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = setProg.status === 'completed' ? '#86efac' : 'var(--border-color)';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                      Set {s.setNumber}
                    </span>
                    {setProg.status === 'completed' && (
                      <CheckCircle2 size={16} color="var(--success)" />
                    )}
                  </div>

                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Words {s.startWordIndex}–{s.endWordIndex}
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

            {(() => {
              const favCount = favourites.getFavouriteCount(activeTab);
              const favSets = getFavouriteSetCount(favCount);
              return (
                <div
                  onClick={() => onOpenFavourites(activeTab)}
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-sm)'
                  }}
                  onMouseEnter={(e) => {
                    warmSource();
                    e.currentTarget.style.borderColor = '#f59e0b';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onTouchStart={warmSource}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#fcd34d';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={16} fill="#f59e0b" color="#f59e0b" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Favourite Words
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#92400e' }}>
                    {favCount > 0
                      ? `${favCount} word${favCount === 1 ? '' : 's'} · ${favSets} set${favSets === 1 ? '' : 's'}`
                      : 'No words yet · Tap ☆ on a card'}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </section>
    </div>
  );
};
