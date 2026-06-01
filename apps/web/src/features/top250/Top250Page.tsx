import React from 'react';
import { apiGet } from '../../lib/api/client';
import type { Top250Detail, Top250DetailPayload, Top250Item, Top250MediaItem, Top250Payload } from '../../lib/types';

const COPY = {
  eyebrow: 'DOUBAN TOP 250',
  stageNote: '夜色里翻开的电影簿',
  loading: '正在翻页...',
  unavailable: '这一页暂时没有被翻开。',
  updatedPrefix: '更新于',
  totalSuffix: '部影片',
  viewDouban: '查看豆瓣词条',
  ratingLabel: '豆瓣评分',
  synopsis: '梗概',
  cast: '主演',
  directors: '导演',
  aliases: '别名',
  comments: '短评摘录',
} as const;

const MEDIA_AUTOPLAY_MS = 7000;
const TOP250_CACHE_KEY = 'video-site:top250:v1';
const TOP250_DETAIL_CACHE_KEY = 'video-site:top250-details:v1';
const TOP250_CACHE_MAX_AGE = 1000 * 60 * 60 * 24;

interface Top250Snapshot {
  generatedAt?: string;
  payload: Top250Payload;
  details?: Record<string, Top250Detail>;
}

function readJsonStorage<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode or full quota; the page should still work.
  }
}

function snapshotIsFresh(generatedAt: string | undefined): boolean {
  if (!generatedAt) {
    return false;
  }

  const time = new Date(generatedAt).getTime();
  return Number.isFinite(time) && Date.now() - time < TOP250_CACHE_MAX_AGE;
}

function compactNumber(value: number): string {
  if (value >= 10000) {
    return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)}万`;
  }

  return String(value);
}

function formatUpdatedAt(value: string | null): string {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function buildDetailMeta(detail: Top250Detail): string[] {
  return [
    detail.year,
    detail.countries.join(' / '),
    detail.genres.join(' / '),
    detail.durations[0] ?? '',
  ].filter(Boolean);
}

function buildListMeta(item: Top250Item, detail: Top250Detail | null): string[] {
  return [
    detail?.year || item.year,
    detail?.countries[0] ?? '',
    detail?.genres.slice(0, 2).join(' / ') ?? '',
    detail?.durations[0] ?? '',
  ].filter(Boolean);
}

function buildListCredit(detail: Top250Detail | null): string {
  if (!detail) {
    return '';
  }

  const directors = detail.directors.slice(0, 2).join(' / ');
  const actors = detail.actors.slice(0, 3).map((actor) => actor.name).join(' / ');
  return [directors ? `${COPY.directors}: ${directors}` : '', actors ? `${COPY.cast}: ${actors}` : ''].filter(Boolean).join(' · ');
}

function buildMediaItems(item: Top250Item, detail: Top250Detail | null): Top250MediaItem[] {
  const detailMedia = detail?.mediaItems ?? [];
  if (detailMedia.length > 0) {
    return [...detailMedia].sort((left, right) => {
      const leftIsPhoto = left.type === 'photo' ? 0 : 1;
      const rightIsPhoto = right.type === 'photo' ? 0 : 1;
      return leftIsPhoto - rightIsPhoto;
    });
  }

  return item.poster
    ? [
        {
          id: `poster-${item.doubanId}`,
          type: 'photo',
          label: '剧照',
          title: item.title,
          cover: item.poster,
          videoUrl: null,
          doubanUrl: item.doubanUrl,
          runtime: null,
        },
      ]
    : [];
}

function pickAmbientPosters(items: Top250Item[], selectedId: string | null): Top250Item[] {
  const selectedIndex = Math.max(items.findIndex((item) => item.doubanId === selectedId), 0);
  return items.slice(Math.max(0, selectedIndex - 1), Math.max(0, selectedIndex - 1) + 4);
}

export function Top250Page() {
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [payload, setPayload] = React.useState<Top250Payload | null>(null);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detailById, setDetailById] = React.useState<Record<string, Top250Detail>>({});
  const [detailLoadingId, setDetailLoadingId] = React.useState<string | null>(null);

  const items = payload?.items ?? [];
  const selectedItem = items.find((item) => item.doubanId === selectedId) ?? items[0] ?? null;
  const selectedDetail = selectedItem ? detailById[selectedItem.doubanId] ?? null : null;
  const ambientPosters = pickAmbientPosters(items, selectedItem?.doubanId ?? null);
  const mediaItems = selectedItem ? buildMediaItems(selectedItem, selectedDetail) : [];
  const [activeMediaIndex, setActiveMediaIndex] = React.useState(0);
  const [mediaPlaybackLocked, setMediaPlaybackLocked] = React.useState(false);
  const activeMedia = mediaItems[activeMediaIndex] ?? mediaItems[0] ?? null;
  const activeMediaId = activeMedia?.id ?? selectedItem?.doubanId ?? 'none';

  React.useEffect(() => {
    setActiveMediaIndex(0);
    setMediaPlaybackLocked(false);
  }, [selectedItem?.doubanId]);

  React.useEffect(() => {
    if (mediaItems.length <= 1 || mediaPlaybackLocked) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveMediaIndex((current) => (current + 1) % mediaItems.length);
    }, MEDIA_AUTOPLAY_MS);

    return () => window.clearInterval(timer);
  }, [mediaItems.length, mediaPlaybackLocked, selectedItem?.doubanId]);

  React.useEffect(() => {
    let active = true;
    let hydrated = false;

    const applySnapshot = (snapshot: Top250Snapshot): void => {
      const firstDoubanId = snapshot.payload.items[0]?.doubanId ?? null;
      hydrated = true;
      setPayload(snapshot.payload);
      setSelectedId((current) => current ?? firstDoubanId);
      if (snapshot.details) {
        setDetailById((current) => ({
          ...snapshot.details,
          ...current,
        }));
      }
      setStatus('ready');
    };

    const cachedSnapshot = readJsonStorage<Top250Snapshot>(TOP250_CACHE_KEY);
    const cachedDetails = readJsonStorage<Record<string, Top250Detail>>(TOP250_DETAIL_CACHE_KEY);

    if (cachedSnapshot && snapshotIsFresh(cachedSnapshot.generatedAt)) {
      applySnapshot({
        ...cachedSnapshot,
        details: {
          ...(cachedSnapshot.details ?? {}),
          ...(cachedDetails ?? {}),
        },
      });
    }

    void fetch('/top250-snapshot.json', {
      cache: 'force-cache',
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Snapshot failed: ${response.status}`);
        }
        return response.json() as Promise<Top250Snapshot>;
      })
      .then((snapshot) => {
        if (!active || hydrated) {
          return;
        }
        applySnapshot({
          ...snapshot,
          details: {
            ...(snapshot.details ?? {}),
            ...(cachedDetails ?? {}),
          },
        });
      })
      .catch(() => undefined);

    void apiGet<Top250Payload>('/api/top250')
      .then((response) => {
        if (!active) {
          return;
        }

        const snapshot: Top250Snapshot = {
          generatedAt: new Date().toISOString(),
          payload: response,
        };
        applySnapshot(snapshot);
        writeJsonStorage(TOP250_CACHE_KEY, snapshot);
      })
      .catch(() => {
        if (active && !hydrated) {
          setStatus('error');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!selectedId || detailById[selectedId]) {
      return;
    }

    let active = true;
    setDetailLoadingId(selectedId);

    void apiGet<Top250DetailPayload>(`/api/top250/${selectedId}`)
      .then((response) => {
        if (!active) {
          return;
        }

        setDetailById((current) => ({
          ...current,
          [selectedId]: response.item,
        }));
        const cachedDetails = readJsonStorage<Record<string, Top250Detail>>(TOP250_DETAIL_CACHE_KEY) ?? {};
        writeJsonStorage(TOP250_DETAIL_CACHE_KEY, {
          ...cachedDetails,
          [selectedId]: response.item,
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          setDetailLoadingId((current) => (current === selectedId ? null : current));
        }
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  React.useEffect(() => {
    if (items.length === 0) {
      return;
    }

    const anchorId = selectedId ?? items[0]?.doubanId ?? null;
    if (!anchorId) {
      return;
    }

    const currentIndex = Math.max(items.findIndex((item) => item.doubanId === anchorId), 0);
    const candidates = items
      .slice(currentIndex + 1, currentIndex + 3)
      .map((item) => item.doubanId)
      .filter((doubanId) => !detailById[doubanId] && doubanId !== detailLoadingId);

    if (candidates.length === 0) {
      return;
    }

    let active = true;

    void Promise.all(
      candidates.map(async (doubanId) => {
        const response = await apiGet<Top250DetailPayload>(`/api/top250/${doubanId}`);
        return { doubanId, item: response.item };
      }),
    )
      .then((results) => {
        if (!active) {
          return;
        }

        setDetailById((current) => {
          const next = { ...current };
          for (const result of results) {
            next[result.doubanId] = result.item;
          }
          const cachedDetails = readJsonStorage<Record<string, Top250Detail>>(TOP250_DETAIL_CACHE_KEY) ?? {};
          writeJsonStorage(TOP250_DETAIL_CACHE_KEY, {
            ...cachedDetails,
            ...Object.fromEntries(results.map((result) => [result.doubanId, result.item])),
          });
          return next;
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [detailById, detailLoadingId, items, selectedId]);

  function focusPanelIfNeeded() {
    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    const rect = panel.getBoundingClientRect();
    const panelIsOutOfView = rect.bottom < 220 || rect.top > window.innerHeight * 0.35;
    if (panelIsOutOfView) {
      panel.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }

  if (status === 'loading') {
    return (
      <section className="top250-page app-shell__page top250-page--loading">
        <div className="top250-loading">
          <p className="top250-loading__eyebrow">{COPY.eyebrow}</p>
          <h1>豆瓣电影 Top250</h1>
          <p>{COPY.loading}</p>
        </div>
      </section>
    );
  }

  if (status === 'error' || !payload || !selectedItem) {
    return (
      <section className="top250-page app-shell__page top250-page--loading">
        <div className="top250-loading">
          <p className="top250-loading__eyebrow">{COPY.eyebrow}</p>
          <h1>豆瓣电影 Top250</h1>
          <p>{COPY.unavailable}</p>
        </div>
      </section>
    );
  }

  return (
    <section
      className="top250-page app-shell__page"
      style={
        {
          '--top250-accent': payload.heroColor ?? '#c89a4b',
          '--top250-cover': payload.headerBackground ? `url("${payload.headerBackground}")` : 'none',
        } as React.CSSProperties
      }
    >
      <div className="top250-layout">
        <section className="top250-left">
          <header className="top250-stage">
            <div className="top250-stage__ambient" aria-hidden="true">
              {ambientPosters.map((item, index) => (
                <span
                  key={item.doubanId}
                  className={`top250-stage__poster top250-stage__poster--${index + 1}`}
                  style={{ backgroundImage: item.poster ? `url("${item.poster}")` : undefined }}
                />
              ))}
            </div>

            <div className="top250-stage__ledger">
              <p className="top250-stage__eyebrow">{COPY.eyebrow}</p>
              <h1>{payload.title}</h1>
              <p className="top250-stage__note">{COPY.stageNote}</p>
              <p className="top250-stage__lede">
                这不是一份冷静的算法名单，而是一册被反复观看、反复误读、又反复爱上的电影目录。
              </p>
              <div className="top250-stage__facts">
                <span>{payload.total} {COPY.totalSuffix}</span>
                <span>{COPY.updatedPrefix} {formatUpdatedAt(payload.updatedAt)}</span>
              </div>
            </div>
          </header>

          <section className="top250-curation__rail">
            <div className="top250-index" role="list">
              {items.map((item) => {
                const detail = detailById[item.doubanId] ?? null;
                const meta = buildListMeta(item, detail);
                const credit = buildListCredit(detail);

                return (
                  <article
                    key={item.doubanId}
                    className={`top250-index__item${selectedItem.doubanId === item.doubanId ? ' is-selected' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedId(item.doubanId);
                      focusPanelIfNeeded();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedId(item.doubanId);
                        focusPanelIfNeeded();
                      }
                    }}
                  >
                    <span className="top250-index__rank">{String(item.rank).padStart(3, '0')}</span>
                    <span className="top250-index__thumb">
                      {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : null}
                    </span>
                    <div className="top250-index__body">
                      <h3>
                        <a
                          className="top250-index__title-link"
                          href={`/?q=${encodeURIComponent(item.title)}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {item.title}
                        </a>
                      </h3>
                      <div className="top250-index__meta">
                        {meta.map((metaItem) => (
                          <span key={metaItem}>{metaItem}</span>
                        ))}
                      </div>
                      <p>{item.summary}</p>
                      {detail?.intro ? <p className="top250-index__intro">{detail.intro}</p> : null}
                      {credit ? <p className="top250-index__credits">{credit}</p> : null}
                      <div className="top250-index__rating">
                        <span>{COPY.ratingLabel}</span>
                        <strong>{detail?.rating ?? item.rating ?? '--'}</strong>
                        <span>{compactNumber(detail?.ratingCount ?? item.ratingCount)} 人评分</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </section>

        <section className="top250-right" ref={panelRef}>
          <article className="top250-stage__feature top250-stage__feature--floating">
            <div className="top250-stage__feature-rank">{String(selectedItem.rank).padStart(3, '0')}</div>
            <div className="top250-stage__feature-copy">
              <p className="top250-stage__chapter">Chapter {String(selectedItem.rank).padStart(2, '0')}</p>
              <h2>{selectedItem.title}</h2>
              <p className="top250-stage__feature-original">{selectedDetail?.originalTitle ?? ''}</p>
              <p className="top250-stage__feature-summary">
                {selectedItem.summary}
              </p>
              <div className="top250-stage__feature-rating">
                <span>{COPY.ratingLabel}</span>
                <strong>{selectedDetail?.rating ?? selectedItem.rating ?? '--'}</strong>
                <span>{compactNumber(selectedDetail?.ratingCount ?? selectedItem.ratingCount)} 人评分</span>
              </div>
            </div>
            <div className="top250-stage__feature-poster">
              {selectedItem.poster ? <img src={selectedItem.poster} alt="" /> : null}
            </div>
            <div className="top250-media">
              <div className="top250-media__viewport" aria-live="polite">
                {activeMedia?.videoUrl ? (
                  <video
                    key={activeMedia.id}
                    className="top250-media__video"
                    src={activeMedia.videoUrl}
                    poster={activeMedia.cover ?? selectedItem.poster ?? undefined}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    onPlay={() => setMediaPlaybackLocked(true)}
                    onEnded={() => {
                      setMediaPlaybackLocked(false);
                      setActiveMediaIndex((current) => (mediaItems.length > 1 ? (current + 1) % mediaItems.length : current));
                    }}
                  />
                ) : activeMedia?.cover ? (
                  <img src={activeMedia.cover} alt="" />
                ) : selectedItem.poster ? (
                  <img src={selectedItem.poster} alt="" />
                ) : null}
                <div key={`wipe-${activeMediaId}`} className="top250-media__wipe" aria-hidden="true" />
              </div>
              <div className="top250-media__strip" aria-label="豆瓣视频与图片自动轮播">
                {mediaItems.map((mediaItem, index) => (
                  <button
                    key={mediaItem.id}
                    type="button"
                    className={`top250-media__thumb${index === activeMediaIndex ? ' is-active' : ''}`}
                    aria-label={`切换到${mediaItem.label}：${mediaItem.title}`}
                    onClick={() => {
                      setMediaPlaybackLocked(false);
                      setActiveMediaIndex(index);
                    }}
                  >
                    {mediaItem.cover ? <img src={mediaItem.cover} alt="" loading="lazy" /> : null}
                    <span>{mediaItem.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <section className="top250-feature-comments" id="top250-comments" aria-label={COPY.comments}>
              <div className="top250-feature-comments__header">
                <h3>{COPY.comments}</h3>
                <span>{selectedDetail ? `${selectedDetail.shortComments.length} 则` : '载入中'}</span>
              </div>
              <div className="top250-feature-comments__list">
                {selectedDetail?.shortComments.length ? (
                  selectedDetail.shortComments.slice(0, 4).map((comment) => (
                    <article key={comment.id} className="top250-feature-comments__item">
                      <p>{comment.content}</p>
                      <footer>
                        <strong>{comment.author}</strong>
                        <span>{[comment.rating, `${comment.votes} 赞`].filter(Boolean).join(' · ')}</span>
                      </footer>
                    </article>
                  ))
                ) : (
                  <p className="top250-feature-comments__empty">
                    {selectedDetail ? '豆瓣暂未返回可展示的短评摘录。' : '正在翻开短评页...'}
                  </p>
                )}
              </div>
            </section>
          </article>
        </section>
      </div>
    </section>
  );
}


