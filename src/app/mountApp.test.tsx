import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createTestServices } from '../test/services.ts';
import { mountApp } from './mountApp.tsx';

describe('mountApp', () => {
  const { services } = createTestServices();

  it('renders the application into the given element', async () => {
    const container = document.createElement('div');
    document.body.append(container);

    const root = await act(async () => mountApp(container, services));

    expect(container.querySelector('h1')?.textContent).toBe('מעקב אימונים');

    await act(async () => root.unmount());
    expect(container.innerHTML).toBe('');
    container.remove();
  });

  it('fails with a clear error when the mount element is missing', () => {
    expect(() => mountApp(null, services)).toThrow('#root');
  });
});
