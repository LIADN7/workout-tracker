/**
 * Asks the browser not to evict this site's data under storage pressure. The browser may refuse,
 * and nothing depends on the answer: it only lowers the risk of losing local workouts.
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    const { storage } = navigator;
    if (!(await storage.persisted())) await storage.persist();
  } catch {
    // Not supported here.
  }
}
