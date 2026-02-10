import { useEffect, useCallback } from 'react';

export interface KeyBindings {
  onNextArticle?: () => void;
  onPrevArticle?: () => void;
  onNextFeed?: () => void;
  onPrevFeed?: () => void;
  onOpenArticle?: () => void;
  onGoBack?: () => void;
  onRefresh?: () => void;
  onMarkRead?: () => void;
  onMarkAllRead?: () => void;
  onOpenExternal?: () => void;
  onToggleHelp?: () => void;
  onAddFeed?: () => void;
  onFirstArticle?: () => void;
  onLastArticle?: () => void;
  onEscape?: () => void;
}

export function useVimKeys(bindings: KeyBindings, enabled = true) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Ignore if typing in input/textarea
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        // Only handle Escape in inputs
        if (e.key === 'Escape' && bindings.onEscape) {
          bindings.onEscape();
          e.preventDefault();
        }
        return;
      }

      const key = e.key;
      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;

      // Navigation - j/k for up/down
      if (key === 'j' && !ctrl && !shift) {
        bindings.onNextArticle?.();
        e.preventDefault();
        return;
      }

      if (key === 'k' && !ctrl && !shift) {
        bindings.onPrevArticle?.();
        e.preventDefault();
        return;
      }

      // Navigation - h/l for feed switching
      if (key === 'h' && !ctrl && !shift) {
        bindings.onPrevFeed?.();
        e.preventDefault();
        return;
      }

      if (key === 'l' && !ctrl && !shift) {
        bindings.onNextFeed?.();
        e.preventDefault();
        return;
      }

      // Open article - o or Enter
      if (key === 'o' && !ctrl && !shift) {
        bindings.onOpenArticle?.();
        e.preventDefault();
        return;
      }

      if (key === 'Enter' && !ctrl && !shift) {
        bindings.onOpenArticle?.();
        e.preventDefault();
        return;
      }

      // Open in external browser - Shift+O
      if (key === 'O' && shift) {
        bindings.onOpenExternal?.();
        e.preventDefault();
        return;
      }

      // Go back - u
      if (key === 'u' && !ctrl && !shift) {
        bindings.onGoBack?.();
        e.preventDefault();
        return;
      }

      // Refresh feed - r
      if (key === 'r' && !ctrl && !shift) {
        bindings.onRefresh?.();
        e.preventDefault();
        return;
      }

      // Mark as read - m
      if (key === 'm' && !ctrl && !shift) {
        bindings.onMarkRead?.();
        e.preventDefault();
        return;
      }

      // Mark all as read - Shift+M
      if (key === 'M' && shift) {
        bindings.onMarkAllRead?.();
        e.preventDefault();
        return;
      }

      // Add feed - a
      if (key === 'a' && !ctrl && !shift) {
        bindings.onAddFeed?.();
        e.preventDefault();
        return;
      }

      // Go to first article - g (single press)
      if (key === 'g' && !ctrl && !shift) {
        bindings.onFirstArticle?.();
        e.preventDefault();
        return;
      }

      // Go to last article - G (Shift+g)
      if (key === 'G' && shift) {
        bindings.onLastArticle?.();
        e.preventDefault();
        return;
      }

      // Toggle help - ?
      if (key === '?' || (key === '/' && shift)) {
        bindings.onToggleHelp?.();
        e.preventDefault();
        return;
      }

      // Escape
      if (key === 'Escape') {
        bindings.onEscape?.();
        e.preventDefault();
        return;
      }
    },
    [bindings]
  );

  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown, enabled]);
}

// Help modal content
export const vimKeyBindings = [
  { key: 'j / ↓', description: 'Next article' },
  { key: 'k / ↑', description: 'Previous article' },
  { key: 'h', description: 'Previous feed' },
  { key: 'l', description: 'Next feed' },
  { key: 'o / Enter', description: 'Open article' },
  { key: 'O (shift)', description: 'Open in browser' },
  { key: 'u', description: 'Go back / close' },
  { key: 'r', description: 'Refresh feed' },
  { key: 'm', description: 'Mark as read' },
  { key: 'M (shift)', description: 'Mark all as read' },
  { key: 'a', description: 'Add new feed' },
  { key: 'g', description: 'First article' },
  { key: 'G (shift)', description: 'Last article' },
  { key: '?', description: 'Toggle help' },
  { key: 'Esc', description: 'Close modal' },
];
