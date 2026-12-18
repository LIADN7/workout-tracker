import { expect, test } from '@playwright/test';
import { sessionPath, serializeSession } from '../src/domain/session.ts';
import { TEST_TOKEN } from '../src/test/fakeGitHub.ts';
import { buildDraft, buildSession, testId } from '../src/test/workouts.ts';
import { connectToGitHub, mockGitHub } from './support/mockGitHub.ts';
import { BASE_PATH, trackProblems } from './support/page.ts';

/**
 * The browser data of a user of the released app (database version 2, no programs), written the
 * way that app writes it, then opened by this version. Proves that the upgrade keeps workouts, the
 * running workout, the upload queue, what is known about the repository and the settings.
 */
const uploaded = buildSession({
  id: testId(1),
  day: 'a',
  slots: { 'machine-chest-press': { kg: 40 } },
});
const waiting = buildSession({
  id: testId(2),
  day: 'c',
  now: Date.parse('2026-03-12T16:00:00.000Z'),
});
const draft = buildDraft({ id: testId(3), day: 'b', now: Date.parse('2026-03-14T16:00:00.000Z') });

const seed = {
  sessions: [uploaded, waiting],
  draft,
  outbox: [{ sessionId: waiting.id, issue: null }],
  remoteFiles: [
    {
      path: sessionPath(uploaded),
      sha: 'abc123',
      status: 'imported',
      sessionId: uploaded.id,
      confirmedAt: '2026-03-11T08:00:00.000Z',
    },
  ],
  syncMeta: [
    {
      key: 'repository',
      etag: 'W/"old-etag"',
      lastSyncAt: '2026-03-11T08:00:00.000Z',
      schemaVersion: 1,
    },
  ],
  preferences: [{ key: 'timerMuted', value: true }],
};

test('a user of the released version keeps everything when this version opens the data', async ({
  page,
  context,
}) => {
  test.slow();
  const problems = trackProblems(page);
  const { gitHub } = await mockGitHub(context);
  // The workout that the old version had uploaded is in the repository.
  gitHub.files.set(sessionPath(uploaded), serializeSession(uploaded));
  // The origin's database, created exactly as migrations 1 and 2 of the released app create it.
  await page.goto(`${BASE_PATH}favicon.svg`);
  await page.evaluate(
    (data) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('workout-tracker', 2);
        request.onupgradeneeded = () => {
          const database = request.result;
          database.createObjectStore('drafts', { keyPath: 'slot' });
          database.createObjectStore('sessions', { keyPath: 'id' });
          database.createObjectStore('preferences', { keyPath: 'key' });
          database.createObjectStore('outbox', { keyPath: 'sessionId' });
          database.createObjectStore('remoteFiles', { keyPath: 'path' });
          database.createObjectStore('syncMeta', { keyPath: 'key' });
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(
            ['drafts', 'sessions', 'preferences', 'outbox', 'remoteFiles', 'syncMeta'],
            'readwrite',
          );
          for (const session of data.sessions) transaction.objectStore('sessions').add(session);
          transaction
            .objectStore('drafts')
            .add({ slot: 'active', revision: 4, workout: data.draft });
          for (const item of data.outbox) transaction.objectStore('outbox').add(item);
          for (const item of data.remoteFiles) transaction.objectStore('remoteFiles').add(item);
          for (const item of data.syncMeta) transaction.objectStore('syncMeta').add(item);
          for (const item of data.preferences) transaction.objectStore('preferences').add(item);
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    seed,
  );

  // This version opens it: the app is as before, with a new tab.
  await page.goto(`${BASE_PATH}#/`);
  await expect(
    page
      .getByRole('region', { name: 'התוכנית הפעילה' })
      .getByRole('heading', { name: 'אימון ABC' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'תוכניות' })).toBeVisible();
  // The running workout of the old version is still running, with its rest advice.
  await page.getByRole('link', { name: /המשך אימון B/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /אימון B · משיכה/ })).toBeVisible();
  await expect(page.locator('.workout-group__rest').first()).toContainText('90–120');

  // Both finished workouts are there: one is known to be in the repository, one waits for upload.
  await page.goto(`${BASE_PATH}#/history`);
  await expect(page.locator('.session-card')).toHaveCount(2);
  await expect(page.locator('.sync-badge').filter({ hasText: 'רק במכשיר הזה' })).toHaveCount(1);
  await expect(page.locator('.sync-badge').filter({ hasText: 'מסונכרן' })).toHaveCount(1);

  // Connecting uploads the waiting workout and nothing else; the old listing tag is not trusted.
  await page.goto(`${BASE_PATH}#/settings`);
  await connectToGitHub(page, TEST_TOKEN);
  await expect.poll(() => gitHub.sessions().length).toBe(2);
  expect(gitHub.files.get(sessionPath(waiting))).toBe(serializeSession(waiting));
  const listing = gitHub.requests.find(({ url }) => url.includes('recursive=1'));
  expect(listing?.headers['if-none-match']).toBeUndefined();

  // The new features work on top of the old data, and the running workout is still there.
  await page.goto(`${BASE_PATH}#/programs/ab`);
  await page.getByRole('button', { name: /שכפל לתוכנית אישית/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'שכפל' }).click();
  await expect(page.locator('.pill', { hasText: /^תוכנית אישית$/ })).toBeVisible();
  await page.goto(`${BASE_PATH}#/workout`);
  await expect(page.getByRole('heading', { level: 1, name: /אימון B · משיכה/ })).toBeVisible();
  expect(problems).toEqual([]);
});
