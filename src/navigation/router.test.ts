import { describe, expect, it } from 'vitest';
import { parseRoute, routeHref, type Route } from './router.ts';

describe('router', () => {
  const routes: [string, Route][] = [
    ['#/', { screen: 'home' }],
    ['#/day/a', { screen: 'day', dayId: 'a' }],
    ['#/workout', { screen: 'workout' }],
    ['#/history', { screen: 'history' }],
    ['#/history/0f0e', { screen: 'session', sessionId: '0f0e' }],
    ['#/progress', { screen: 'progress' }],
    ['#/settings', { screen: 'settings' }],
    ['#/exercises', { screen: 'exercises' }],
    ['#/exercises/push-up', { screen: 'exercise', exerciseId: 'push-up' }],
    ['#/programs', { screen: 'programs' }],
    ['#/programs/p-0123456789ab', { screen: 'program', programId: 'p-0123456789ab' }],
    ['#/programs/p-0123456789ab/edit', { screen: 'program-edit', programId: 'p-0123456789ab' }],
  ];

  it.each(routes)('maps %s to its screen and back', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
    expect(routeHref(route)).toBe(hash);
  });

  it.each([
    '',
    '#/nowhere',
    '#/day',
    '#/day/A',
    '#/exercises/a/b',
    '#/programs/p-1/edit/more',
    '#/programs/p-1/delete',
    '#/programs/Bad Id/edit',
    '#/workout/a',
    '#/settings/anything',
  ])('sends %s to the home screen', (hash) => {
    expect(parseRoute(hash)).toEqual({ screen: 'home' });
  });
});
