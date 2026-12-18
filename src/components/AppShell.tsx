import type { MouseEvent, ReactNode } from 'react';
import { Icon } from './Icon.tsx';

type AppShellProps = {
  title: string;
  subtitle?: string | undefined;
  /** Where the back link leads; omitted on top-level screens. */
  back?: { href: string; label: string; onClick?: (event: MouseEvent) => void };
  /** Extra content inside the header, such as a progress bar. */
  headerExtra?: ReactNode;
  /** Fixed area below the content: navigation or screen-specific controls. */
  bottom: ReactNode;
  children: ReactNode;
};

const MAIN_ID = 'main-content';

/** The URL fragment holds the current screen, so the skip link moves focus without changing it. */
function focusMain(event: MouseEvent) {
  event.preventDefault();
  document.getElementById(MAIN_ID)?.focus();
}

/**
 * Presentational page frame: skip link, banner, main landmark and bottom area.
 * It knows nothing about workouts, data or application state.
 */
export function AppShell(props: AppShellProps) {
  const { title, subtitle, back, headerExtra, bottom, children } = props;
  return (
    <>
      <a className="skip-link" href={`#${MAIN_ID}`} onClick={focusMain}>
        דלג לתוכן הראשי
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          {back && (
            <a
              className="app-header__back"
              href={back.href}
              aria-label={back.label}
              onClick={back.onClick}
            >
              <Icon name="back" />
            </a>
          )}
          <div className="app-header__titles">
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {headerExtra}
      </header>
      <main className="app-main" id={MAIN_ID} tabIndex={-1}>
        {children}
      </main>
      <footer className="app-bottom">{bottom}</footer>
    </>
  );
}
