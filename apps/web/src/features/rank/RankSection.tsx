import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { apiGet } from '../../lib/api/client';
import type { SearchItem } from '../../lib/types';

interface RankSectionProps {
  title: string;
  category: 'movie' | 'tv' | 'animation';
  children?: ReactNode;
}

const COPY = {
  syncedPrefix: '\u5df2\u540c\u6b65 ',
  syncedSuffix: ' \u6761\u8c46\u74e3\u699c\u5355',
  unavailable: '\u699c\u5355\u6682\u65f6\u4e0d\u53ef\u7528',
  loading: '\u699c\u5355\u52a0\u8f7d\u4e2d',
  detail: '\u8fdb\u5165\u8be6\u60c5',
  doubanPrefix: '\u8c46\u74e3 ',
} as const;

export function RankSection({ title, category, children }: RankSectionProps) {
  const [items, setItems] = useState<SearchItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;

    async function loadRank() {
      try {
        const payload = await apiGet<{ items: SearchItem[] }>(`/api/rank?category=${category}&type=hot`);

        if (active) {
          setItems(payload.items);
          setStatus('ready');
        }
      } catch {
        if (active) {
          setStatus('error');
        }
      }
    }

    void loadRank();

    return () => {
      active = false;
    };
  }, [category]);

  return (
    <section className="rank-section">
      <div className="rank-section__header">
        <h2>{title}</h2>
        <p>
          {status === 'ready'
            ? `${COPY.syncedPrefix}${Math.min(items.length, 12)}${COPY.syncedSuffix}`
            : status === 'error'
              ? COPY.unavailable
              : COPY.loading}
        </p>
      </div>
      {children ? <div className="rank-section__content">{children}</div> : null}
      {items.length > 0 ? (
        <div className="rank-section__list">
          {items.slice(0, 12).map((item, index) => (
            <article key={`${item.sourceId}-${item.vodId}`} className="rank-card">
              <div className="rank-card__index" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div className="rank-card__poster" aria-hidden="true">
                {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : <span>{index + 1}</span>}
              </div>
              <div className="rank-card__body">
                <div className="result-card__meta">
                  <span>{item.year ?? ''}</span>
                  <span>{item.area ?? ''}</span>
                  <span>{item.type ?? ''}</span>
                </div>
                <h3 className="result-card__title">
                  <Link
                    className="result-card__title-link"
                    to={`/detail/${encodeURIComponent(item.sourceId)}/${encodeURIComponent(item.vodId)}`}
                  >
                    {item.title ?? 'Untitled'}
                  </Link>
                </h3>
                <p className="result-card__summary">{(item.summary ?? '').replace(/\s+/g, ' ').trim()}</p>
                <div className="rank-card__footer">
                  <span>{item.rating ? `${COPY.doubanPrefix}${item.rating}` : title}</span>
                  <Link
                    className="result-card__detail-link"
                    to={`/detail/${encodeURIComponent(item.sourceId)}/${encodeURIComponent(item.vodId)}`}
                  >
                    {COPY.detail}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
