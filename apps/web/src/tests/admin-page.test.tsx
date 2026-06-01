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

describe('admin page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('toggles a source directly from the list after login', async () => {
    const fetchMock = vi.fn(async (input, init) => {
      const requestUrl = new URL(String(input), 'https://example.com');

      if (requestUrl.pathname === '/api/admin/login') {
        return new Response(JSON.stringify({ ok: true, token: 'test-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (requestUrl.pathname === '/api/admin/sources' && (init?.method === undefined || init?.method === 'GET')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sources: [
              {
                id: 5,
                name: 'Existing source',
                base_url: 'https://old.example.com',
                api_type: 'maccms_vod_json',
                search_path: '/search',
                detail_path: '/detail',
                rank_path: '/rank',
                is_enabled: 1,
                priority: 10,
                timeout_ms: 5000,
                headers_json: '{}',
              },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      if (requestUrl.pathname === '/api/admin/sources/5' && init?.method === 'PATCH') {
        expect(init?.headers).toMatchObject({
          Authorization: 'Bearer test-token',
        });
        expect(JSON.parse(String(init.body))).toEqual({ is_enabled: 0 });

        return new Response(
          JSON.stringify({
            ok: true,
            source: {
              id: 5,
              name: 'Existing source',
              base_url: 'https://old.example.com',
              api_type: 'maccms_vod_json',
              search_path: '/search',
              detail_path: '/detail',
              rank_path: '/rank',
              is_enabled: 0,
              priority: 10,
              timeout_ms: 5000,
              headers_json: '{}',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      throw new Error(`Unexpected request: ${requestUrl.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/admin'],
    });
    const { container, root } = renderRouter(router);

    const fill = (name: string, value: string) => {
      const field = container.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLTextAreaElement;
      expect(field).not.toBeNull();

      flushSync(() => {
        const valueSetter = Object.getOwnPropertyDescriptor(
          field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
          'value',
        )?.set;
        valueSetter?.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    fill('username', 'admin');
    fill('password', 'secret');

    flushSync(() => {
      const submit = container.querySelector('button[type="submit"]') as HTMLButtonElement;
      submit?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Existing source');
    });

    const toggleButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Disable'),
    ) as HTMLButtonElement | undefined;
    expect(toggleButton).not.toBeUndefined();

    flushSync(() => {
      toggleButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Disabled');
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    root.unmount();
  });

  it('tests a source directly from the list after login', async () => {
    const fetchMock = vi.fn(async (input, init) => {
      const requestUrl = new URL(String(input), 'https://example.com');

      if (requestUrl.pathname === '/api/admin/login') {
        return new Response(JSON.stringify({ ok: true, token: 'test-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (requestUrl.pathname === '/api/admin/sources' && (init?.method === undefined || init?.method === 'GET')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sources: [
              {
                id: 5,
                name: 'Existing source',
                base_url: 'https://old.example.com',
                api_type: 'maccms_vod_json',
                search_path: '/search',
                detail_path: '/detail',
                rank_path: '/rank',
                is_enabled: 1,
                priority: 10,
                timeout_ms: 5000,
                headers_json: '{}',
              },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      if (requestUrl.pathname === '/api/admin/sources/5/test' && init?.method === 'POST') {
        expect(init?.headers).toMatchObject({
          Authorization: 'Bearer test-token',
        });

        return new Response(
          JSON.stringify({
            ok: true,
            result: {
              sourceId: 5,
              sourceName: 'Existing source',
              status: 'ok',
              httpStatus: 200,
              checkedUrl: 'https://old.example.com/search',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      throw new Error(`Unexpected request: ${requestUrl.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/admin'],
    });
    const { container, root } = renderRouter(router);

    const fill = (name: string, value: string) => {
      const field = container.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLTextAreaElement;
      expect(field).not.toBeNull();

      flushSync(() => {
        const valueSetter = Object.getOwnPropertyDescriptor(
          field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
          'value',
        )?.set;
        valueSetter?.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    fill('username', 'admin');
    fill('password', 'secret');

    flushSync(() => {
      const submit = container.querySelector('button[type="submit"]') as HTMLButtonElement;
      submit?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Existing source');
    });

    const testButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Test source'),
    ) as HTMLButtonElement | undefined;
    expect(testButton).not.toBeUndefined();

    flushSync(() => {
      testButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Test: HTTP 200');
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    root.unmount();
  });
});
