import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';

interface ResetConfirmButtonProps {
  disabled?: boolean;
  triggerLabel?: string;
  confirmTitle: string;
  confirmActionLabel?: string;
  disabledTitle?: string;
  enabledTitle?: string;
  icon?: 'reset' | 'trash';
  resetKey?: string | number;
  onConfirm: () => void;
}

/**
 * Compact top-right trigger button paired with an anchored squarish confirmation popover.
 */
export const ResetConfirmButton: React.FC<ResetConfirmButtonProps> = ({
  disabled = false,
  triggerLabel = 'Reset',
  confirmTitle,
  confirmActionLabel = 'Reset',
  disabledTitle = 'No study progress to reset yet',
  enabledTitle = 'Reset progress',
  icon = 'reset',
  resetKey,
  onConfirm
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setConfirmOpen(false);
  }, [resetKey, disabled]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setConfirmOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmOpen]);

  const isOpen = confirmOpen && !disabled;

  return (
    <div className="reset-action-wrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setConfirmOpen(prev => !prev)}
        className={`reset-trigger-btn ${isOpen ? 'is-open' : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={disabled ? disabledTitle : enabledTitle}
      >
        {icon === 'trash' ? (
          <Trash2 size={13} className="reset-trigger-icon" />
        ) : (
          <RotateCcw size={13} className="reset-trigger-icon spin" />
        )}
        <span>{triggerLabel}</span>
      </button>

      {isOpen && (
        <div className="reset-confirm-popover" role="alertdialog" aria-label={confirmTitle}>
          <div className="reset-confirm-title">{confirmTitle}</div>
          <div className="reset-confirm-actions">
            <button
              type="button"
              className="reset-confirm-yes"
              onClick={() => {
                setConfirmOpen(false);
                onConfirm();
              }}
            >
              {confirmActionLabel}
            </button>
            <button
              type="button"
              className="reset-confirm-cancel"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
