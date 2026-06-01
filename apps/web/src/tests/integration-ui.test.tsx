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

describe('integration ui', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders search results from the api after a search is submitted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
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
        ),
      ),
    );

    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(document.body.querySelector('input[aria-label="Search content"]')).not.toBeNull();
    });

    const input = document.body.querySelector('input[aria-label="Search content"]') as HTMLInputElement;
    const button = document.body.querySelector('button[type="submit"]') as HTMLButtonElement;

    expect(input).not.toBeNull();
    expect(button).not.toBeNull();

    flushSync(() => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;

      valueSetter?.call(input, 'signal');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    flushSync(() => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Signal Peak');
      expect(container.textContent).toContain('signal');
      expect(container.querySelector('.annual-home')).toBeNull();
    });

    root.unmount();
  });
});
