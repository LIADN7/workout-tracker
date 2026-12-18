import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exerciseCatalog } from './library.ts';

const DIRECTORY = 'public/exercises';
const stored = readdirSync(DIRECTORY).sort();
const referenced = [...exerciseCatalog.values()].flatMap(
  (exercise) => exercise.media?.frames.map((frame) => frame.file) ?? [],
);

describe('exercise illustrations', () => {
  it('exist locally for every reference, and nothing unused is shipped', () => {
    expect([...referenced].sort()).toEqual(stored);
  });

  it('have their source, author and licence documented', () => {
    const documentation = readFileSync('docs/exercise-images.md', 'utf-8');
    for (const file of stored) {
      const row = documentation.split('\n').find((line) => line.includes(`\`${file}\``));
      expect(row, file).toMatch(/https:\/\/commons\.wikimedia\.org\/wiki\/File:.+CC BY-SA [34]\.0/);
    }
  });

  it('contain drawings only: no scripts, embedded documents or external references', () => {
    for (const file of stored.filter((name) => name.endsWith('.svg'))) {
      const svg = readFileSync(`${DIRECTORY}/${file}`, 'utf-8');
      expect(svg, file).toContain('<svg');
      expect(svg, file).not.toMatch(/<script|<foreignObject|<image|<style|\son\w+=/i);
      // References inside the same file (`#gradient`) are fine.
      expect(svg, file).not.toMatch(/href="(?!#)|url\((?!['"]?#)/i);
    }
  });

  it('stay small enough for mobile data', () => {
    // Measured in Batch 6: 104 files, 1.49 MB in all, the largest 21 KB. The limits leave room
    // for a few more exercises, not for an image library of another size.
    const sizes = stored.map((file) => readFileSync(`${DIRECTORY}/${file}`).length);
    expect(Math.max(...sizes)).toBeLessThan(32 * 1024);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(1700 * 1024);
  });
});
