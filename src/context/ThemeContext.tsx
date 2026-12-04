import React, { createContext, useContext, useEffect, useCallback } from 'react';

export type ThemeMode = 'liquid-glass';

interface ThemeContextValue {
  theme: ThemeMode;
  isGlass: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'liquid-glass',
  isGlass: true,
  setTheme: () => {},
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    root.classList.add('theme-liquid-glass', 'dark');
    root.setAttribute('data-theme', 'liquid-glass');
    body.classList.add('theme-liquid-glass');
    try {
      localStorage.setItem('sp_theme', 'liquid-glass');
    } catch {
      // ignore storage failures
    }
  }, []);

  const setTheme = useCallback((_mode: ThemeMode) => {}, []);
  const toggleTheme = useCallback(() => {}, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: 'liquid-glass',
        isGlass: true,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
