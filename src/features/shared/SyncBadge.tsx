import { Icon } from '../../components/Icon.tsx';
import { useObservable, useServices } from './services.ts';
import { sessionSync } from './syncText.ts';

/** Storage state of one completed workout. */
export function SyncBadge({ sessionId }: { sessionId: string }) {
  const { sync } = useServices();
  const state = useObservable(sync.state);
  if (!state.loaded) return null;
  const { status, label, icon } = sessionSync(sessionId, state);
  return (
    <span className="sync-badge" data-status={status}>
      <Icon name={icon} />
      {label}
    </span>
  );
}
