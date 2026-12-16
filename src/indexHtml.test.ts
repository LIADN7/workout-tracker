import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// Static checks of the HTML entry point: document semantics, Hebrew/RTL configuration and the
// rule that index.html contains no inline scripts, styles, handlers or external resources.
describe('index.html', () => {
  let doc: Document;

  beforeAll(() => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
    doc = new DOMParser().parseFromString(html, 'text/html');
  });

  it('declares Hebrew language and right-to-left direction', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('he');
    expect(doc.documentElement.getAttribute('dir')).toBe('rtl');
  });

  it('declares UTF-8, a responsive viewport and a non-empty title', () => {
    expect(doc.querySelector('meta[charset]')?.getAttribute('charset')?.toLowerCase()).toBe(
      'utf-8',
    );
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain(
      'width=device-width',
    );
    expect(doc.title.trim().length).toBeGreaterThan(0);
  });

  it('has a single empty mounting element', () => {
    const roots = doc.querySelectorAll('#root');
    expect(roots).toHaveLength(1);
    expect(roots[0]?.childElementCount).toBe(0);
  });

  it('loads the application through exactly one module script', () => {
    const scripts = [...doc.querySelectorAll('script')];
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.getAttribute('type')).toBe('module');
    expect(scripts[0]?.getAttribute('src')).toBe('/src/main.tsx');
    expect(scripts[0]?.textContent?.trim()).toBe('');
  });

  it('contains no inline styles, style elements or inline event handlers', () => {
    expect(doc.querySelectorAll('style')).toHaveLength(0);
    for (const element of doc.querySelectorAll('*')) {
      expect(element.hasAttribute('style'), `<${element.localName}> has a style attribute`).toBe(
        false,
      );
      const handlers = element.getAttributeNames().filter((name) => name.startsWith('on'));
      expect(handlers, `<${element.localName}> has inline handlers`).toEqual([]);
    }
  });

  it('references no external runtime resources', () => {
    for (const element of doc.querySelectorAll('[src], [href]')) {
      const url = element.getAttribute('src') ?? element.getAttribute('href') ?? '';
      expect(url, `<${element.localName}> references ${url}`).not.toMatch(/^(https?:)?\/\//);
    }
  });
});
