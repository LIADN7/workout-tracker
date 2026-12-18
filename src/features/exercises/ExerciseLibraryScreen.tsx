import { AppShell } from '../../components/AppShell.tsx';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useServices } from '../shared/services.ts';
import { ExerciseBrowser } from './ExerciseBrowser.tsx';

/** The whole exercise catalog: search, filters and a detail screen per exercise. */
export function ExerciseLibraryScreen() {
  const { catalog } = useServices();
  return (
    <AppShell
      title="ספריית תרגילים"
      subtitle={`${catalog.size} תרגילים`}
      back={{ href: routeHref({ screen: 'settings' }), label: 'חזרה להגדרות' }}
      bottom={<BottomNav current="settings" />}
    >
      <ExerciseBrowser catalog={catalog} action={{ kind: 'browse' }} />
    </AppShell>
  );
}
