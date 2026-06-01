import React, { useEffect, useRef, useState } from 'react';
import { apiGet } from '../../lib/api/client';
import type { AdminSource, SourceTestResult } from '../../lib/types';

type SourceDraft = Omit<AdminSource, 'id'>;

const emptySourceDraft: SourceDraft = {
  name: '',
  base_url: '',
  api_type: 'maccms_vod_json',
  search_path: '',
  detail_path: '',
  rank_path: '',
  is_enabled: 1,
  priority: 100,
  timeout_ms: 5000,
  headers_json: '{}',
};

function buildAuthHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

function toDraft(source: AdminSource | null): SourceDraft {
  if (!source) {
    return { ...emptySourceDraft };
  }

  return {
    name: source.name,
    base_url: source.base_url,
    api_type: source.api_type,
    search_path: source.search_path,
    detail_path: source.detail_path,
    rank_path: source.rank_path,
    is_enabled: source.is_enabled,
    priority: source.priority,
    timeout_ms: source.timeout_ms,
    headers_json: source.headers_json,
  };
}

function parseHeadersJson(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '{}';
  }

  try {
    return JSON.stringify(JSON.parse(trimmed));
  } catch {
    return trimmed;
  }
}

export function AdminPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingSourceId, setTogglingSourceId] = useState<number | null>(null);
  const [testingSourceId, setTestingSourceId] = useState<number | null>(null);
  const [testResults, setTestResults] = useState<Record<number, SourceTestResult>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSourceId, setEditingSourceId] = useState<number | null>(null);
  const [draft, setDraft] = useState<SourceDraft>({ ...emptySourceDraft });
  const loadRequestRef = useRef(0);

  useEffect(() => {
    if (!token) {
      return;
    }

    const requestId = ++loadRequestRef.current;
    setLoadingSources(true);
    setSourceError(null);

    apiGet<{ ok: true; sources: AdminSource[] }>('/api/admin/sources', {
      headers: buildAuthHeaders(token),
    })
      .then((payload) => {
        if (requestId === loadRequestRef.current) {
          setSources(payload.sources);
        }
      })
      .catch((error) => {
        if (requestId === loadRequestRef.current) {
          setSourceError(error instanceof Error ? error.message : 'Failed to load sources.');
        }
      })
      .finally(() => {
        if (requestId === loadRequestRef.current) {
          setLoadingSources(false);
        }
      });
  }, [token]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError(null);

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      if (!response.ok) {
        throw new Error(`Login failed: ${response.status}`);
      }

      const payload = (await response.json()) as { ok: true; token: string };
      setToken(payload.token);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Login failed.');
    }
  }

  function openCreateForm() {
    setEditingSourceId(null);
    setDraft({ ...emptySourceDraft });
    setEditorOpen(true);
  }

  function openEditForm(source: AdminSource) {
    setEditingSourceId(source.id);
    setDraft(toDraft(source));
    setEditorOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      return;
    }

    setSaving(true);
    setSourceError(null);

    const payload = {
      name: draft.name.trim(),
      base_url: draft.base_url.trim(),
      api_type: draft.api_type.trim(),
      search_path: draft.search_path.trim(),
      detail_path: draft.detail_path.trim(),
      rank_path: draft.rank_path.trim(),
      is_enabled: Number(draft.is_enabled) ? 1 : 0,
      priority: Number(draft.priority) || 0,
      timeout_ms: Number(draft.timeout_ms) || 0,
      headers_json: parseHeadersJson(draft.headers_json),
    };

    try {
      const response = await fetch(
        editingSourceId == null ? '/api/admin/sources' : `/api/admin/sources/${editingSourceId}`,
        {
          method: editingSourceId == null ? 'POST' : 'PATCH',
          headers: buildAuthHeaders(token),
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        throw new Error(`Save failed: ${response.status}`);
      }

      const result = (await response.json()) as { ok: true; source: AdminSource };
      setSources((current) => {
        if (editingSourceId == null) {
          return [result.source, ...current];
        }

        return current.map((source) => (source.id === result.source.id ? result.source : source));
      });
      setEditorOpen(false);
      setEditingSourceId(null);
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEnabled(source: AdminSource) {
    if (!token || togglingSourceId != null) {
      return;
    }

    setTogglingSourceId(source.id);
    setSourceError(null);

    try {
      const response = await fetch(`/api/admin/sources/${source.id}`, {
        method: 'PATCH',
        headers: buildAuthHeaders(token),
        body: JSON.stringify({
          is_enabled: source.is_enabled ? 0 : 1,
        }),
      });

      if (!response.ok) {
        throw new Error(`Save failed: ${response.status}`);
      }

      const result = (await response.json()) as { ok: true; source: AdminSource };
      setSources((current) => current.map((item) => (item.id === result.source.id ? result.source : item)));
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setTogglingSourceId(null);
    }
  }

  async function handleTestSource(source: AdminSource) {
    if (!token || testingSourceId != null) {
      return;
    }

    setTestingSourceId(source.id);
    setSourceError(null);

    try {
      const response = await fetch(`/api/admin/sources/${source.id}/test`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Test failed: ${response.status}`);
      }

      const result = (await response.json()) as { ok: true; result: SourceTestResult };
      setTestResults((current) => ({ ...current, [source.id]: result.result }));
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Source test failed.');
    } finally {
      setTestingSourceId(null);
    }
  }

  if (!token) {
    return (
      <section className="app-shell__page admin-page">
        <header className="admin-page__hero">
          <p className="app-shell__eyebrow">Admin</p>
          <h1 className="app-shell__title">Admin page</h1>
          <p className="app-shell__lede">Sign in to manage sources.</p>
        </header>

        <form className="admin-page__panel admin-page__panel--form" onSubmit={handleLogin}>
          <label className="admin-page__field">
            <span>Username</span>
            <input
              name="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="admin-page__field">
            <span>Password</span>
            <input
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          {loginError ? (
            <p role="alert" className="admin-page__error">
              {loginError}
            </p>
          ) : null}
          <button type="submit" className="search-page__submit">
            Sign in
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="app-shell__page admin-page">
      <header className="admin-page__hero">
        <p className="app-shell__eyebrow">Admin</p>
        <h1 className="app-shell__title">Admin page</h1>
        <p className="app-shell__lede">Manage source records directly from the browser.</p>
      </header>

      <div className="admin-page__toolbar">
        <button type="button" className="search-page__submit" onClick={openCreateForm}>
          New source
        </button>
      </div>

      {sourceError ? (
        <p role="alert" className="admin-page__error">
          {sourceError}
        </p>
      ) : null}

      <div className="admin-page__layout">
        <section className="admin-page__panel">
          <h2>Sources</h2>
          {loadingSources ? <p>Loading sources.</p> : null}
          {!loadingSources && sources.length === 0 ? <p>No sources yet.</p> : null}
          <div className="admin-page__list">
            {sources.map((source) => (
              <article key={source.id} className="admin-page__source">
                <div className="admin-page__source-main">
                  <h3>{source.name}</h3>
                  <p>{source.base_url}</p>
                  <p>
                    {source.api_type} - Priority {source.priority} - Timeout {source.timeout_ms}ms
                  </p>
                  <p>{source.is_enabled ? 'Enabled' : 'Disabled'}</p>
                  {testResults[source.id] ? (
                    <p>
                      Test: {testResults[source.id]?.status === 'ok' ? `HTTP ${testResults[source.id]?.httpStatus}` : 'Failed'}
                    </p>
                  ) : null}
                </div>
                <div className="admin-page__source-actions">
                  <button type="button" className="search-page__chip" onClick={() => openEditForm(source)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="search-page__chip"
                    onClick={() => handleToggleEnabled(source)}
                    disabled={togglingSourceId === source.id}
                  >
                    {source.is_enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="search-page__chip"
                    onClick={() => handleTestSource(source)}
                    disabled={testingSourceId === source.id}
                  >
                    {testingSourceId === source.id ? 'Testing...' : 'Test source'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {editorOpen ? (
          <form className="admin-page__panel admin-page__panel--form" onSubmit={handleSave}>
            <h2>{editingSourceId == null ? 'Create source' : 'Edit source'}</h2>
            <label className="admin-page__field">
              <span>Name</span>
              <input
                name="name"
                value={draft.name}
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              />
            </label>
            <label className="admin-page__field">
              <span>Base URL</span>
              <input
                name="base_url"
                value={draft.base_url}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, base_url: event.target.value }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>API type</span>
              <input
                name="api_type"
                value={draft.api_type}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, api_type: event.target.value }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>Search path</span>
              <input
                name="search_path"
                value={draft.search_path}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, search_path: event.target.value }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>Detail path</span>
              <input
                name="detail_path"
                value={draft.detail_path}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, detail_path: event.target.value }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>Rank path</span>
              <input
                name="rank_path"
                value={draft.rank_path}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, rank_path: event.target.value }))
                }
              />
            </label>
            <label className="admin-page__field admin-page__field--checkbox">
              <input
                name="is_enabled"
                type="checkbox"
                checked={draft.is_enabled === 1}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, is_enabled: event.target.checked ? 1 : 0 }))
                }
              />
              <span>Enabled</span>
            </label>
            <label className="admin-page__field">
              <span>Priority</span>
              <input
                name="priority"
                type="number"
                value={draft.priority}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, priority: Number(event.target.value) }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>Timeout ms</span>
              <input
                name="timeout_ms"
                type="number"
                value={draft.timeout_ms}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, timeout_ms: Number(event.target.value) }))
                }
              />
            </label>
            <label className="admin-page__field">
              <span>Headers JSON</span>
              <textarea
                name="headers_json"
                rows={4}
                value={draft.headers_json}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, headers_json: event.target.value }))
                }
              />
            </label>
            <div className="admin-page__actions">
              <button type="submit" className="search-page__submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save source'}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </section>
  );
}
