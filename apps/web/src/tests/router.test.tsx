// @vitest-environment jsdom
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../app/router';

function renderRouter(router: ReturnType<typeof createMemoryRouter>): {
  container: HTMLDivElement;
  root: Root;
} {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  flushSync(() => {
    root.render(<RouterProvider router={router} />);
  });

  return { container, root };
}

describe('web router', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('includes the home and admin scaffold routes', () => {
    expect(routes[0]?.children?.map((route) => route.path ?? '(index)')).toEqual([
      '(index)',
      'admin',
      'detail/:sourceId/:vodId',
      'top250',
      'play/:sourceId/:vodId',
    ]);
  });

  it('renders the admin route without shell navigation links', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/admin'] });
    const { container, root } = renderRouter(router);

    expect(container.querySelector('.app-shell__header')).toBeNull();
    expect(container.querySelector('.app-shell__nav')).toBeNull();
    expect(container.querySelector('h1')?.textContent).toBe('Admin page');
    expect(container.querySelector('input[name="username"]')).not.toBeNull();
    expect(container.querySelector('input[name="password"]')).not.toBeNull();
    expect(container.textContent).toContain('Sign in');

    root.unmount();
  });

  it('renders the home route with the annual board and disclaimer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );

    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    const { container, root } = renderRouter(router);
    await vi.waitFor(() => {
      expect(document.body.querySelector('input[aria-label="Search content"]')).not.toBeNull();
    });

    const input = document.body.querySelector('input[aria-label="Search content"]') as HTMLInputElement;

    expect(input).not.toBeNull();
    expect(input.tabIndex).toBe(-1);
    expect(document.body.querySelector('.search-page__searchbox--global')).not.toBeNull();
    expect(document.body.querySelector('.search-page__submit')).not.toBeNull();
    expect(container.querySelector('.app-shell__header')).toBeNull();

    expect(container.querySelector('.annual-home')).not.toBeNull();
    expect(container.querySelector('.annual-home__film')).not.toBeNull();
    expect(container.textContent).toContain('Douban Annual');
    expect(container.textContent).toContain('本站内容多来源于公开网络资料，仅供个人学习与交流使用');

    root.unmount();
  });
});
