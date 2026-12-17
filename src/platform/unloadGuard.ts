const confirmLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  // Older browsers show the prompt only when a return value is set.
  event.returnValue = '';
};

/**
 * Asks the browser to confirm closing or reloading the page while `active` is true. The listener
 * is attached only while needed, because some browsers do not keep a page that has one in the
 * back/forward cache. Browsers may skip the prompt, notably on phones; it narrows the window in
 * which an unfinished write is lost, it does not close it.
 */
export function createUnloadGuard(): (active: boolean) => void {
  let attached = false;
  return (active) => {
    if (active === attached) return;
    attached = active;
    if (active) window.addEventListener('beforeunload', confirmLeaving);
    else window.removeEventListener('beforeunload', confirmLeaving);
  };
}
