import { useEffect, useRef } from 'react';
import { DayScreen } from '../features/home/DayScreen.tsx';
import { HomeScreen } from '../features/home/HomeScreen.tsx';
import { HistoryScreen } from '../features/history/HistoryScreen.tsx';
import { ProgressScreen } from '../features/history/ProgressScreen.tsx';
import { SessionScreen } from '../features/history/SessionScreen.tsx';
import { SettingsScreen } from '../features/settings/SettingsScreen.tsx';
import { ServicesContext, type Services } from '../features/shared/services.ts';
import { WorkoutScreen } from '../features/workout/WorkoutScreen.tsx';
import { findDay } from '../domain/program.ts';
import { parseRoute, useHash, type Route } from '../navigation/router.ts';

/** Root component: provides the services and shows the screen named by the URL fragment. */
export function App({ services }: { services: Services }) {
  const hash = useHash();
  const previousHash = useRef(hash);

  // A screen change starts at the top with focus on the content, like a page load would.
  useEffect(() => {
    if (previousHash.current === hash) return;
    previousHash.current = hash;
    window.scrollTo(0, 0);
    document.querySelector('main')?.focus({ preventScroll: true });
  }, [hash]);

  return (
    <ServicesContext value={services}>
      <Screen key={hash} route={parseRoute(hash)} program={services.program} />
    </ServicesContext>
  );
}

function Screen({ route, program }: { route: Route; program: Services['program'] }) {
  switch (route.screen) {
    case 'day': {
      const day = findDay(program, route.dayId);
      return day ? <DayScreen day={day} /> : <HomeScreen />;
    }
    case 'workout':
      return <WorkoutScreen />;
    case 'history':
      return <HistoryScreen />;
    case 'session':
      return <SessionScreen sessionId={route.sessionId} />;
    case 'progress':
      return <ProgressScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'home':
      return <HomeScreen />;
  }
}
