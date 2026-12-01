'use client';

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import styles from '@/app/clear-theme.module.css';

type Mode = 'light' | 'dark';

const STORAGE_KEY = 'afx-clear-theme';

const ThemeContext = createContext<{ mode: Mode; toggle: () => void }>({
  mode: 'light',
  toggle: () => {},
});

let memoryMode: Mode | null = null;
const listeners = new Set<() => void>();

function readMode(): Mode {
  if (memoryMode) return memoryMode;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function writeMode(mode: Mode) {
  memoryMode = mode;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage unavailable (private mode); keep the in-memory choice.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Scope wrapper for the "Clear+" pages: applies the scoped tokens and a
 * per-viewer light/dark preference (remembered in localStorage when available).
 */
export function ClearTheme({ children, className }: { children: ReactNode; className?: string }) {
  const mode = useSyncExternalStore(subscribe, readMode, () => 'light' as Mode);
  const toggle = useCallback(() => writeMode(readMode() === 'dark' ? 'light' : 'dark'), []);

  useEffect(() => {
    const node = document.querySelector(`.${CSS.escape(styles.theme)}`);
    if (!(node instanceof HTMLElement)) return;
    const style = getComputedStyle(node);
    const root = document.documentElement;
    const menu = style.getPropertyValue('--p-acc').trim();
    const onMenu = style.getPropertyValue('--p-on-acc').trim();
    const soft = style.getPropertyValue('--p-soft').trim();
    if (menu) root.style.setProperty('--afx-menu', menu);
    if (onMenu) root.style.setProperty('--afx-menu-on', onMenu);
    if (soft) root.style.setProperty('--afx-menu-soft', soft);
  }, [mode]);

  return (
    <ThemeContext.Provider value={{ mode, toggle }}>
      <div className={className ? `${styles.theme} ${className}` : styles.theme} data-theme={mode}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function ClearThemeToggle({ className }: { className?: string }) {
  const { mode, toggle } = useContext(ThemeContext);
  const next = mode === 'dark' ? 'Light' : 'Dark';
  return (
    <button
      type="button"
      className={className ? `${styles.toggle} ${className}` : styles.toggle}
      onClick={toggle}
      aria-label={`Switch to ${next.toLowerCase()} theme`}
    >
      {next}
    </button>
  );
}
