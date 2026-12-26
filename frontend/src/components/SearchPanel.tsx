import { type FormEvent, useState } from 'react';
import { formatDate } from '../lib/time';
import type { SearchMatch, SearchResponse } from '../lib/types';
import { validSearchMatch } from '../lib/workspaceValidators';
import type { ConsoleController } from '../state/useConsoleState';

export function SearchPanel({ ctrl }: { ctrl: ConsoleController }) {
  const disabled = ctrl.busy || !ctrl.trustedOrigin;
  const [matches, setMatches] = useState<SearchMatch[] | null>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = String(form.get('query') ?? '').trim();
    const limit = Number(form.get('limit') ?? 5);
    const semantic = form.get('semantic') === 'on';
    if (!query || query.length > 256) {
      ctrl.notice('Enter a search query between 1 and 256 characters.', true);
      return;
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
      ctrl.notice('Result limit must be between 1 and 10.', true);
      return;
    }
    void ctrl.action(async () => {
      const response = await ctrl.api<SearchResponse>(
        'context/search',
        { query, limit, semantic },
        false,
        (res) =>
          Boolean(res) &&
          typeof res === 'object' &&
          Array.isArray((res as SearchResponse).matches) &&
          (res as SearchResponse).matches.every(validSearchMatch),
        200,
        {
          handle403: (detail) =>
            detail === 'Semantic context search is disabled.'
              ? 'Semantic search is disabled on this workspace. Turn it off to run keyword search.'
              : undefined,
        },
      );
      setMatches(response.matches);
      return response.matches.length
        ? `Found ${response.matches.length} matching note${response.matches.length === 1 ? '' : 's'}.`
        : 'No matching notes found.';
    });
  };

  return (
    <section className="panel" aria-labelledby="search-heading">
      <h2 id="search-heading">Search notes</h2>
      <p>Find matching excerpts across your saved notes without starting a chat turn.</p>
      <form className="subcard" onSubmit={onSubmit}>
        <label htmlFor="search-query">Query</label>
        <input
          id="search-query"
          name="query"
          maxLength={256}
          placeholder="Search terms…"
          required
          disabled={disabled}
        />
        <div className="settings">
          <div>
            <label htmlFor="search-limit">Max results</label>
            <input
              id="search-limit"
              name="limit"
              type="number"
              min={1}
              max={10}
              defaultValue={5}
              required
              disabled={disabled}
            />
          </div>
          <div className="checkbox-slot">
            <label className="check-row" htmlFor="search-semantic">
              <input id="search-semantic" name="semantic" type="checkbox" disabled={disabled} />
              Include semantic search
            </label>
          </div>
        </div>
        <div className="row">
          <button type="submit" className="primary" disabled={disabled}>
            Search
          </button>
        </div>
      </form>
      {matches &&
        (!matches.length ? (
          <p>No note excerpts matched that query.</p>
        ) : (
          <ul className="data-list" aria-label="Search results">
            {matches.map((match) => (
              <li key={match.note_id} className="data-item">
                <div className="between">
                  <strong>{match.title}</strong>
                  <span className="badge">
                    {match.source} · {Math.round(match.score * 100)}%
                  </span>
                </div>
                <p className="excerpt">{match.excerpt}</p>
                <small>
                  Note #{match.note_id} · {formatDate(match.created_at)}
                </small>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
