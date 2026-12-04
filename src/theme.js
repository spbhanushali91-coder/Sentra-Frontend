import { useEffect, useState } from 'react';

const KEY = 'sentra:theme';
const initial = () => {
  try { const s = localStorage.getItem(KEY); if (s === 'light' || s === 'dark') return s; } catch { /* ignore */ }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

// Returns ['light' | 'dark', setter]. Saves the choice and sets data-theme on <html>.
export default function useTheme() {
  const [t, setT] = useState(initial);
  useEffect(() => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  }, [t]);
  return [t, setT];
}
