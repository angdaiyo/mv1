import React from 'react';
import { Link } from 'react-router-dom';
import type { SearchItem } from '../../lib/types';

interface ResultCardProps {
  item: SearchItem;
}

function sanitizeSummary(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function isUsefulType(value: string | undefined): value is string {
  if (!value) {
    return false;
  }

  return !['movie', 'tv', 'show', 'video'].includes(value.trim().toLowerCase());
}

export function ResultCard({ item }: ResultCardProps) {
  const displayType = isUsefulType(item.type) ? item.type : '';
  const posterLabel = displayType || item.title || 'Item';
  const isRatingLink = Boolean(item.rating && item.doubanUrl);
  const detailHref = `/detail/${encodeURIComponent(item.sourceId)}/${encodeURIComponent(item.vodId)}`;
  const summary = sanitizeSummary(item.summary ?? '');
  const metaItems = [item.year, item.area, displayType].filter(Boolean);

  return (
    <article className="result-card">
      <Link className="result-card__poster-link" to={detailHref} aria-label={`Open details for ${item.title ?? 'this title'}`}>
        <div className="result-card__poster" aria-hidden="true">
          {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : <span>{posterLabel}</span>}
        </div>
      </Link>
      <div className="result-card__body">
        <div className="result-card__meta">
          {metaItems.map((metaItem) => (
            <span key={metaItem}>{metaItem}</span>
          ))}
        </div>
        <h3 className="result-card__title">
          <Link className="result-card__title-link" to={detailHref}>
            {item.title ?? 'Untitled'}
          </Link>
        </h3>
        {isRatingLink ? (
          <a className="result-card__rating" href={item.doubanUrl ?? undefined} target="_blank" rel="noreferrer">
            Douban {item.rating}
          </a>
        ) : (
          <span className="result-card__rating result-card__rating--muted">
            {item.rating ? `Douban ${item.rating}` : 'No rating available'}
          </span>
        )}
        <p className="result-card__summary">{summary}</p>
        <Link className="result-card__detail-link" to={detailHref}>
          查看详情
        </Link>
      </div>
    </article>
  );
}
