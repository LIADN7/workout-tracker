import { Icon } from '../../components/Icon.tsx';
import { routeHref } from '../../navigation/router.ts';
import { useObservable, useServices } from './services.ts';
import {
  formatIssues,
  formatLocalOnly,
  formatPending,
  issueCount,
  pendingCount,
} from './syncText.ts';

/** One line on the home screen, shown only while something is not safely in the repository. */
export function SyncNotice() {
  const { sync } = useServices();
  const state = useObservable(sync.state);
  const pending = pendingCount(state);
  const issues = issueCount(state);
  if (pending + issues === 0) return null;
  const connected = state.connection === 'connected';
  return (
    <a className="sync-notice" href={routeHref({ screen: 'settings' })}>
      <Icon name={issues > 0 ? 'alert' : connected ? 'cloudUp' : 'device'} />
      <span>
        {issues > 0
          ? formatIssues(issues)
          : connected
            ? formatPending(pending)
            : formatLocalOnly(pending)}
      </span>
      <Icon name="forward" />
    </a>
  );
}
