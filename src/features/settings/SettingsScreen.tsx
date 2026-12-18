import { AppShell } from '../../components/AppShell.tsx';
import { Icon } from '../../components/Icon.tsx';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { BackupSettings } from './BackupSettings.tsx';
import { ImageCredits } from './ImageCredits.tsx';
import { SyncSettings } from './SyncSettings.tsx';

export function SettingsScreen() {
  return (
    <AppShell title="הגדרות" bottom={<BottomNav current="settings" />}>
      <SyncSettings />
      <BackupSettings />
      <a className="card library-link" href={routeHref({ screen: 'exercises' })}>
        <span>
          <strong>ספריית תרגילים</strong>
          <small>חיפוש, סינון, איורים ומפת שרירים לכל תרגיל</small>
        </span>
        <Icon name="forward" />
      </a>
      <ImageCredits />
    </AppShell>
  );
}
