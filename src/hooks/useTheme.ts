import {useCallback, useEffect, useState} from 'react';
import {STORAGE_KEYS, safeGetItem, safeSetItem} from '../lib/storage';

export type ThemeMode = 'light' | 'dark';

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>('light');

  useEffect(() => {
    const saved = safeGetItem(STORAGE_KEYS.theme);
    const initial: ThemeMode = saved === 'dark' ? 'dark' : 'light';
    setThemeState(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
      safeSetItem(STORAGE_KEYS.theme, next);
      return next;
    });
  }, []);

  return {theme, toggleTheme};
}
