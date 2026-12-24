import type React from 'react';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
}

export function hasOpenOverlay(): boolean {
  return Boolean(document.querySelector('[role="alertdialog"], [role="menu"]'));
}

export function cardButtonProps(onActivate: () => void, ariaLabel?: string) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (
        e.target !== e.currentTarget &&
        e.target instanceof Element &&
        e.target.closest('button, a, input, textarea, select')
      ) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    }
  };
}
