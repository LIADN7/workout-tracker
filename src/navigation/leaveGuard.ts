import type { MouseEvent } from 'react';

/**
 * Lets one screen hold back in-app navigation, for example an editor with unsaved changes. The
 * screen installs a guard while it needs one; links that leave the screen call `guardLink`.
 * Browser back and reload cannot be held back this way; the editor keeps a draft for those.
 */
type Guard = (href: string) => void;

let current: Guard | null = null;

export function setLeaveGuard(guard: Guard | null): void {
  current = guard;
}

/** Use as the `onClick` of a link. If a guard is installed, it decides whether to go there. */
export function guardLink(event: MouseEvent<Element>, href: string): void {
  if (!current || event.defaultPrevented) return;
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  event.preventDefault();
  current(href);
}
