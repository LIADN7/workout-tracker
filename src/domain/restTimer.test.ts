import { describe, expect, it } from 'vitest';
import {
  adjust,
  canAdjust,
  createTimer,
  pause,
  remainingSeconds,
  reset,
  restoreTimer,
  resume,
  selectRest,
  startHold,
  startRest,
  tick,
  TIMER_MAX_SECONDS,
} from './restTimer.ts';

const T0 = 1_000_000;
const at = (seconds: number) => T0 + seconds * 1000;

describe('rest timer', () => {
  it('counts down from timestamps, independent of how often it is observed', () => {
    const timer = startRest(createTimer(90), T0);
    expect(remainingSeconds(timer, T0)).toBe(90);
    expect(remainingSeconds(timer, at(89.2))).toBe(1);
    expect(tick(timer, at(89.9)).status).toBe('running');
    expect(tick(timer, at(90))).toMatchObject({ status: 'finished', endedAt: at(90) });
    expect(tick(timer, at(5000))).toMatchObject({ status: 'finished', endedAt: at(90) });
  });

  it('adjusts the chosen duration in 15-second steps while idle', () => {
    let timer = adjust(createTimer(60), 1, T0);
    expect(timer.restSeconds).toBe(75);
    timer = adjust(adjust(timer, -1, T0), -1, T0);
    expect(timer.restSeconds).toBe(45);
    expect(canAdjust(createTimer(15), -1, T0)).toBe(false);
    expect(canAdjust(createTimer(TIMER_MAX_SECONDS), 1, T0)).toBe(false);
  });

  it('adjusts only the current countdown while running or paused', () => {
    const running = adjust(startRest(createTimer(60), T0), 1, at(10));
    expect(remainingSeconds(running, at(10))).toBe(65);
    expect(running.restSeconds).toBe(60);
    const paused = adjust(pause(running, at(20)), -1, at(500));
    expect(remainingSeconds(paused, at(900))).toBe(40);
  });

  it('never ends the countdown by subtracting time', () => {
    const timer = startRest(createTimer(60), T0);
    expect(canAdjust(timer, -1, at(44))).toBe(true);
    expect(canAdjust(timer, -1, at(45))).toBe(false);
    expect(adjust(timer, -1, at(50))).toBe(timer);
  });

  it('keeps the remaining time while paused and resumes from it', () => {
    const paused = pause(startRest(createTimer(60), T0), at(20));
    expect(remainingSeconds(paused, at(1000))).toBe(40);
    expect(remainingSeconds(resume(paused, at(1000)), at(1010))).toBe(30);
  });

  it('resets to the chosen duration and can restart after finishing', () => {
    const finished = tick(startRest(selectRest(120), T0), at(121));
    expect(remainingSeconds(reset(finished), at(121))).toBe(120);
    expect(remainingSeconds(startRest(finished, at(200)), at(200))).toBe(120);
  });

  it('keeps the rest duration when timing an exercise', () => {
    const hold = startHold(createTimer(90), 45, T0);
    expect(hold).toMatchObject({ purpose: 'hold', restSeconds: 90 });
    expect(remainingSeconds(hold, T0)).toBe(45);
    expect(reset(hold)).toMatchObject({ purpose: 'rest', status: 'idle', restSeconds: 90 });
  });
});

describe('restoring after a reload', () => {
  it('continues a running timer and finishes one that ended meanwhile', () => {
    const stored: unknown = JSON.parse(JSON.stringify(startRest(createTimer(60), T0)));
    expect(remainingSeconds(restoreTimer(stored, at(25)), at(25))).toBe(35);
    expect(restoreTimer(stored, at(70))).toMatchObject({ status: 'finished', endedAt: at(60) });
  });

  it('restores a paused timer', () => {
    const stored = pause(startRest(createTimer(60), T0), at(10));
    expect(restoreTimer(stored, at(99))).toEqual(stored);
  });

  it.each([
    null,
    'x',
    {},
    { restSeconds: 'x' },
    { restSeconds: 60, status: 'running', endsAt: T0 + 1e12 },
    { restSeconds: 60, status: 'running', endsAt: T0 - 86_400_000 },
    { restSeconds: 60, status: 'paused', remainingMs: -5 },
  ])('falls back to an idle timer for %j', (value) => {
    expect(restoreTimer(value, T0)).toMatchObject({ status: 'idle', restSeconds: 60 });
  });
});
