import { AppShell } from '../../components/AppShell.tsx';
import { BottomNav } from '../shared/BottomNav.tsx';
import { ImageCredits } from './ImageCredits.tsx';
import { SyncSettings } from './SyncSettings.tsx';

export function SettingsScreen() {
  return (
    <AppShell title="הגדרות" bottom={<BottomNav current="settings" />}>
      <SyncSettings />
      <ImageCredits />
    </AppShell>
  );
}
