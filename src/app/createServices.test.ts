import { describe, expect, it, vi } from 'vitest';
import { toggleSet } from '../domain/activeWorkout.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { holdWrites } from '../test/heldWrites.ts';
import { ABC_ACTIVE } from '../test/workouts.ts';
import { createTestServices, uniqueDatabaseName } from '../test/services.ts';
import { startServices } from './createServices.ts';

const leavingNeedsConfirmation = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('startServices', () => {
  it('asks before the page is closed only while a workout or timer change is being written', async () => {
    const database = new LocalDatabase(uniqueDatabaseName());
    const { services } = createTestServices({ database });
    startServices(services);
    await services.workout.load();
    await services.workout.start(ABC_ACTIVE, 'a');
    expect(leavingNeedsConfirmation()).toBe(false);

    const held = holdWrites(database);
    services.workout.update((current) => toggleSet(current, 'machine-chest-press', 'set-1'));
    expect(leavingNeedsConfirmation()).toBe(true);
    held.release();
    await vi.waitFor(() => expect(leavingNeedsConfirmation()).toBe(false));
    held.restore();

    const timerHeld = holdWrites(database);
    services.timer.startPreset(60);
    expect(leavingNeedsConfirmation()).toBe(true);
    timerHeld.release();
    await vi.waitFor(() => expect(leavingNeedsConfirmation()).toBe(false));
    timerHeld.restore();
    services.timer.reset();
  });
});
