import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiGet } from '../../lib/api/client';
import type { DetailItem } from '../../lib/types';

const COPY = {
  unknownYear: '\u5e74\u4efd\u672a\u77e5',
  unknownArea: '\u5730\u533a\u672a\u77e5',
  unknownType: '\u5206\u7c7b\u672a\u77e5',
  doubanRating: '\u8c46\u74e3\u8bc4\u5206',
  starring: '\u4e3b\u6f14',
  pending: '\u5f85\u8865\u5145',
  lineTabsLabel: '\u64ad\u653e\u7ebf\u8def',
  episodesSuffix: ' \u96c6',
  loadingTitle: '\u6b63\u5728\u52a0\u8f7d\u8be6\u60c5',
  loadingBody: '\u6b63\u5728\u8bfb\u53d6\u7247\u6e90\u3001\u5267\u96c6\u548c\u8c46\u74e3\u4fe1\u606f\u3002',
  episodePrefix: '\u7b2c ',
  episodeSuffix: ' \u96c6',
  doubanPrefix: '\u8c46\u74e3 ',
} as const;

export function DetailPage() {
  const { sourceId = '', vodId = '' } = useParams();
  const routeKey = `${sourceId}:${vodId}`;
  const [detailState, setDetailState] = useState<{
    routeKey: string;
    detail: DetailItem | null;
    error: string | null;
  }>({
    routeKey: '',
    detail: null,
    error: null,
  });
  const [activeLineIndex, setActiveLineIndex] = useState(0);

  const detail = detailState.routeKey === routeKey ? detailState.detail : null;
  const error = detailState.routeKey === routeKey ? detailState.error : null;
  const visibleLines = detail?.lines.filter((line) => !/(feifan|非凡)/i.test(line.name)) ?? [];
  const activeLine = visibleLines[activeLineIndex] ?? null;

  useEffect(() => {
    let alive = true;

    setDetailState({
      routeKey,
      detail: null,
      error: null,
    });

    async function loadDetail() {
      try {
        const payload = await apiGet<{ ok: true; item: DetailItem }>(
          `/api/detail?sourceId=${encodeURIComponent(sourceId)}&vodId=${encodeURIComponent(vodId)}`,
        );

        if (alive) {
          setDetailState({
            routeKey,
            detail: payload.item,
            error: null,
          });
          setActiveLineIndex(0);
        }
      } catch (err) {
        if (alive) {
          setDetailState({
            routeKey,
            detail: null,
            error: err instanceof Error ? err.message : 'Detail load failed.',
          });
        }
      }
    }

    void loadDetail();

    return () => {
      alive = false;
    };
  }, [routeKey, sourceId, vodId]);

  useEffect(() => {
    if (activeLineIndex > 0 && activeLineIndex >= visibleLines.length) {
      setActiveLineIndex(0);
    }
  }, [activeLineIndex, visibleLines.length]);

  return (
    <section className="app-shell__page detail-page">
      {detail ? (
        <>
          <div className="detail-page__hero">
            <div className="detail-page__poster">
              {detail.poster ? <img src={detail.poster} alt={detail.title} loading="lazy" /> : <span>{detail.title}</span>}
            </div>
            <div className="detail-page__summary">
              <h1 className="app-shell__title detail-page__title">{detail.title}</h1>
              <div className="detail-page__facts">
                <span>{detail.year ?? COPY.unknownYear}</span>
                <span>{detail.area ?? COPY.unknownArea}</span>
                <span>{detail.type ?? COPY.unknownType}</span>
              </div>
              <p className="app-shell__lede">{detail.summary}</p>
              <div className="detail-page__meta-grid">
                <div className="detail-page__meta-card">
                  <span className="detail-page__meta-label">{COPY.doubanRating}</span>
                  {detail.doubanUrl ? (
                    <a href={detail.doubanUrl} target="_blank" rel="noreferrer" className="detail-page__rating-link">
                      {`${COPY.doubanPrefix}${detail.rating ?? COPY.pending}`}
                    </a>
                  ) : (
                    <span className="detail-page__rating-link detail-page__rating-link--muted">
                      {`${COPY.doubanPrefix}${detail.rating ?? COPY.pending}`}
                    </span>
                  )}
                </div>
                {detail.actorItems && detail.actorItems.length > 0 ? (
                  <div className="detail-page__meta-card">
                    <span className="detail-page__meta-label">{COPY.starring}</span>
                    <div className="detail-page__actor-list">
                      {detail.actorItems.slice(0, 8).map((actor) => (
                        <a
                          key={actor.id}
                          className="detail-page__actor"
                          href={actor.doubanUrl ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <span className="detail-page__actor-avatar">
                            {actor.avatar ? (
                              <img src={actor.avatar} alt={actor.name} loading="lazy" />
                            ) : (
                              <span>{actor.name.slice(0, 1)}</span>
                            )}
                          </span>
                          <span className="detail-page__actor-name">{actor.name}</span>
                          {actor.role ? <span className="detail-page__actor-role">{actor.role}</span> : null}
                        </a>
                      ))}
                    </div>
                  </div>
                ) : detail.actors ? (
                  <div className="detail-page__meta-card">
                    <span className="detail-page__meta-label">{COPY.starring}</span>
                    <span>{detail.actors}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="detail-page__line-tabs" role="tablist" aria-label={COPY.lineTabsLabel}>
            {visibleLines.map((line, lineIndex) => (
              <button
                key={`${line.name}-${lineIndex}`}
                id={`line-tab-${lineIndex}`}
                type="button"
                role="tab"
                aria-selected={lineIndex === activeLineIndex}
                aria-controls={`line-panel-${lineIndex}`}
                className={`detail-page__line-tab${lineIndex === activeLineIndex ? ' is-active' : ''}`}
                onClick={() => setActiveLineIndex(lineIndex)}
              >
                <span className="detail-page__line-tab-name">{line.name}</span>
                <span className="detail-page__line-tab-count">{`${line.episodes.length}${COPY.episodesSuffix}`}</span>
              </button>
            ))}
          </div>

          {activeLine ? (
            <div className="detail-page__lines">
              <section
                key={`${activeLine.name}-${activeLineIndex}`}
                id={`line-panel-${activeLineIndex}`}
                role="tabpanel"
                aria-labelledby={`line-tab-${activeLineIndex}`}
                className="detail-page__line"
              >
                <div className="detail-page__line-header">
                  <div>
                    <h2 className="detail-page__line-title">{activeLine.name}</h2>
                  </div>
                  <span className="detail-page__line-count">{`${activeLine.episodes.length}${COPY.episodesSuffix}`}</span>
                </div>
                <div className="detail-page__episodes">
                  {activeLine.episodes.map((episode, episodeIndex) => (
                    <a
                      key={episode.episodeId}
                      className="detail-page__episode-link"
                      href={`/play/${encodeURIComponent(detail.sourceId)}/${encodeURIComponent(
                        detail.vodId,
                      )}?ep=${episodeIndex + 1}&line=${activeLineIndex + 1}`}
                    >
                      <span className="detail-page__episode-index">{String(episodeIndex + 1).padStart(2, '0')}</span>
                      <span>{episode.name || `${COPY.episodePrefix}${episodeIndex + 1}${COPY.episodeSuffix}`}</span>
                      <span className="detail-page__episode-line-tag">{activeLine.name}</span>
                    </a>
                  ))}
                </div>
              </section>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <h1 className="app-shell__title">{COPY.loadingTitle}</h1>
          {error ? <p className="app-shell__lede">{error}</p> : <p className="app-shell__lede">{COPY.loadingBody}</p>}
        </>
      )}
    </section>
  );
}
