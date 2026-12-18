import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MUSCLE_IDS, type MuscleId } from '../../domain/exercise.ts';
import { MuscleMap } from './MuscleMap.tsx';

type State = 'primary' | 'secondary' | 'none';

const regions = (root: ParentNode, muscle?: MuscleId) =>
  Array.from(
    root.querySelectorAll<SVGPathElement>(muscle ? `.muscle[data-muscle="${muscle}"]` : '.muscle'),
  );

/** The two large figures; the legend swatches are separate, smaller SVGs. */
const figures = (root: ParentNode) =>
  Array.from(root.querySelectorAll<SVGSVGElement>('svg.muscle-map__svg'));

const statesOf = (root: ParentNode, muscle: MuscleId): State[] =>
  regions(root, muscle).map((region) => region.dataset['state'] as State);

describe('MuscleMap regions', () => {
  it('draws every muscle of the catalog, on both sides of the body', () => {
    const { container } = render(<MuscleMap primary={[]} secondary={[]} />);
    for (const muscle of MUSCLE_IDS) {
      const found = regions(container, muscle);
      expect(found.length, muscle).toBeGreaterThanOrEqual(2);
      expect(found.length % 2, `${muscle} has a left and a right region`).toBe(0);
    }
  });

  it('draws nothing but known muscles, each with a valid state and a path', () => {
    const { container } = render(<MuscleMap primary={['chest']} secondary={['lats']} />);
    const all = regions(container);
    expect(all.length).toBeGreaterThan(MUSCLE_IDS.length);
    for (const region of all) {
      expect(MUSCLE_IDS).toContain(region.dataset['muscle']);
      expect(['primary', 'secondary', 'none']).toContain(region.dataset['state']);
      expect(region.tagName.toLowerCase()).toBe('path');
      expect(region.getAttribute('d')).toMatch(/^M[\d. -]+[CQ]/);
    }
  });

  it('shows the muscles in the views where they can be seen', () => {
    const { container } = render(<MuscleMap primary={[]} secondary={[]} />);
    const [front, back] = figures(container);
    if (!front || !back) throw new Error('Expected a front and a back figure');
    const inView = (view: SVGSVGElement) =>
      new Set(regions(view).map((region) => region.dataset['muscle']));
    expect(figures(container)).toHaveLength(2);
    for (const muscle of [
      'chest',
      'front-delts',
      'biceps',
      'abs',
      'obliques',
      'quads',
      'traps',
    ] as const) {
      expect(inView(front).has(muscle), `${muscle} in front`).toBe(true);
    }
    for (const muscle of [
      'rear-delts',
      'upper-back',
      'lats',
      'lower-back',
      'triceps',
      'glutes',
      'hamstrings',
      'traps',
    ] as const) {
      expect(inView(back).has(muscle), `${muscle} in back`).toBe(true);
    }
    expect(inView(front).has('rear-delts')).toBe(false);
    expect(inView(back).has('chest')).toBe(false);
  });

  it('marks primary, secondary and untouched muscles on both sides', () => {
    const { container } = render(
      <MuscleMap primary={['chest', 'quads']} secondary={['front-delts', 'triceps']} />,
    );
    for (const muscle of MUSCLE_IDS) {
      const expected: State =
        muscle === 'chest' || muscle === 'quads'
          ? 'primary'
          : muscle === 'front-delts' || muscle === 'triceps'
            ? 'secondary'
            : 'none';
      const states = statesOf(container, muscle);
      expect(states.length, muscle).toBeGreaterThanOrEqual(2);
      expect(new Set(states), muscle).toEqual(new Set([expected]));
    }
  });

  it('marks a muscle drawn in both views in both of them', () => {
    const { container } = render(<MuscleMap primary={['calves']} secondary={['traps']} />);
    for (const figure of figures(container)) {
      expect(new Set(statesOf(figure, 'calves'))).toEqual(new Set(['primary']));
      expect(new Set(statesOf(figure, 'traps'))).toEqual(new Set(['secondary']));
    }
  });

  it('highlights nothing when no muscle is given', () => {
    const { container } = render(<MuscleMap primary={[]} secondary={[]} />);
    expect(regions(container).every((region) => region.dataset['state'] === 'none')).toBe(true);
    expect(container.querySelectorAll('.muscle[fill]')).toHaveLength(0);
    expect(screen.queryByText(/שרירים עיקריים/)).toBeNull();
    expect(screen.queryByText(/שרירים משניים/)).toBeNull();
    // The legend explains the figure even then.
    expect(screen.getByText('לא מעורב')).toBeTruthy();
  });

  it('lets the primary state win when a muscle is listed twice', () => {
    const { container } = render(<MuscleMap primary={['biceps']} secondary={['biceps']} />);
    expect(new Set(statesOf(container, 'biceps'))).toEqual(new Set(['primary']));
  });

  it('fills secondary regions with the hatch and leaves the other fills to the stylesheet', () => {
    const { container } = render(<MuscleMap primary={['abs']} secondary={['glutes']} />);
    for (const region of regions(container)) {
      const state = region.dataset['state'];
      if (state === 'secondary') expect(region.getAttribute('fill')).toMatch(/^url\(#[\w-]+\)$/);
      else expect(region.hasAttribute('fill'), `${region.dataset['muscle']} ${state}`).toBe(false);
    }
    expect(container.querySelectorAll('.muscle[data-state="secondary"]').length).toBeGreaterThan(0);
  });
});

describe('MuscleMap text', () => {
  it('names the views, the legend entries and the nature of the drawing in Hebrew', () => {
    render(<MuscleMap primary={['chest']} secondary={[]} />);
    expect(screen.getByText('מלפנים')).toBeTruthy();
    expect(screen.getByText('מאחור')).toBeTruthy();
    expect(screen.getByText('שריר עיקרי')).toBeTruthy();
    expect(screen.getByText('שריר משני')).toBeTruthy();
    expect(screen.getByText('לא מעורב')).toBeTruthy();
    expect(screen.getByText('איור מפושט ללימוד בלבד')).toBeTruthy();
  });

  it('gives each legend entry a swatch with the fill of its state', () => {
    const { container } = render(<MuscleMap primary={['chest']} secondary={['abs']} />);
    const items = Array.from(container.querySelectorAll('.muscle-map__legend-item'));
    expect(items.map((item) => item.textContent)).toEqual(['שריר עיקרי', 'שריר משני', 'לא מעורב']);
    const states = items.map((item) =>
      item.querySelector('.muscle-map__swatch-fill')?.getAttribute('data-state'),
    );
    expect(states).toEqual(['primary', 'secondary', 'none']);
    const hatched = items[1]?.querySelector('.muscle-map__swatch-fill');
    expect(hatched?.getAttribute('fill')).toMatch(/^url\(#[\w-]+\)$/);
  });

  it('lists the primary and secondary muscles by their Hebrew names', () => {
    render(<MuscleMap primary={['chest', 'front-delts']} secondary={['triceps', 'abs']} />);
    expect(screen.getByText('שרירים עיקריים:').parentElement?.textContent).toBe(
      'שרירים עיקריים: חזה, כתף קדמית',
    );
    expect(screen.getByText('שרירים משניים:').parentElement?.textContent).toBe(
      'שרירים משניים: יד אחורית, בטן',
    );
  });

  it('omits the secondary line when there are no secondary muscles', () => {
    render(<MuscleMap primary={['lats']} secondary={[]} />);
    expect(screen.getByText('שרירים עיקריים:')).toBeTruthy();
    expect(screen.queryByText(/שרירים משניים/)).toBeNull();
  });
});

describe('MuscleMap markup', () => {
  it('hides the drawings from assistive technology, because the lists say the same', () => {
    const { container } = render(<MuscleMap primary={['chest']} secondary={['abs']} />);
    const svgs = Array.from(container.querySelectorAll('svg'));
    expect(svgs).toHaveLength(5); // front, back and three legend swatches
    for (const svg of svgs) {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('focusable')).toBe('false');
      expect(svg.getAttribute('viewBox')).toMatch(/^0 0 [\d.]+ [\d.]+$/);
    }
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('scales with its container instead of using fixed sizes', () => {
    const { container } = render(<MuscleMap primary={[]} secondary={[]} />);
    for (const svg of container.querySelectorAll('svg')) {
      expect(svg.hasAttribute('width')).toBe(false);
      expect(svg.hasAttribute('height')).toBe(false);
    }
  });

  it('uses a unique pattern and clip path per instance, and every reference resolves', () => {
    const { container } = render(
      <>
        <MuscleMap primary={['chest']} secondary={['abs']} />
        <MuscleMap primary={['lats']} secondary={['glutes']} />
      </>,
    );
    const patterns = Array.from(container.querySelectorAll('pattern'));
    const clipPaths = Array.from(container.querySelectorAll('clipPath'));
    expect(patterns).toHaveLength(2);
    expect(clipPaths).toHaveLength(2);
    const ids = [...patterns, ...clipPaths].map((element) => element.id);
    expect(ids.every((id) => /^[A-Za-z][\w-]*$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);

    const references = Array.from(container.querySelectorAll('[fill^="url("], [clip-path]')).map(
      (element) => element.getAttribute('fill') ?? element.getAttribute('clip-path') ?? '',
    );
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) {
      const id = /^url\(#([\w-]+)\)$/.exec(reference)?.[1];
      expect(id, reference).toBeDefined();
      expect(container.querySelector(`#${id}`), reference).not.toBeNull();
    }
    // Each map refers to its own pattern.
    const maps = Array.from(container.querySelectorAll('figure.muscle-map'));
    expect(maps).toHaveLength(2);
    const patternOf = (map: Element) => map.querySelector('pattern')?.id;
    for (const map of maps) {
      const own = patternOf(map);
      for (const filled of map.querySelectorAll('[fill^="url("]')) {
        expect(filled.getAttribute('fill')).toBe(`url(#${own})`);
      }
    }
  });

  it('is safe for the production content security policy', () => {
    const { container } = render(<MuscleMap primary={['chest']} secondary={['abs']} />);
    const html = container.innerHTML;
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(html).not.toMatch(/\sstyle=/i);
    for (const tag of [
      'style',
      'script',
      'image',
      'img',
      'foreignObject',
      'use',
      'link',
      'iframe',
    ]) {
      expect(container.querySelectorAll(tag), tag).toHaveLength(0);
    }
    // No event handlers, links or external resources; the only url() references are in-document.
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).not.toMatch(/\b(?:x?link:)?href=|\ssrc=/i);
    expect(html).not.toMatch(/https?:|\/\//i);
    for (const match of html.matchAll(/url\(([^)]*)\)/g)) {
      expect(match[1]).toMatch(/^#[\w-]+$/);
    }
  });
});
