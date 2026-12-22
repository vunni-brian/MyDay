import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'myday-theme';
const CHANGE_EVENT = 'myday-theme-change';

/**
 * Light/dark theme held as a `.dark` class on <html> (Tailwind `dark:` +
 * CSS variables in styles/index.css). The initial class is set before
 * first paint by the inline script in index.html; this hook only tracks
 * toggles (and stays in sync across components via a window event).
 */
export function useTheme(): { dark: boolean; toggleTheme: () => void } {
  const [dark, setDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains('dark'));
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', next);
    document.documentElement.style.colorScheme = next ? 'dark' : 'light';
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // storage unavailable — theme still applies for this session
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { dark, toggleTheme };
}
