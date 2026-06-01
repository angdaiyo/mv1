import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ResultCard } from './ResultCard';
import { apiGet } from '../../lib/api/client';
import type { SearchItem } from '../../lib/types';
import { pickAnnualYear, type AnnualMusic } from './annualBoards';

const COPY = {
  inputPlaceholder: '输入片名、别名、年份',
  search: '搜索',
  searching: '搜索中...',
  loadingSources: '正在查询片源...',
  resultsSuffix: '的搜索结果',
  matching: '正在匹配结果...',
  noResults: '没有找到相关内容，请换个关键词。',
  annualSearchAction: '点击搜索片源',
  annualEyebrow: 'Douban Annual',
  music: '年度音乐',
} as const;

const FALLBACK_ANNUAL_MUSIC = {
  name: 'Take Care Of Them - Jay Wadley',
  url: '/media/annual-audio/2020.mp3',
} as const;

const STATIC_ANNUAL_MUSIC_BY_YEAR: Record<number, AnnualMusic> = {
  2025: {
    name: '隣に - 岩崎太整',
    url: '/media/annual-audio/2025.mp3',
  },
  2024: {
    name: "想象之光 - Anu's Song 2",
    url: '/media/annual-audio/2024.mp3',
  },
  2023: {
    name: "大島ミチル - Let's eat together",
    url: '/media/annual-audio/2023.mp3',
  },
  2022: {
    name: 'Annual atmosphere track',
    url: '/media/annual-audio/2022.mp3',
  },
  2021: {
    name: 'Meditation/Return to Earth - Trent Reznor & Atticus Ross',
    url: '/media/annual-audio/2021.mp3',
  },
  2020: {
    name: 'La Donna Romantica - Ennio Morricone',
    url: '/media/annual-audio/2020.mp3',
  },
  2019: {
    name: 'Annual atmosphere track',
    url: '/media/annual-audio/2019.mp3',
  },
  2018: {
    name: 'Annual atmosphere track',
    url: '/media/annual-audio/2018.mp3',
  },
  2017: {
    name: 'Annual atmosphere track',
    url: '/media/annual-audio/2017.mp3',
  },
};

function getAnnualItemKey(item: SearchItem): string {
  return String(item.doubanId ?? item.vodId ?? item.title ?? 'item');
}

function getAnnualSummary(item: SearchItem): string {
  return (item.summary ?? '').replace(/\s+/g, ' ').trim();
}

function buildSearchCandidates(item: SearchItem): string[] {
  const title = (item.title ?? '').trim();
  const candidates = [
    title,
    title.replace(/\s+第[一二三四五六七八九十\d]+季.*$/u, ''),
    title.replace(/\s+第一季.*$/u, ''),
    title.replace(/[：:].*$/u, ''),
    title.replace(/\s+.+$/u, ''),
  ]
    .map((candidate) => candidate.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return Array.from(new Set(candidates));
}

function buildAnnualDisplayTitle(year: number): string {
  return `豆瓣 ${year} 年度榜单`;
}

function buildAnnualDisplaySubtitle(year: number, shareTitle: string): string {
  const subtitle = shareTitle
    .replace(/^【?豆瓣\s*\d{4}\s*年度电影榜单】?\s*/u, '')
    .replace(/^豆瓣\s*\d{4}\s*年度电影榜单\s*/u, '')
    .replace(/^【?豆瓣\s*\d{4}\s*年度榜单】?\s*/u, '')
    .replace(/^豆瓣\s*\d{4}\s*年度榜单\s*/u, '')
    .replace(/^[|｜]\s*/u, '')
    .trim();

  if (subtitle && !/(冠名|万达|广告|赞助)/u.test(subtitle)) {
    return subtitle;
  }

  return '电影、剧集与年度精选片单';
}

type PickedAnnualYear = ReturnType<typeof pickAnnualYear>;

function buildAnnualHeroImages(annualYear: PickedAnnualYear): string[] {
  const topSectionItems = dedupeAnnualItems(annualYear.sections[0]?.items ?? []);
  const posters = topSectionItems.slice(0, 6).map((item) => item.poster);
  const movieImages = posters.filter((image): image is string => Boolean(image));
  const candidates = movieImages.length >= 3 ? movieImages : [
    ...movieImages,
    annualYear.cover,
  ].filter((image): image is string => Boolean(image));

  return Array.from(new Set(candidates)).slice(0, 6);
}

function dedupeAnnualItems<T extends SearchItem>(items: T[]): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const key = String(item.doubanId ?? item.title ?? item.vodId ?? '').trim();
    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function SearchPage() {
  const [keyword, setKeyword] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [annualYear] = useState(() => pickAnnualYear());
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [annualAudioPlaying, setAnnualAudioPlaying] = useState(false);
  const [searchParams] = useSearchParams();
  const queryParam = searchParams.get('q')?.trim() ?? '';
  const requestIdRef = useRef(0);
  const annualAudioRef = useRef<HTMLAudioElement | null>(null);
  const hasSearched = searchedKeyword.length > 0;
  const annualMusic = STATIC_ANNUAL_MUSIC_BY_YEAR[annualYear.year] ?? FALLBACK_ANNUAL_MUSIC;
  const annualDisplayTitle = buildAnnualDisplayTitle(annualYear.year);
  const annualDisplaySubtitle = buildAnnualDisplaySubtitle(annualYear.year, annualYear.shareTitle);
  const annualHeroImages = buildAnnualHeroImages(annualYear);
  const annualYearShort = String(annualYear.year).slice(-2);

  async function runSearch(rawKeyword: string, fallbackKeywords: string[] = []) {
    const requestId = ++requestIdRef.current;
    const candidates = Array.from(new Set([rawKeyword, ...fallbackKeywords].map((keyword) => keyword.trim()).filter(Boolean)));
    const trimmedKeyword = candidates[0] ?? '';

    if (!trimmedKeyword) {
      setSearchedKeyword('');
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    setSearchedKeyword(trimmedKeyword);
    setItems([]);

    try {
      let payload = await apiGet<{ items: SearchItem[] }>(`/api/search?q=${encodeURIComponent(trimmedKeyword)}`);
      let matchedKeyword = trimmedKeyword;

      for (const candidate of candidates.slice(1)) {
        if (payload.items.length > 0) {
          break;
        }

        payload = await apiGet<{ items: SearchItem[] }>(`/api/search?q=${encodeURIComponent(candidate)}`);
        matchedKeyword = candidate;
      }

      if (requestId === requestIdRef.current) {
        setSearchedKeyword(matchedKeyword);
        setItems(payload.items);
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(err instanceof Error ? err.message : 'Search failed.');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runSearch(keyword);
  }

  async function handleAnnualItemClick(item: SearchItem) {
    const candidates = buildSearchCandidates(item);
    const nextKeyword = candidates[0] ?? '';
    setKeyword(nextKeyword);
    await runSearch(nextKeyword, candidates.slice(1));
  }

  function toggleAnnualAudio() {
    const audio = annualAudioRef.current;
    if (!audio) {
      return;
    }

    if (audio.paused) {
      void audio.play().then(() => setAnnualAudioPlaying(true)).catch(() => undefined);
    } else {
      audio.pause();
      setAnnualAudioPlaying(false);
    }
  }

  React.useEffect(() => {
    if (!queryParam) {
      return;
    }

    setKeyword(queryParam);
    void runSearch(queryParam);
  }, [queryParam]);

  useEffect(() => {
    const audio = annualAudioRef.current;
    const isJsdom = window.navigator.userAgent.toLowerCase().includes('jsdom');
    if (!audio || hasSearched || isJsdom) {
      return;
    }

    audio.volume = 0.55;
    void audio.play().then(() => setAnnualAudioPlaying(true)).catch(() => undefined);
  }, [annualMusic.url, hasSearched]);

  return (
    <section className="search-page app-shell__page">
      <div aria-live="polite" className="search-page__status">
        {error ? <p role="alert">{error}</p> : null}
        {loading ? <p>{COPY.loadingSources}</p> : null}
      </div>

      {!hasSearched ? (
        <section
          className="annual-home"
          style={
            {
              '--annual-accent': annualYear.sections[0]?.accent ?? '#f6c453',
              '--annual-bg': annualYear.bgColor || '#050604',
            } as React.CSSProperties
          }
        >
          <section className="annual-home__hero">
            {annualHeroImages.length > 0 ? (
              <div className="annual-home__film" aria-hidden="true">
                {annualHeroImages.map((image, index) => (
                  <span
                    key={`${annualYear.year}-hero-${image}`}
                    className={`annual-home__film-frame annual-home__film-frame--${index + 1}`}
                    style={{ backgroundImage: `url("${image}")` }}
                  >
                    <span>{String(index + 1).padStart(2, '0')}</span>
                  </span>
                ))}
                <span className="annual-home__film-grain" />
              </div>
            ) : null}
            <div className="annual-home__hero-copy">
              <span className="annual-home__year-mark" aria-hidden="true">{`'${annualYearShort}`}</span>
              <p className="annual-home__eyebrow">{COPY.annualEyebrow}</p>
              <h1>{annualDisplayTitle}</h1>
              <p className="annual-home__lede">{annualDisplaySubtitle}</p>
            </div>
          </section>
          <div className="annual-home__shelves">
            {annualYear.sections.map((section) => (
              <section
                key={section.id}
                className="annual-shelf"
                style={{ '--annual-accent': section.accent } as React.CSSProperties}
              >
                <div className="annual-shelf__header">
                  <div>
                    <p className="annual-shelf__eyebrow">{COPY.annualEyebrow}</p>
                    <h2>{section.title}</h2>
                  </div>
                  {section.subtitle ? <p className="annual-shelf__summary">{section.subtitle}</p> : null}
                </div>
                <div className="annual-shelf__grid">
                  {dedupeAnnualItems(section.items).map((item, index) => (
                    <article
                      key={`${section.id}-${getAnnualItemKey(item)}-${index}`}
                      className="annual-compact-card"
                      onClick={() => void handleAnnualItemClick(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          void handleAnnualItemClick(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="annual-compact-card__poster" aria-hidden="true">
                        {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : <span>{String(index + 1).padStart(2, '0')}</span>}
                      </div>
                      <div className="annual-compact-card__body">
                        <div className="annual-compact-card__topline">
                          <span>{String(index + 1).padStart(2, '0')}</span>
                          <span>{item.rating ? `Douban ${item.rating}` : COPY.annualSearchAction}</span>
                        </div>
                        <h3>{item.title ?? 'Untitled'}</h3>
                        <div className="annual-compact-card__meta">
                          <span>{item.year ?? annualYear.year}</span>
                          <span>{item.area ?? ''}</span>
                          <span>{item.type ?? ''}</span>
                        </div>
                        <p>{getAnnualSummary(item)}</p>
                        <span className="annual-compact-card__action">{COPY.annualSearchAction}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : (
        <div className="search-page__results">
          <h2>{`“${searchedKeyword}”${COPY.resultsSuffix}`}</h2>
          {items.length > 0 ? (
            <div className="search-page__cards">
              {items.map((item) => (
                <ResultCard key={`${item.sourceId}-${item.vodId}`} item={item} />
              ))}
            </div>
          ) : (
            <p>{loading ? COPY.matching : COPY.noResults}</p>
          )}
        </div>
      )}

      <aside
        className={`annual-player${playerExpanded ? ' is-expanded' : ''}`}
        onMouseEnter={() => setPlayerExpanded(true)}
        onMouseLeave={() => setPlayerExpanded(false)}
        onFocus={() => setPlayerExpanded(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setPlayerExpanded(false);
          }
        }}
      >
        <button
          type="button"
          className="annual-player__anchor"
          aria-expanded={playerExpanded}
          aria-label={`${COPY.music} ${annualYear.year}`}
          onClick={() => {
            toggleAnnualAudio();
            setPlayerExpanded(true);
          }}
        >
          <span className="annual-player__year">{annualYear.year}</span>
          <span className="annual-player__groove" aria-hidden="true" />
        </button>
        <div className="annual-player__panel">
          <div className="annual-player__header">
            <span>ANNUAL BOARD</span>
            <strong>{COPY.music}</strong>
            <em>{annualYear.year}</em>
          </div>
          <div className="annual-player__track">
            <span>{annualMusic.name}</span>
            <small>Annual atmosphere track</small>
          </div>
          <audio
            ref={annualAudioRef}
            controls
            src={annualMusic.url}
            preload="metadata"
            onPlay={() => setAnnualAudioPlaying(true)}
            onPause={() => setAnnualAudioPlaying(false)}
            onEnded={() => setAnnualAudioPlaying(false)}
          />
        </div>
      </aside>
    </section>
  );
}
