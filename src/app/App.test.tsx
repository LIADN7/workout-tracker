import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App.tsx';

describe('App', () => {
  it('renders the Hebrew title as the page heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'מעקב אימונים' })).toBeTruthy();
  });

  it('exposes banner, main and contentinfo landmarks', () => {
    render(<App />);
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('contentinfo')).toBeTruthy();
  });

  it('provides a skip link that targets the main landmark', () => {
    render(<App />);
    const skipLink = screen.getByRole('link', { name: 'דלג לתוכן הראשי' });
    expect(skipLink.getAttribute('href')).toBe('#main-content');
    expect(screen.getByRole('main').id).toBe('main-content');
  });

  it('labels the placeholder section by its heading', () => {
    render(<App />);
    const region = screen.getByRole('region', { name: 'התשתית מוכנה' });
    expect(region).toBeTruthy();
  });

  it('contains no workout functionality yet', () => {
    render(<App />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });
});
