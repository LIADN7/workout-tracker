import type { BrowserContext, Page } from '@playwright/test';
import { FakeGitHub } from '../../src/test/fakeGitHub.ts';

/**
 * Answers every request to api.github.com from an in-memory mock, so no test ever reaches GitHub.
 * Playwright's offline mode does not apply to intercepted requests; use `online` instead.
 * Several browser profiles ("devices") can share one repository by passing the same `shared` mock.
 */
export async function mockGitHub(target: Page | BrowserContext, shared?: FakeGitHub) {
  const gitHub = shared ?? new FakeGitHub();
  // Like the real repository, it is not empty before the first workout.
  if (!shared) gitHub.files.set('README.md', '# Workout data');
  const network = { online: true };
  await target.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers':
        'Authorization, Content-Type, If-None-Match, X-GitHub-Api-Version',
      'access-control-allow-methods': 'GET, PUT',
      'access-control-expose-headers':
        'ETag, Retry-After, X-RateLimit-Remaining, X-RateLimit-Reset',
    };
    if (!network.online) return route.abort('internetdisconnected');
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const response = gitHub.handle({
      method: request.method(),
      url: request.url(),
      headers: await request.allHeaders(),
      body: request.postData(),
    });
    if (response === null) return route.abort('connectionreset');
    return route.fulfill({ ...response, headers: { ...cors, ...response.headers } });
  });
  return { gitHub, network };
}

export async function connectToGitHub(page: Page, token: string): Promise<void> {
  await page.getByLabel(/אסימון גישה/).fill(token);
  await page.getByRole('button', { name: 'התחבר' }).click();
}
