import { useEffect, useRef } from 'react';

export interface UsePracticeKeyboardOptions {
  enabled: boolean;
  optionCount: number;
  onSelect: (index: number) => void;
  onSubmit?: () => void;
  canSubmit?: boolean;
  canAdvance: boolean;
  onNext: () => void;
  onPrev: () => void;
  extraKeyMap?: Record<string, number>;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('button, a, [role="button"], [role="checkbox"]'));
}

export function usePracticeKeyboard(options: UsePracticeKeyboardOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!options.enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const opts = optionsRef.current;
      if (!opts.enabled) return;
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (document.querySelector('[role="alertdialog"], [role="menu"]')) return;

      const key = e.key;

      if (key === 'Enter' || key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        if (key === 'Enter') {
          if (e.repeat) return;
          if (opts.onSubmit && opts.canSubmit) {
            e.preventDefault();
            opts.onSubmit();
          } else if (opts.canAdvance) {
            e.preventDefault();
            opts.onNext();
          }
        }
        return;
      }

      if (key === 'ArrowRight') {
        e.preventDefault();
        opts.onNext();
        return;
      }

      if (key === 'ArrowLeft') {
        e.preventDefault();
        opts.onPrev();
        return;
      }

      if (e.repeat || opts.optionCount <= 0 || key.length !== 1) return;

      if (key >= '1' && key <= '9') {
        const idx = Number(key) - 1;
        if (idx < opts.optionCount) {
          e.preventDefault();
          opts.onSelect(idx);
        }
        return;
      }

      const lower = key.toLowerCase();
      if (lower >= 'a' && lower <= 'z') {
        const idx = lower.charCodeAt(0) - 97;
        if (idx < opts.optionCount) {
          e.preventDefault();
          opts.onSelect(idx);
        }
        return;
      }

      const mappedIdx = opts.extraKeyMap?.[key];
      if (mappedIdx !== undefined && mappedIdx >= 0 && mappedIdx < opts.optionCount) {
        e.preventDefault();
        opts.onSelect(mappedIdx);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [options.enabled]);
}
