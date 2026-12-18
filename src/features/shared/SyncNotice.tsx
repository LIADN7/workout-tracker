import { Icon } from '../../components/Icon.tsx';
import { routeHref } from '../../navigation/router.ts';
import { useObservable, useServices } from './services.ts';
import {
  formatIssues,
  formatLocalOnly,
  formatPending,
  formatProgramsAttention,
  formatProgramsLocalOnly,
  formatProgramsPending,
  issueCount,
  pendingCount,
} from './syncText.ts';

/** One line on the home screen, shown only while something is not safely in the repository. */
export function SyncNotice() {
  const { sync } = useServices();
  const state = useObservable(sync.state);
  const pending = pendingCount(state);
  const issues = issueCount(state);
  const programs = state.programsWaiting;
  const attention = state.programsNeedingAttention;
  if (pending + issues + programs + attention === 0) return null;
  const connected = state.connection === 'connected';
  // The most urgent thing first; settings and the program screens say the rest.
  const text =
    issues > 0
      ? formatIssues(issues)
      : attention > 0
        ? formatProgramsAttention(attention)
        : pending > 0
          ? connected
            ? formatPending(pending)
            : formatLocalOnly(pending)
          : connected
            ? formatProgramsPending(programs)
            : formatProgramsLocalOnly(programs);
  return (
    <a className="sync-notice" href={routeHref({ screen: 'settings' })}>
      <Icon name={issues + attention > 0 ? 'alert' : connected ? 'cloudUp' : 'device'} />
      <span>{text}</span>
      <Icon name="forward" />
    </a>
  );
}
