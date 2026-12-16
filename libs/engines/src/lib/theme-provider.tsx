import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSavedTheme(): ThemePreference {
  const savedTheme = window.localStorage.getItem('nstack-theme');
  return savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemePreference>(() =>
    typeof window === 'undefined' ? 'system' : getSavedTheme()
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const activeTheme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = activeTheme;
    };

    applyTheme();
    media.addEventListener('change', applyTheme);

    if (theme === 'system') {
      window.localStorage.removeItem('nstack-theme');
    } else {
      window.localStorage.setItem('nstack-theme', theme);
    }

    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
