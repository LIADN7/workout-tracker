import { describe, expect, it } from 'vitest';
import { newTokenUrl } from './newTokenUrl.ts';

describe('newTokenUrl', () => {
  it('pre-fills only the documented fields and the two permissions sync needs', () => {
    const url = new URL(newTokenUrl());
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://github.com/settings/personal-access-tokens/new',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      name: 'Workout Tracker sync',
      description: 'Workout Tracker: read and write workouts in workout-tracker-data only.',
      target_name: 'LIADN7',
      expires_in: '90',
      contents: 'write',
      metadata: 'read',
    });
    expect(url.searchParams.get('name')?.length).toBeLessThanOrEqual(40);
  });
});
