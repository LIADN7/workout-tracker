import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { TIMER_PRESETS_SECONDS } from '../../domain/restTimer.ts';
import { formatClock } from '../shared/format.ts';
import { useObservable, useServices } from '../shared/services.ts';

const TITLE = {
  rest: { idle: 'מנוחה', running: 'מנוחה', paused: 'מנוחה בהשהיה', finished: 'המנוחה הסתיימה' },
  hold: { idle: 'מנוחה', running: 'החזק', paused: 'בהשהיה', finished: 'הזמן הסתיים' },
} as const;

/** Rest timer, always within thumb reach while working out. */
export function TimerDock() {
  const { timer: service } = useServices();
  const view = useObservable(service.state);
  const [expanded, setExpanded] = useState(false);
  const { timer, muted, remainingSeconds } = view;
  const running = timer.status === 'running';
  const title = TITLE[timer.purpose][timer.status];

  return (
    <section className="timer" data-status={timer.status} aria-label="טיימר מנוחה">
      {expanded && (
        <div className="timer__options">
          {TIMER_PRESETS_SECONDS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              className="chip"
              aria-label={`התחל מנוחה של ${formatClock(seconds)}`}
              aria-pressed={timer.restSeconds === seconds}
              onClick={() => service.startPreset(seconds)}
            >
              {formatClock(seconds)}
            </button>
          ))}
          <button type="button" className="chip" onClick={() => service.reset()}>
            <Icon name="reset" />
            איפוס
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={muted}
            onClick={() => service.toggleMuted()}
          >
            <Icon name={muted ? 'bellOff' : 'bell'} />
            {muted ? 'מושתק' : 'השתק'}
          </button>
        </div>
      )}
      <div className="timer__main">
        <div className="timer__display">
          <span className="timer__title">{title}</span>
          <span className="timer__clock" role="timer" dir="ltr">
            {formatClock(remainingSeconds)}
          </span>
        </div>
        <div className="timer__steps">
          <button
            type="button"
            className="timer__step"
            aria-label="הפחת 15 שניות"
            disabled={!view.canDecrease}
            onClick={() => service.adjust(-1)}
          >
            <span dir="ltr">−15</span>
          </button>
          <button
            type="button"
            className="timer__step"
            aria-label="הוסף 15 שניות"
            disabled={!view.canIncrease}
            onClick={() => service.adjust(1)}
          >
            <span dir="ltr">+15</span>
          </button>
        </div>
        <button
          type="button"
          className="timer__reset"
          aria-label="אפס טיימר"
          onClick={() => service.reset()}
        >
          <Icon name="reset" />
        </button>
        <button
          type="button"
          className="timer__start"
          aria-label={running ? 'השהה טיימר' : 'התחל טיימר'}
          onClick={() => (running ? service.pause() : service.start())}
        >
          <Icon name={running ? 'pause' : 'play'} />
        </button>
        <button
          type="button"
          className="timer__more"
          aria-label="אפשרויות טיימר"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <Icon name="chevron" />
        </button>
      </div>
      <p className="visually-hidden" role="status">
        {timer.status === 'finished' ? title : ''}
      </p>
    </section>
  );
}
