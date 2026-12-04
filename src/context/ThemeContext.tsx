import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type ThemeMode = 'classic' | 'liquid-glass';

const THEME_STORAGE_KEY = 'sp_theme';

interface ThemeContextValue {
  theme: ThemeMode;
  isGlass: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'classic',
  isGlass: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'liquid-glass' || saved === 'classic') {
      return saved;
    }
  } catch {
    // ignore storage failures
  }
  return 'classic';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => readStoredTheme());

  const applyThemeToDom = useCallback((mode: ThemeMode) => {
    const root = document.documentElement;
    const body = document.body;

    if (mode === 'liquid-glass') {
      root.classList.add('theme-liquid-glass');
      root.setAttribute('data-theme', 'liquid-glass');
      body.classList.add('theme-liquid-glass');
    } else {
      root.classList.remove('theme-liquid-glass');
      root.setAttribute('data-theme', 'classic');
      body.classList.remove('theme-liquid-glass');
    }
  }, []);

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failures
    }
  }, [theme, applyThemeToDom]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'classic' ? 'liquid-glass' : 'classic'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isGlass: theme === 'liquid-glass',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
