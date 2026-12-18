import { useSyncExternalStore } from 'react';

/** Screens live in the URL fragment: GitHub Pages needs no rewrite rules and Back works. */
export type Route =
  | { screen: 'home' }
  | { screen: 'day'; dayId: string }
  | { screen: 'workout' }
  | { screen: 'history' }
  | { screen: 'session'; sessionId: string }
  | { screen: 'progress' }
  | { screen: 'settings' }
  | { screen: 'exercises' }
  | { screen: 'exercise'; exerciseId: string }
  | { screen: 'programs' }
  | { screen: 'program'; programId: string }
  | { screen: 'program-edit'; programId: string };

const SEGMENT = /^[a-z0-9-]{1,80}$/;
const HOME: Route = { screen: 'home' };

export function parseRoute(hash: string): Route {
  const [screen = '', parameter = '', action = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  if (rest.length > 0) return HOME;
  if (action !== '') {
    return screen === 'programs' && action === 'edit' && SEGMENT.test(parameter)
      ? { screen: 'program-edit', programId: parameter }
      : HOME;
  }
  if (parameter !== '') {
    if (!SEGMENT.test(parameter)) return HOME;
    switch (screen) {
      case 'day':
        return { screen, dayId: parameter };
      case 'history':
        return { screen: 'session', sessionId: parameter };
      case 'exercises':
        return { screen: 'exercise', exerciseId: parameter };
      case 'programs':
        return { screen: 'program', programId: parameter };
      default:
        return HOME;
    }
  }
  switch (screen) {
    case 'workout':
    case 'history':
    case 'progress':
    case 'settings':
    case 'exercises':
    case 'programs':
      return { screen };
    default:
      return HOME;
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
    case 'exercise':
      return `#/exercises/${route.exerciseId}`;
    case 'program':
      return `#/programs/${route.programId}`;
    case 'program-edit':
      return `#/programs/${route.programId}/edit`;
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
