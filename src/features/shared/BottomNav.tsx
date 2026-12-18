import { Icon, type IconName } from '../../components/Icon.tsx';
import { guardLink } from '../../navigation/leaveGuard.ts';
import { routeHref, type Route } from '../../navigation/router.ts';
import { formatProgress } from './format.ts';
import { useObservable, useServices } from './services.ts';

type Tab = 'home' | 'programs' | 'history' | 'progress' | 'settings';

const TABS: { tab: Tab; label: string; icon: IconName; route: Route }[] = [
  { tab: 'home', label: 'אימונים', icon: 'dumbbell', route: { screen: 'home' } },
  { tab: 'programs', label: 'תוכניות', icon: 'list', route: { screen: 'programs' } },
  { tab: 'history', label: 'היסטוריה', icon: 'history', route: { screen: 'history' } },
  { tab: 'progress', label: 'התקדמות', icon: 'trend', route: { screen: 'progress' } },
  { tab: 'settings', label: 'הגדרות', icon: 'settings', route: { screen: 'settings' } },
];

/** Main navigation, with a shortcut back to the workout in progress on every screen. */
export function BottomNav({ current }: { current: Tab }) {
  const { workout } = useServices();
  const state = useObservable(workout.state);
  return (
    <>
      {state.status === 'active' && (
        <a
          className="resume-bar"
          href={routeHref({ screen: 'workout' })}
          onClick={(event) => guardLink(event, routeHref({ screen: 'workout' }))}
        >
          <span className="resume-bar__pulse" aria-hidden="true" />
          <span className="resume-bar__text">
            <strong>המשך אימון {state.workout.day.label}</strong>
            <span>{formatProgress(state.workout)}</span>
          </span>
          <Icon name="forward" />
        </a>
      )}
      <nav className="bottom-nav" aria-label="ניווט ראשי">
        {TABS.map(({ tab, label, icon, route }) => (
          <a
            key={tab}
            href={routeHref(route)}
            aria-current={tab === current ? 'page' : undefined}
            onClick={(event) => guardLink(event, routeHref(route))}
          >
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
