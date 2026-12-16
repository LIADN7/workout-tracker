import { useSyncExternalStore } from 'react';

/** Screens live in the URL fragment: GitHub Pages needs no rewrite rules and Back works. */
export type Route =
  | { screen: 'home' }
  | { screen: 'day'; dayId: string }
  | { screen: 'workout' }
  | { screen: 'history' }
  | { screen: 'session'; sessionId: string }
  | { screen: 'progress' }
  | { screen: 'settings' };

const SEGMENT = /^[a-z0-9-]{1,80}$/;

export function parseRoute(hash: string): Route {
  const [screen, parameter = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  if (rest.length > 0) return { screen: 'home' };
  if (parameter !== '') {
    if (!SEGMENT.test(parameter)) return { screen: 'home' };
    if (screen === 'day') return { screen, dayId: parameter };
    if (screen === 'history') return { screen: 'session', sessionId: parameter };
    return { screen: 'home' };
  }
  switch (screen) {
    case 'workout':
    case 'history':
    case 'progress':
    case 'settings':
      return { screen };
    default:
      return { screen: 'home' };
  }
}

export function routeHref(route: Route): string {
  switch (route.screen) {
    case 'home':
      return '#/';
    case 'day':
      return `#/day/${route.dayId}`;
    case 'session':
      return `#/history/${route.sessionId}`;
    default:
      return `#/${route.screen}`;
  }
}

/** Moves to a screen. `replace` keeps finished screens out of the Back history. */
export function navigate(route: Route, options: { replace?: boolean } = {}): void {
  const href = routeHref(route);
  if (options.replace) location.replace(href);
  else location.hash = href;
}

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

/** The current URL fragment; parse it with `parseRoute`. */
export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);
