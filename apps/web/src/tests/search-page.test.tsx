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

describe('search page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('starts with the search box and fixed annual board section', async () => {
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
    expect(document.body.querySelector('.search-page__submit-icon')).not.toBeNull();
    expect(container.textContent).not.toContain('搜索结果');
    expect(container.querySelector('.annual-home')).not.toBeNull();
    expect(container.querySelector('.annual-home__film')).not.toBeNull();
    expect(container.querySelector('.annual-home__year-mark')).not.toBeNull();
    expect(container.textContent).toMatch(/豆瓣 \d{4} 年度榜单/);
    expect(container.textContent).not.toMatch(/豆瓣 \d{4} 年度电影榜单/);
    expect(container.querySelector('.annual-home__hero-card')).toBeNull();
    expect(container.querySelector('.annual-player')).not.toBeNull();
    expect(container.querySelector('.annual-player__anchor')).not.toBeNull();
    expect(container.querySelector('.annual-player__panel audio')).not.toBeNull();
    expect(container.textContent).toContain('Douban Annual');
    expect(container.textContent).toContain('年度音乐');
    expect(container.textContent).toContain('点击搜索片源');

    root.unmount();
  });

  it('clicking an annual item auto-searches playable sources', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const requestUrl = new URL(url, 'https://example.com');

      if (requestUrl.pathname === '/api/search') {
        return new Response(
          JSON.stringify({
            items: [
              {
                sourceId: 7,
                vodId: '701',
                title: 'Annual Pick',
                year: '2025',
                area: 'CN',
                type: 'Movie',
                summary: 'Local playable source result',
                rating: '8.8',
                doubanUrl: 'https://movie.douban.com/subject/1/',
              },
            ],
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );
      }

      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    const { container, root } = renderRouter(router);

    expect(container.querySelector('.annual-compact-card')).not.toBeNull();

    const card = container.querySelector('.annual-compact-card') as HTMLElement;
    expect(card).not.toBeNull();

    flushSync(() => {
      card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Annual Pick');
      expect(container.textContent).toContain('Local playable source result');
    });

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/search?q='))).toBe(true);

    root.unmount();
  });

  it('renders manual search results and hides the annual board after a search', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url === '/api/search?q=signal') {
          return new Response(
            JSON.stringify({
              items: [
                {
                  sourceId: 7,
                  vodId: '701',
                  title: 'Signal Peak',
                  year: '2023',
                  area: 'JP',
                  type: 'Series',
                  summary: '<p>A compact&nbsp;suspense series.</p>',
                  rating: '8.1',
                  doubanUrl: 'https://movie.douban.com/',
                },
              ],
            }),
            {
              status: 200,
              headers: {
                'Content-Type': 'application/json',
              },
            },
          );
        }

        return new Response('', { status: 404 });
      }),
    );

    const router = createMemoryRouter(routes, { initialEntries: ['/?q=signal'] });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Signal Peak');
      expect(container.textContent).toContain('“signal”的搜索结果');
      expect(container.textContent).toContain('A compact suspense series.');
      expect(container.textContent).toContain('Douban 8.1');
    });

    expect(container.querySelector('.annual-home')).toBeNull();

    root.unmount();
  });

  it('trims the search keyword before sending the request and showing the heading', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === '/api/search?q=signal') {
        return new Response(
          JSON.stringify({
            items: [
              {
                sourceId: 7,
                vodId: '701',
                title: 'Signal Peak',
                year: '2023',
                area: 'JP',
                type: 'Series',
                summary: 'A compact suspense series.',
                rating: '8.1',
                doubanUrl: 'https://movie.douban.com/',
              },
            ],
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );
      }

      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, { initialEntries: ['/?q=%20%20signal%20%20'] });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/search?q=signal')).toBe(true);
      expect(container.textContent).toContain('“signal”的搜索结果');
      expect(container.textContent).toContain('Signal Peak');
    });

    root.unmount();
  });

  it('renders an error result state when a search fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes('/api/search?')) {
        return new Response('', { status: 500 });
      }

      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, { initialEntries: ['/?q=broken'] });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Request failed: 500');
      expect(container.textContent).toContain('“broken”的搜索结果');
    });


    root.unmount();
  });
});


