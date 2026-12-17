import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

/** File name of the generated service worker inside the build output. */
export const SERVICE_WORKER_FILE = 'sw.js';

/** Files below this directory are cached separately from the application shell. */
export const MEDIA_DIRECTORY = 'exercises/';

export type BuiltFile = {
  /** Path relative to the build output directory, using forward slashes. */
  path: string;
  content: Uint8Array;
};

type ServiceWorkerSourceOptions = {
  /** Source of src/service-worker/sw.js. */
  template: string;
  /** Vite base, e.g. `/workout-tracker/` (leading and trailing slash). */
  base: string;
  /** Every file in the build output. The service worker itself is excluded automatically. */
  files: BuiltFile[];
};

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

const manifestOf = (files: BuiltFile[]) =>
  files.map((file) => `${file.path}\0${sha256(file.content)}`).join('\n');

/**
 * Builds the final service worker source: a generated `SW_CONFIG` constant followed by the
 * template. The cache version is a hash of the template and of every shell file, so it changes
 * exactly when something users would download changes. Illustrations have their own version, so
 * ordinary code deployments do not download them again.
 */
export function createServiceWorkerSource({
  template,
  base,
  files,
}: ServiceWorkerSourceOptions): string {
  const shipped = files
    .filter((file) => file.path !== SERVICE_WORKER_FILE)
    .toSorted((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const shell = shipped.filter((file) => !file.path.startsWith(MEDIA_DIRECTORY));
  const mediaFiles = shipped.filter((file) => file.path.startsWith(MEDIA_DIRECTORY));

  const cacheVersion = sha256(`${base}\n${sha256(template)}\n${manifestOf(shell)}`).slice(0, 16);
  const mediaVersion = sha256(`${base}\n${manifestOf(mediaFiles)}`).slice(0, 16);

  // `base` itself is the navigation URL of the app; every file is also cached under its own path.
  const precache = [base, ...shell.map((file) => `${base}${file.path}`)];
  const media = mediaFiles.map((file) => `${base}${file.path}`);

  const config = JSON.stringify({ cacheVersion, base, precache, mediaVersion, media }, null, 2);
  return `const SW_CONFIG = ${config};\n\n${template}`;
}

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
  });
}

/** Vite plugin that writes `sw.js` into the build output after everything else has been emitted. */
export function serviceWorkerPlugin(templatePath = 'src/service-worker/sw.js'): Plugin {
  let root = '';
  let outDir = '';
  let base = '/';

  return {
    name: 'workout-tracker:service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
      base = config.base;
    },
    closeBundle: {
      order: 'post',
      handler() {
        const files = listFiles(outDir).map((fullPath) => ({
          path: relative(outDir, fullPath).split(sep).join('/'),
          content: readFileSync(fullPath),
        }));
        const template = readFileSync(resolve(root, templatePath), 'utf-8');
        writeFileSync(
          join(outDir, SERVICE_WORKER_FILE),
          createServiceWorkerSource({ template, base, files }),
        );
      },
    },
  };
}
