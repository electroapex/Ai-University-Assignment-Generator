export function useThemeInit() {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('docgen-theme');
      if (stored === 'dark' || stored === 'light') {
        document.documentElement.setAttribute('data-theme', stored);
      }
    } catch {
      void 0;
    }
  }
}
