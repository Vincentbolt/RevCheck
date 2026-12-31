import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppLogo } from '../src/components/AppLogo';
import AuthShell from '../src/components/AuthShell';
import PublicShell from '../src/pages/public/PublicShell';

describe('RevCheck branding', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('keeps the icon decorative and preserves a compact sidebar footprint', () => {
    const { container } = render(<AppLogo size={18} />);
    const mark = container.querySelector('img');
    expect(mark).toHaveAttribute('src', '/favicon.svg');
    expect(mark).toHaveAttribute('alt', '');
    expect(mark).toHaveAttribute('width', '18');
    expect(mark).toHaveAttribute('height', '18');
  });

  it('keeps the login logo linked to the home page', () => {
    render(<MemoryRouter initialEntries={['/login']}><AuthShell title="Sign in">Form</AuthShell></MemoryRouter>);
    const home = screen.getByRole('link', { name: 'RevCheck home' });
    expect(home).toHaveAttribute('href', '/');
    expect(home.querySelector('img')).toHaveAttribute('src', '/favicon.svg');
  });

  it('uses the same mark in the public header and footer', () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(<MemoryRouter><PublicShell /></MemoryRouter>);
    const links = screen.getAllByRole('link', { name: 'RevCheck' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.querySelector('img')).toHaveAttribute('src', '/favicon.svg');
  });
});
