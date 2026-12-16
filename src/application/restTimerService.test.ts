import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices } from '../test/services.ts';

// `setInterval` is faked; the clock the timer trusts is `clock.now`, exactly as in a browser
// where ticks may be late or missing but the system clock keeps running.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const advance = (clock: { now: number }, seconds: number) => {
  for (let step = 0; step < seconds * 4; step += 1) {
    clock.now += 250;
    vi.advanceTimersByTime(250);
  }
};

describe('RestTimerService', () => {
  it('counts down, rings exactly once and then stops ticking', () => {
    const { services, clock, chime } = createTestServices();
    services.timer.startPreset(60);
    advance(clock, 59);
    expect(services.timer.state.get().remainingSeconds).toBe(1);
    expect(chime.played).toBe(0);

    advance(clock, 5);
    expect(services.timer.state.get()).toMatchObject({
      timer: { status: 'finished' },
      remainingSeconds: 0,
    });
    expect(chime.played).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('unlocks audio inside the user gesture that starts it', () => {
    const { services, chime } = createTestServices();
    services.timer.start();
    expect(chime.unlocked).toBe(1);
  });

  it('stays silent when muted and remembers the choice', async () => {
    const { services, clock, chime, databaseName } = createTestServices();
    services.timer.toggleMuted();
    services.timer.startPreset(60);
    advance(clock, 61);
    expect(chime.played).toBe(0);

    await vi.waitFor(async () => {
      const reloaded = createTestServices({ databaseName }).services.timer;
      await reloaded.load();
      expect(reloaded.state.get().muted).toBe(true);
    });
  });

  it('is correct after the page was suspended, without a late sound', () => {
    const { services, clock, chime } = createTestServices();
    services.timer.startPreset(60);
    clock.now += 45_000;
    services.timer.tick();
    expect(services.timer.state.get().remainingSeconds).toBe(15);

    clock.now += 600_000;
    services.timer.tick();
    expect(services.timer.state.get().timer.status).toBe('finished');
    expect(chime.played).toBe(0);
  });

  it('continues from the right second after a reload', async () => {
    const { services, databaseName } = createTestServices();
    services.timer.startPreset(90);

    await vi.waitFor(async () => {
      const reloaded = createTestServices({ databaseName });
      reloaded.clock.now += 30_000;
      await reloaded.services.timer.load();
      expect(reloaded.services.timer.state.get()).toMatchObject({
        timer: { status: 'running' },
        remainingSeconds: 60,
      });
      reloaded.services.timer.reset();
    });
  });

  it('adjusts by 15 seconds, pauses and resumes', () => {
    const { services, clock } = createTestServices();
    const { timer } = services;
    const remaining = () => timer.state.get().remainingSeconds;
    timer.startPreset(60);
    timer.adjust(1);
    expect(remaining()).toBe(75);
    timer.adjust(-1);
    timer.adjust(-1);
    expect(remaining()).toBe(45);

    timer.pause();
    clock.now += 20_000;
    timer.tick();
    expect(remaining()).toBe(45);
    timer.start();
    advance(clock, 5);
    expect(remaining()).toBe(40);
  });
});
