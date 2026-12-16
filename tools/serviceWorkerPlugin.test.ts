import { describe, expect, it } from 'vitest';
import { createServiceWorkerSource, type BuiltFile } from './serviceWorkerPlugin.ts';

const encoder = new TextEncoder();
const file = (path: string, text: string): BuiltFile => ({ path, content: encoder.encode(text) });

const BASE = '/workout-tracker/';
const TEMPLATE = 'const marker = "template";';
const files = [
  file('index.html', '<html></html>'),
  file('assets/index-abc.js', 'console.log(1)'),
  file('assets/index-abc.css', 'body{}'),
  file('favicon.svg', '<svg/>'),
];

/** Evaluates the generated source and returns its SW_CONFIG. The template is a harmless stub. */
function readConfig(source: string) {
  return new Function(`${source}\nreturn SW_CONFIG;`)() as {
    cacheVersion: string;
    base: string;
    precache: string[];
  };
}

describe('createServiceWorkerSource', () => {
  it('precaches the base URL and every built file under the base path', () => {
    const config = readConfig(createServiceWorkerSource({ template: TEMPLATE, base: BASE, files }));
    expect(config.base).toBe(BASE);
    expect(config.precache).toEqual([
      BASE,
      `${BASE}assets/index-abc.css`,
      `${BASE}assets/index-abc.js`,
      `${BASE}favicon.svg`,
      `${BASE}index.html`,
    ]);
  });

  it('never precaches the service worker itself', () => {
    const withWorker = [...files, file('sw.js', 'old worker')];
    const config = readConfig(
      createServiceWorkerSource({ template: TEMPLATE, base: BASE, files: withWorker }),
    );
    expect(config.precache).not.toContain(`${BASE}sw.js`);
  });

  it('appends the template unchanged after the generated config', () => {
    const source = createServiceWorkerSource({ template: TEMPLATE, base: BASE, files });
    expect(source.startsWith('const SW_CONFIG = {')).toBe(true);
    expect(source.endsWith(TEMPLATE)).toBe(true);
  });

  it('produces a stable version regardless of file order', () => {
    const version = (list: BuiltFile[]) =>
      readConfig(createServiceWorkerSource({ template: TEMPLATE, base: BASE, files: list }))
        .cacheVersion;
    expect(version(files)).toBe(version([...files].reverse()));
    expect(version(files)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes the version when file content, the file list, the template or the base changes', () => {
    const version = (options: { template?: string; base?: string; list?: BuiltFile[] }) =>
      readConfig(
        createServiceWorkerSource({
          template: options.template ?? TEMPLATE,
          base: options.base ?? BASE,
          files: options.list ?? files,
        }),
      ).cacheVersion;

    const original = version({});
    const changedContent = files.map((f) =>
      f.path === 'index.html' ? file('index.html', '<html>changed</html>') : f,
    );
    expect(version({ list: changedContent })).not.toBe(original);
    expect(version({ list: [...files, file('extra.txt', 'x')] })).not.toBe(original);
    expect(version({ list: files.slice(1) })).not.toBe(original);
    expect(version({ template: `${TEMPLATE}//changed` })).not.toBe(original);
    expect(version({ base: '/other/' })).not.toBe(original);
  });
});
