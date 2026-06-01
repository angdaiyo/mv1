import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type Hls from 'hls.js';
import { apiGet } from '../../lib/api/client';
import type { PlayItem } from '../../lib/types';

const COPY = {
  eyebrow: '\u64ad\u653e',
  loadingTitle: '\u6b63\u5728\u52a0\u8f7d\u64ad\u653e\u4fe1\u606f',
  parserWarning:
    '\u5f53\u524d\u7ebf\u8def\u8fd4\u56de\u7684\u662f\u89e3\u6790\u9875\u6216\u4e2d\u8f6c\u5730\u5740\uff0c\u4e0d\u662f\u6d4f\u89c8\u5668\u53ef\u76f4\u63a5\u64ad\u653e\u7684\u5a92\u4f53\u6d41\u3002\u5efa\u8bae\u8fd4\u56de\u8be6\u60c5\u9875\u5207\u6362\u5230 `ffm3u8` \u8fd9\u7c7b\u53ef\u76f4\u8fde\u7ebf\u8def\u540e\u518d\u64ad\u653e\u6216\u6295\u5c4f\u3002',
} as const;

export function PlayerPage() {
  const { sourceId = '', vodId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const episodeId = searchParams.get('episodeId') ?? '';
  const episodeNumber = searchParams.get('ep') ?? '';
  const lineNumber = searchParams.get('line') ?? '';
  const routeKey = `${sourceId}:${vodId}:${episodeId}:${lineNumber}:${episodeNumber}`;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playState, setPlayState] = useState<{
    routeKey: string;
    play: PlayItem | null;
    error: string | null;
  }>({
    routeKey: '',
    play: null,
    error: null,
  });
  const play = playState.routeKey === routeKey ? playState.play : null;
  const error = playState.routeKey === routeKey ? playState.error : null;
  const heading = play?.title
    ? `${play.title}${play.episodeName && play.episodeName !== play.title ? ` - ${play.episodeName}` : ''}`
    : play?.episodeName ?? COPY.loadingTitle;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !play?.url || play.direct === false) {
      return;
    }

    let hls: Hls | null = null;
    let cancelled = false;

    const attachSource = async () => {
      if (play.url.endsWith('.m3u8')) {
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = play.url;
          return;
        }

        const { default: Hls } = await import('hls.js');
        if (cancelled) {
          return;
        }

        if (Hls.isSupported()) {
          hls = new Hls();
          hls.loadSource(play.url);
          hls.attachMedia(video);
        }

        return;
      }

      video.src = play.url;
    };

    void attachSource();

    return () => {
      cancelled = true;
      if (hls) {
        hls.destroy();
      }
      video.removeAttribute('src');
      if (typeof navigator === 'undefined' || !/jsdom/i.test(navigator.userAgent)) {
        try {
          video.load();
        } catch {
          // Ignore browser-specific media teardown failures.
        }
      }
    };
  }, [play?.url]);

  useEffect(() => {
    let alive = true;

    setPlayState({
      routeKey,
      play: null,
      error: null,
    });

    async function loadPlay() {
      try {
        const payload = await apiGet<{ ok: true; item: PlayItem }>(
          `/api/play?sourceId=${encodeURIComponent(sourceId)}&vodId=${encodeURIComponent(vodId)}${
            episodeId
              ? `&episodeId=${encodeURIComponent(episodeId)}`
              : `&ep=${encodeURIComponent(episodeNumber)}&line=${encodeURIComponent(lineNumber)}`
          }`,
        );

        if (alive) {
          setPlayState({
            routeKey,
            play: payload.item,
            error: null,
          });
        }
      } catch (err) {
        if (alive) {
          setPlayState({
            routeKey,
            play: null,
            error: err instanceof Error ? err.message : 'Play load failed.',
          });
        }
      }
    }

    void loadPlay();

    return () => {
      alive = false;
    };
  }, [routeKey, sourceId, vodId, episodeId, episodeNumber, lineNumber]);

  return (
    <section className="app-shell__page player-page">
      <div className="player-page__hero">
        <p className="app-shell__eyebrow">{COPY.eyebrow}</p>
        <h1 className="app-shell__title">{heading}</h1>
        {error ? <p className="app-shell__lede">{error}</p> : null}
      </div>

      {!error && !play ? (
        <div className="player-page__loading" role="status" aria-live="polite">
          <span className="player-page__loading-dot" aria-hidden="true" />
          <span>{COPY.loadingTitle}</span>
        </div>
      ) : null}

      {!error && play ? (
        <div className="player-page__details">
          {play.direct ? (
            <video ref={videoRef} className="player-page__video" controls playsInline preload="metadata" />
          ) : (
            <div className="player-page__warning">{COPY.parserWarning}</div>
          )}
        </div>
      ) : null}
    </section>
  );
}
