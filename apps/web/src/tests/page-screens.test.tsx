// @vitest-environment jsdom
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../app/router';

const NativeRequest = globalThis.Request;

class RequestCompat extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    const nextInit = init != null && 'signal' in init ? { ...init, signal: undefined } : init;
    super(input, nextInit);
  }
}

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

describe('page screens', () => {
  beforeAll(() => {
    vi.stubGlobal('Request', RequestCompat);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.body.innerHTML = '';
  });

  afterAll(() => {
    vi.stubGlobal('Request', NativeRequest);
  });

  it.each([
    {
      path: '/play/source-1/vod-1?episodeId=episode-1',
      heading: '正在加载播放信息',
    },
    {
      path: '/admin',
      heading: 'Admin page',
    },
    {
      path: '/top250',
      heading: '正在翻页...',
    },
  ])('resolves and renders the %s route', ({ path, heading }) => {
    const router = createMemoryRouter(routes, {
      initialEntries: [path],
    });
    const { container, root } = renderRouter(router);

    const location = new URL(path, 'https://example.com');
    expect(router.state.location.pathname).toBe(location.pathname);
    expect(router.state.location.search).toBe(location.search);
    expect(container.querySelector('section.app-shell__page')).not.toBeNull();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.textContent).toContain(heading);

    root.unmount();
  });

  it('loads and renders the detail payload for the route params', async () => {
    const fetchMock = vi.fn(async (input) => {
      const requestUrl = new URL(String(input), 'https://example.com');
      expect(requestUrl.pathname).toBe('/api/detail');
      expect(requestUrl.searchParams.get('sourceId')).toBe('12');
      expect(requestUrl.searchParams.get('vodId')).toBe('abc-123');

      return new Response(
        JSON.stringify({
          ok: true,
          item: {
            sourceId: 12,
            vodId: 'abc-123',
            title: 'Signal Peak',
            summary: 'A compact suspense series.',
            poster: 'https://img.example/poster.jpg',
            year: '2024',
            area: 'CN',
            type: 'Drama',
            rating: '8.9',
            doubanUrl: 'https://movie.douban.com/subject/1/',
            actorItems: [
              {
                id: 'actor-1',
                name: 'Actor One',
                role: '饰 主角',
                avatar: 'https://img.example/actor-1.jpg',
                doubanUrl: 'https://movie.douban.com/celebrity/1/',
              },
              {
                id: 'actor-2',
                name: 'Actor Two',
                avatar: 'https://img.example/actor-2.jpg',
                doubanUrl: 'https://movie.douban.com/celebrity/2/',
              },
            ],
            lines: [
              {
                name: 'Line A',
                sourceName: 'ffzy',
                episodes: [
                  {
                    name: 'Episode 1',
                    episodeId: 'episode-1',
                  },
                  {
                    name: 'Episode 2',
                    episodeId: 'episode-2',
                  },
                ],
              },
              {
                name: 'feifan',
                sourceName: 'ffzy',
                episodes: [
                  {
                    name: 'Episode 1',
                    episodeId: 'episode-1-feifan',
                  },
                ],
              },
            ],
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/detail/12/abc-123'],
    });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Signal Peak');
      expect(container.textContent).toContain('A compact suspense series.');
      expect(container.textContent).toContain('豆瓣 8.9');
      expect(container.textContent).not.toContain('采集源');
      expect(container.textContent).toContain('Actor One');
      expect(container.textContent).toContain('Actor Two');
      expect(container.textContent).toContain('Line A');
      expect(container.textContent).not.toContain('feifan');
      expect(container.textContent).toContain('Episode 1');
      expect(container.textContent).toContain('Episode 2');
      expect(container.textContent).toContain('本站内容多来源于公开网络资料，仅供个人学习与交流使用');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.detail-page__poster img')?.getAttribute('src')).toBe('https://img.example/poster.jpg');
    expect(container.querySelectorAll('.detail-page__actor')).toHaveLength(2);
    expect(container.querySelector('.detail-page__actor-avatar img')?.getAttribute('src')).toBe('https://img.example/actor-1.jpg');

    const lineTabs = container.querySelectorAll('.detail-page__line-tab');
    expect(lineTabs).toHaveLength(1);
    expect(lineTabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelectorAll('.detail-page__episodes a')).toHaveLength(2);

    root.unmount();
  });

  it('loads and renders the Top250 curation page and detail rail', async () => {
    const fetchMock = vi.fn(async (input) => {
      const requestUrl = new URL(String(input), 'https://example.com');

      if (requestUrl.pathname === '/api/top250') {
        return new Response(
          JSON.stringify({
            ok: true,
            title: '豆瓣电影 Top250',
            description: '根据“看过”人数、评分、评价等因素综合得出。',
            total: 250,
            updatedAt: '2026-05-25 09:10:42',
            heroColor: '#E1A01A',
            cover: 'https://img.example/cover.jpg',
            headerBackground: 'https://img.example/bg.jpg',
            headerForeground: 'https://img.example/fg.jpg',
            items: [
              {
                doubanId: '1292052',
                rank: 1,
                title: '肖申克的救赎',
                year: '1994',
                rating: '9.7',
                ratingCount: 3290982,
                summary: '希望让人自由。',
                poster: 'https://img.example/poster.jpg',
                doubanUrl: 'https://movie.douban.com/subject/1292052/',
                playable: true,
              },
              {
                doubanId: '1291546',
                rank: 2,
                title: '霸王别姬',
                year: '1993',
                rating: '9.6',
                ratingCount: 2428481,
                summary: '风华绝代。',
                poster: 'https://img.example/poster-2.jpg',
                doubanUrl: 'https://movie.douban.com/subject/1291546/',
                playable: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (requestUrl.pathname === '/api/top250/1292052') {
        return new Response(
          JSON.stringify({
            ok: true,
            item: {
              doubanId: '1292052',
              title: '肖申克的救赎',
              originalTitle: 'The Shawshank Redemption',
              year: '1994',
              rating: '9.7',
              ratingCount: 3290982,
              poster: 'https://img.example/poster.jpg',
              doubanUrl: 'https://movie.douban.com/subject/1292052/',
              intro: '一场谋杀案使银行家安迪蒙冤入狱。',
              countries: ['美国'],
              genres: ['剧情', '犯罪'],
              durations: ['142分钟'],
              pubdates: ['1994-09-10(多伦多电影节)'],
              aliases: ['月黑高飞'],
              commentCount: 649099,
              directors: ['弗兰克·德拉邦特'],
              actors: [
                {
                  id: 'actor-1',
                  name: '蒂姆·罗宾斯',
                  role: '饰 安迪',
                  avatar: 'https://img.example/actor.jpg',
                  doubanUrl: 'https://movie.douban.com/celebrity/1/',
                },
              ],
              shortComments: [
                {
                  id: 'comment-1',
                  author: '如果',
                  authorAvatar: 'https://img.example/user.jpg',
                  authorUrl: 'https://www.douban.com/people/1/',
                  rating: '5星',
                  content: '希望让你重获自由。',
                  createdAt: '2008-02-27 21:43:23',
                  votes: 25772,
                },
              ],
              mediaItems: [
                {
                  id: 'trailer-1',
                  type: 'trailer',
                  label: '预告片',
                  title: '预告片：25周年经典重映',
                  cover: 'https://img.example/trailer.jpg',
                  videoUrl: 'https://media.example/trailer.mp4',
                  doubanUrl: 'https://movie.douban.com/trailer/1/',
                  runtime: '01:30',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, { initialEntries: ['/top250'] });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('豆瓣电影 Top250');
      expect(container.textContent).toContain('这不是一份冷静的算法名单');
      expect(container.textContent).toContain('肖申克的救赎');
      expect(container.textContent).toContain('霸王别姬');
      expect(container.textContent).not.toContain('查看豆瓣词条');
      expect(container.textContent).toContain('一场谋杀案使银行家安迪蒙冤入狱。');
      expect(container.textContent).toContain('希望让你重获自由。');
      expect(container.textContent).toContain('预告片');
      expect(container.querySelectorAll('.top250-index__item')).toHaveLength(2);
      expect(container.querySelectorAll('.top250-index__thumb')).toHaveLength(2);
      expect(container.querySelector('.top250-index__title-link')?.getAttribute('href')).toBe('/?q=%E8%82%96%E7%94%B3%E5%85%8B%E7%9A%84%E6%95%91%E8%B5%8E');
      expect(window.localStorage.getItem('video-site:top250:v1')).not.toBeNull();
      expect(window.localStorage.getItem('mv1:top250:v1')).toBeNull();
    });

    root.unmount();
  });

  it('loads and renders the play payload for the route params', async () => {
    const fetchMock = vi.fn(async (input) => {
      const requestUrl = new URL(String(input), 'https://example.com');
      expect(requestUrl.pathname).toBe('/api/play');
      expect(requestUrl.searchParams.get('sourceId')).toBe('12');
      expect(requestUrl.searchParams.get('vodId')).toBe('abc-123');
      expect(requestUrl.searchParams.get('episodeId')).toBe('episode-1');

      return new Response(
        JSON.stringify({
          ok: true,
          item: {
            title: 'Signal Peak',
            episodeName: 'Episode 1',
            url: 'https://media.example.com/episode-1.m3u8',
            direct: true,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/play/12/abc-123?episodeId=episode-1'],
    });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Signal Peak - Episode 1');
      expect(container.textContent).not.toContain('投屏播放');
      expect(container.textContent).toContain('本站内容多来源于公开网络资料，仅供个人学习与交流使用');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    root.unmount();
  });

  it('keeps the player loading message on one compact row and renders direct playback without cast controls', async () => {
    const deferred: { resolve: ((value: Response) => void) | null } = { resolve: null };
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = (value: Response) => resolve(value);
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/play/12/abc-123?episodeId=episode-1'],
    });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.querySelector('.player-page__loading')).not.toBeNull();
      expect(container.textContent).toContain('正在加载播放信息');
    });

    const pendingResolve = deferred.resolve;
    if (pendingResolve) {
      pendingResolve(
        new Response(
          JSON.stringify({
          ok: true,
          item: {
            title: 'Signal Peak',
            episodeName: 'Episode 1',
            url: 'https://media.example.com/episode-1.m3u8',
            direct: true,
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        ),
      );
    }

    await vi.waitFor(() => {
      expect(container.querySelector('.player-page__loading')).toBeNull();
      expect(container.querySelector('.player-page__video')).not.toBeNull();
      expect(container.textContent).not.toContain('投屏播放');
    });

    root.unmount();
  });

  it('shows a non-direct playback warning for parse-page style sources', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          ok: true,
          item: {
            episodeName: 'Episode 2',
            url: 'https://example.com/player?id=123',
            direct: false,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/play/12/abc-123?episodeId=episode-2'],
    });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Episode 2');
      expect(container.textContent).toContain('当前线路返回的是解析页或中转地址');
    });

    root.unmount();
  });

  it('clears stale detail and error state when the route changes after a failed load', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            item: {
              sourceId: 34,
              vodId: 'xyz-789',
              title: 'Aftermath',
              summary: 'Recovered detail state.',
              lines: [
                {
                  name: 'Line B',
                  episodes: [
                    {
                      name: 'Episode 3',
                      episodeId: 'episode-3',
                    },
                  ],
                },
              ],
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const router = createMemoryRouter(routes, {
      initialEntries: ['/detail/12/abc-123'],
    });
    const { container, root } = renderRouter(router);

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Request failed: 500');
    });

    await router.navigate('/detail/34/xyz-789');

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Aftermath');
      expect(container.textContent).toContain('Recovered detail state.');
      expect(container.textContent).toContain('Episode 3');
    });

    expect(container.textContent).not.toContain('Request failed: 500');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    root.unmount();
  });
});
