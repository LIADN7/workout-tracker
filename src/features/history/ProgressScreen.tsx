import { AppShell } from '../../components/AppShell.tsx';
import {
  exerciseProgress,
  type Comparison,
  type ExerciseProgress,
} from '../../domain/performance.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { formatDate, formatDelta, formatWeight, summarizePerformance } from '../shared/format.ts';
import { HistoryGate } from '../shared/HistoryGate.tsx';
import { useServices } from '../shared/services.ts';

/** Latest performance per exercise, compared with the one before it when that is meaningful. */
export function ProgressScreen() {
  const { catalog } = useServices();
  return (
    <AppShell title="התקדמות" bottom={<BottomNav current="progress" />}>
      <HistoryGate
        empty={
          <>
            <h2>עוד אין מה להשוות</h2>
            <p>אחרי האימון הראשון תראה כאן את הביצוע והמשקל האחרונים בכל תרגיל.</p>
          </>
        }
      >
        {(sessions) => {
          const items = exerciseProgress(sessions, catalog);
          return items.length > 0 ? (
            <ul className="progress-list">
              {items.map((item) => (
                <li key={item.exerciseId}>
                  <ProgressCard item={item} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <h2>עוד אין מה להשוות</h2>
              <p>באימונים השמורים לא סומנו סטים.</p>
            </div>
          );
        }}
      </HistoryGate>
    </AppShell>
  );
}

function ProgressCard({ item }: { item: ExerciseProgress }) {
  const { latest, lastWeight, comparison } = item;
  return (
    <article className="card progress-card">
      <div>
        <h2>{latest.exercise.name.he}</h2>
        <p>
          <a href={routeHref({ screen: 'session', sessionId: latest.session.id })}>
            {formatDate(latest.session.localDate, 'short')}
          </a>
          {' · '}
          {summarizePerformance(latest.exercise, null)}
        </p>
        {comparison && <ComparisonText comparison={comparison} />}
      </div>
      <p className="progress-card__weight">
        <small>משקל אחרון</small>
        <strong>{lastWeight ? formatWeight(lastWeight) : 'לא נרשם'}</strong>
      </p>
    </article>
  );
}

function ComparisonText({ comparison }: { comparison: Comparison }) {
  const since = `לעומת ${formatDate(comparison.previous.session.localDate, 'short')}`;
  const { text, trend } = describe(comparison);
  return (
    <p className="comparison" data-trend={trend}>
      {text} {since}
    </p>
  );
}

type Trend = 'up' | 'down' | 'same';
const trendOf = (delta: number): Trend => (delta > 0 ? 'up' : delta < 0 ? 'down' : 'same');

function describe(comparison: Comparison): { text: string; trend: Trend } {
  switch (comparison.kind) {
    case 'weight':
      return {
        text: `${formatDelta(comparison.deltaKg)} ק״ג`,
        trend: trendOf(comparison.deltaKg),
      };
    case 'same-weight':
      return { text: 'אותו משקל', trend: 'same' };
    case 'reps':
    case 'seconds': {
      const unit = comparison.kind === 'reps' ? 'חזרות' : 'שניות';
      return comparison.delta === 0
        ? { text: `אותו ביצוע ואותן ${unit}`, trend: 'same' }
        : {
            text: `${formatDelta(comparison.delta)} ${unit} באותו עומס`,
            trend: trendOf(comparison.delta),
          };
    }
  }
}
