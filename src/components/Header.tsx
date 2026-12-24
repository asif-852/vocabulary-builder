import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Menu } from 'lucide-react';
import type { AppUniverse } from '../data/vocabSchema';
import { cardButtonProps } from '../utils/a11y';

interface HeaderProps {
  onGoHome?: () => void;
  showMenuButton?: boolean;
  showUniverseSwitcher?: boolean;
  isDrawerOpen?: boolean;
  onOpenDrawer?: () => void;
  universe: AppUniverse;
  onSelectUniverse: (universe: AppUniverse) => void;
}

const STUDY_BOOK_FAVICON =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%232563eb'/><g transform='translate(4 4)' fill='none' stroke='%23ffffff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M12 7v14'/><path d='M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'/></g></svg>";

export const Header: React.FC<HeaderProps> = ({
  onGoHome,
  showMenuButton = false,
  showUniverseSwitcher = false,
  isDrawerOpen = false,
  onOpenDrawer,
  universe,
  onSelectUniverse
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreWrapRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
    if (link && link.href !== STUDY_BOOK_FAVICON) {
      link.href = STUDY_BOOK_FAVICON;
    }
  }, []);

  useEffect(() => {
    if (!showUniverseSwitcher) {
      setMoreOpen(false);
    }
  }, [showUniverseSwitcher]);

  useEffect(() => {
    if (!moreOpen || !showUniverseSwitcher) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (moreWrapRef.current && !moreWrapRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreOpen(false);
        moreBtnRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen, showUniverseSwitcher]);

  const handleChooseUniverse = (nextUniverse: AppUniverse) => {
    setMoreOpen(false);
    onSelectUniverse(nextUniverse);
  };

  return (
    <>
      {/* Mobile Sticky App Bar (shown on <= 860px) */}
      <header className="mobile-appbar">
        {showMenuButton && onOpenDrawer && (
          <button
            type="button"
            className="mobile-icon-btn mobile-menu-trigger"
            onClick={onOpenDrawer}
            aria-label="Open word libraries menu"
            aria-controls="home-sidebar"
            aria-expanded={isDrawerOpen}
          >
            <Menu size={22} />
          </button>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            minWidth: 0,
            cursor: onGoHome ? 'pointer' : 'default',
            borderRadius: '8px'
          }}
          onClick={onGoHome}
          {...(onGoHome ? cardButtonProps(onGoHome, 'Vocabulary Pro, go to home') : {})}
        >
          <div style={{
            backgroundColor: '#2563eb',
            color: '#ffffff',
            borderRadius: '8px',
            padding: '7px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <BookOpen size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="mobile-appbar-title">
              Vocabulary <span className="brand-gradient-text">Pro</span>
            </div>
            <div className="mobile-appbar-subtitle">
              Master high-quality vocabulary
            </div>
          </div>
        </div>

        {/* Mobile Top-Right Triple-Square Universe Switcher */}
        {showUniverseSwitcher && (
          <div className="mobile-more-wrap" ref={moreWrapRef}>
            <button
              ref={moreBtnRef}
              type="button"
              className={`mobile-icon-btn mobile-universe-btn ${moreOpen ? 'open' : ''}`}
              onClick={() => setMoreOpen(prev => !prev)}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              aria-label="Switch language universe"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="9.75" y="2.25" width="4.5" height="4.5" rx="0.5" />
                <rect x="9.75" y="9.75" width="4.5" height="4.5" rx="0.5" />
                <rect x="9.75" y="17.25" width="4.5" height="4.5" rx="0.5" />
              </svg>
            </button>

            {moreOpen && (
              <div className="mobile-more-menu" role="menu" aria-label="Language universe">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={universe === 'english'}
                  className={`mobile-more-item ${universe === 'english' ? 'active' : ''}`}
                  onClick={() => handleChooseUniverse('english')}
                >
                  <div className="mobile-more-text">
                    <span className="mobile-more-label">English</span>
                    <span className="mobile-more-sub">Words &amp; Expressions</span>
                  </div>
                  {universe === 'english' && <Check size={15} className="mobile-more-check" />}
                </button>

                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={universe === 'bangla'}
                  className={`mobile-more-item ${universe === 'bangla' ? 'active' : ''}`}
                  onClick={() => handleChooseUniverse('bangla')}
                >
                  <div className="mobile-more-text">
                    <span className="mobile-more-label bangla-text">বাংলা</span>
                    <span className="mobile-more-sub bangla-text">বিরচন</span>
                  </div>
                  {universe === 'bangla' && <Check size={15} className="mobile-more-check" />}
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Desktop Fixed Header (shown on > 860px) */}
      <header className="site-header">
        <div className="site-header-inner">
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              cursor: onGoHome ? 'pointer' : 'default',
              borderRadius: '8px'
            }}
            onClick={onGoHome}
            {...(onGoHome ? cardButtonProps(onGoHome, 'Vocabulary Pro, go to home') : {})}
          >
            <div style={{
              backgroundColor: '#2563eb',
              color: '#ffffff',
              borderRadius: '8px',
              padding: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <BookOpen size={20} />
            </div>
            <div>
              <h1 className="site-title">
                Vocabulary <span className="brand-gradient-text">Pro</span>
              </h1>
              <p className="site-subtitle">
                Master high-quality vocabulary
              </p>
            </div>
          </div>

          {/* Desktop Top-Right Universe Switcher Cards */}
          {showUniverseSwitcher && (
            <div className="universe-cards" role="group" aria-label="Switch language universe">
              <button
                type="button"
                className={`universe-card-btn ${universe === 'english' ? 'active' : ''}`}
                aria-pressed={universe === 'english'}
                onClick={() => handleChooseUniverse('english')}
              >
                <span className="universe-card-tag">EN</span>
                <span className="universe-card-label">English</span>
              </button>

              <button
                type="button"
                className={`universe-card-btn ${universe === 'bangla' ? 'active' : ''}`}
                aria-pressed={universe === 'bangla'}
                onClick={() => handleChooseUniverse('bangla')}
              >
                <span className="universe-card-tag">BN</span>
                <span className="universe-card-label bangla-text">বাংলা</span>
              </button>
            </div>
          )}
        </div>
      </header>
    </>
  );
};
