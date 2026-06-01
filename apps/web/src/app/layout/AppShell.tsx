import React from 'react';
import type { JSX } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';

const DISCLAIMER =
  '本站内容多来源于公开网络资料，仅供个人学习与交流使用，若涉及权益问题请及时联系处理。';

const TITLE_QUOTES = [
  '希望是美好的，也许是人间至善。',
  '如果记忆是一个罐头，我希望它永远不会过期。',
  '人生和电影不同，人生辛苦多了。',
  '有些鸟儿是关不住的。',
  '每个人都会死，但不是每个人都真正活过。',
  '做你自己，因为别人都有人做了。',
];

export function AppShell(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchExpanded, setSearchExpanded] = React.useState(false);
  const [keyword, setKeyword] = React.useState('');
  const [portalRoot, setPortalRoot] = React.useState<HTMLElement | null>(null);
  const isTop250Page = location.pathname.startsWith('/top250');

  React.useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  React.useEffect(() => {
    document.title = TITLE_QUOTES[Math.floor(Math.random() * TITLE_QUOTES.length)];
  }, []);

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!searchExpanded && !keyword.trim()) {
      setSearchExpanded(true);
      return;
    }

    const trimmedKeyword = keyword.trim();
    if (!trimmedKeyword) {
      return;
    }

    navigate(`/?q=${encodeURIComponent(trimmedKeyword)}`);
  }

  const globalSearch = (
    <div className={`search-page__global-tools${isTop250Page ? ' search-page__global-tools--top250' : ''}`}>
      <form
        className={`search-page__searchbox search-page__searchbox--global${searchExpanded ? ' is-expanded' : ''}`}
        onSubmit={handleSearch}
        onMouseEnter={() => setSearchExpanded(true)}
        onMouseLeave={(event) => {
          if (!event.currentTarget.contains(document.activeElement)) {
            setSearchExpanded(false);
          }
        }}
        onFocus={() => setSearchExpanded(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setSearchExpanded(false);
          }
        }}
      >
        <input
          className="search-page__input"
          placeholder="输入片名、别名、年份"
          aria-label="Search content"
          tabIndex={searchExpanded ? 0 : -1}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <button
          type="submit"
          className="search-page__submit"
          aria-expanded={searchExpanded}
          aria-label="搜索"
        >
          <svg
            className="search-page__submit-icon"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle cx="11" cy="11" r="7.25" />
            <path d="m16.2 16.2 4.3 4.3" />
          </svg>
        </button>
      </form>
      <Link className="search-page__top250-link" to="/top250" aria-label="Open Top 250 page">
        Top250
      </Link>
    </div>
  );

  return (
    <>
      {portalRoot ? createPortal(globalSearch, portalRoot) : null}
      <div className="app-shell">
        <main className="app-shell__main">
          <Outlet />
        </main>
        <footer className="app-shell__footer">{DISCLAIMER}</footer>
      </div>
    </>
  );
}
