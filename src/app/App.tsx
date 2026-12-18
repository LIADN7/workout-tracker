import { useEffect, useRef } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { ExerciseDetailScreen } from '../features/exercises/ExerciseDetailScreen.tsx';
import { ExerciseLibraryScreen } from '../features/exercises/ExerciseLibraryScreen.tsx';
import { DayScreen } from '../features/home/DayScreen.tsx';
import { HomeScreen } from '../features/home/HomeScreen.tsx';
import { ProgramEditorScreen } from '../features/programs/ProgramEditorScreen.tsx';
import { ProgramScreen } from '../features/programs/ProgramScreen.tsx';
import { ProgramsScreen } from '../features/programs/ProgramsScreen.tsx';
import { HistoryScreen } from '../features/history/HistoryScreen.tsx';
import { ProgressScreen } from '../features/history/ProgressScreen.tsx';
import { SessionScreen } from '../features/history/SessionScreen.tsx';
import { SettingsScreen } from '../features/settings/SettingsScreen.tsx';
import { BottomNav } from '../features/shared/BottomNav.tsx';
import { ServicesContext, useActiveProgram, type Services } from '../features/shared/services.ts';
import { WorkoutScreen } from '../features/workout/WorkoutScreen.tsx';
import { findDay } from '../domain/program.ts';
import { parseRoute, routeHref, useHash, type Route } from '../navigation/router.ts';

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
      <ErrorBoundary key={hash} fallback={<BrokenScreen />}>
        <Screen route={parseRoute(hash)} catalog={services.catalog} />
      </ErrorBoundary>
    </ServicesContext>
  );
}

function BrokenScreen() {
  return (
    <AppShell title="משהו השתבש" bottom={<BottomNav current="home" />}>
      <div className="empty">
        <h2>אי אפשר להציג את המסך הזה</h2>
        <p>האימונים שלך שמורים במכשיר ולא נמחקו. חזור למסך הראשי, ואם זה חוזר רענן את הדף.</p>
        <a className="button button--primary" href={routeHref({ screen: 'home' })}>
          למסך הראשי
        </a>
      </div>
    </AppShell>
  );
}

type ScreenProps = { route: Route; catalog: Services['catalog'] };

function Screen({ route, catalog }: ScreenProps) {
  const { program } = useActiveProgram();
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
    case 'exercises':
      return <ExerciseLibraryScreen />;
    case 'exercise': {
      const exercise = catalog.get(route.exerciseId);
      return exercise ? <ExerciseDetailScreen exercise={exercise} /> : <ExerciseLibraryScreen />;
    }
    case 'programs':
      return <ProgramsScreen />;
    case 'program':
      return <ProgramScreen programId={route.programId} />;
    case 'program-edit':
      return <ProgramEditorScreen programId={route.programId} />;
    case 'home':
      return <HomeScreen />;
  }
}
