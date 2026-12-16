import type { ReactNode } from 'react';

type AppShellProps = {
  title: string;
  tagline: string;
  footer: string;
  skipLinkLabel: string;
  children: ReactNode;
};

/**
 * Presentational page frame: skip link, banner, main landmark and footer.
 * It knows nothing about workouts, data or application state.
 */
export function AppShell({ title, tagline, footer, skipLinkLabel, children }: AppShellProps) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        {skipLinkLabel}
      </a>
      <header className="app-header">
        <h1>{title}</h1>
        <p>{tagline}</p>
      </header>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="app-footer">{footer}</footer>
    </>
  );
}
