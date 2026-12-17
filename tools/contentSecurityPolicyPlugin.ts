import type { Plugin } from 'vite';

/**
 * Policy of the production page. Scripts and styles come only from the app's own files, and the
 * only foreign host that can receive any request is the GitHub API. Even a script that somehow got
 * into the page could not send the token or workouts anywhere else.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "worker-src 'self'",
  "connect-src 'self' https://api.github.com",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/**
 * Adds the policy to the built page. GitHub Pages cannot send response headers, so it is a meta
 * element. The development server is left alone because hot reloading needs inline scripts.
 */
export function contentSecurityPolicyPlugin(): Plugin {
  return {
    name: 'workout-tracker:content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
      {
        tag: 'meta',
        attrs: { name: 'referrer', content: 'no-referrer' },
        injectTo: 'head-prepend',
      },
    ],
  };
}
