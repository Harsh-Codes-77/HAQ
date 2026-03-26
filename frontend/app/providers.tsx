'use client';

import { useEffect } from 'react';
import { AppProgressBar as ProgressBar } from 'next-nprogress-bar';

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    const storedTheme = localStorage.getItem('haq-theme');
    const theme = storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : 'dark';

    root.classList.toggle('light', theme === 'light');
    root.style.colorScheme = theme;
  }, []);

  return (
    <>
      {children}
      <ProgressBar
        height="3px"
        color="#30363D"
        options={{ showSpinner: false }}
        shallowRouting
      />
    </>
  );
}
