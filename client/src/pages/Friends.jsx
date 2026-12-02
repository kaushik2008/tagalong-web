import { useEffect, useState } from 'react';
import FriendAction from '../components/FriendAction.jsx';
import Icon from '../components/Icon.jsx';
import { Avatar, Button, EmptyState, ErrorNote, ListRow, LoadState, PageHeader, Panel, RowAction } from '../components/ui.jsx';
import { api, qs } from '../lib/api.js';
import { plural } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';

const about = (person) => {
  if (person.week_count > 0) return `Going to ${plural(person.week_count, 'outing')} this week`;
  if (person.shared_group) return person.shared_group;
  if (person.mutual_count > 0) return plural(person.mutual_count, 'mutual friend');
  return person.year || 'Berkeley student';
};
const requestAbout = (person) => {
  if (person.mutual_count > 0) return plural(person.mutual_count, 'mutual friend');
  return person.shared_group || person.year || 'Berkeley student';
};

export default function Friends() {
  const { data, error, loading, reload } = useApi('/friends', { pollMs: 20000 });
  const [term, setTerm] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Search students by name as you type.
  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) { setResults(null); setSearching(false); return undefined; }
    setSearching(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(`/users/search${qs({ q })}`, { signal: controller.signal })
        .then((res) => { setResults(res.users); setSearching(false); })
        .catch((err) => { if (err.name !== 'AbortError') { setResults([]); setSearching(false); } });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term]);

  const run = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const friends = data?.friends || [];
  const incoming = data?.incoming || [];
  const sent = data?.sent || [];
  const isSearching = term.trim().length >= 2;

  return (
    <>
      <PageHeader title="Friends" subtitle={data ? `${plural(friends.length, 'friend')} · ${plural(incoming.length, 'request')}` : ' '}>
        <label className="flex w-full items-center gap-[10px] rounded-[10px] border border-line bg-surface px-[14px] py-[11px] focus-within:border-link sm:w-[360px]">
          <Icon name="search" />
          <span className="sr-only">Search Berkeley students</span>
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search Berkeley students"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-navy outline-none"
          />
        </label>
      </PageHeader>
      <ErrorNote>{actionError}</ErrorNote>
      <LoadState loading={loading} error={error} onRetry={reload} />

      {data ? (
        <div className="flex flex-col items-start gap-8 xl:flex-row">
          <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
            {isSearching ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-[17px] font-semibold text-navy">
                    {searching && !results ? 'Searching…' : `Students matching "${term.trim()}" (${results?.length ?? 0})`}
                  </h2>
                  <button type="button" onClick={() => setTerm('')} className="text-sm font-semibold text-link hover:underline">Clear</button>
                </div>
                {results?.length === 0 ? (
                  <EmptyState title="No students found"><p className="text-[15px] text-muted">Check the spelling, or try a first name.</p></EmptyState>
                ) : null}
                {(results || []).map((person) => (
                  <ListRow key={person.id} roomy name={person.name} to={`/profile/${person.id}`} subtitle={[person.year, requestAbout(person)].filter((v, i, a) => v && a.indexOf(v) === i).join(' · ')}>
                    <FriendAction key={`${person.id}-${person.friend_status}`} person={person} onChange={reload} />
                  </ListRow>
                ))}
              </>
            ) : (
              <>
                <h2 className="text-[17px] font-semibold text-navy">Your friends ({friends.length})</h2>
                {friends.length === 0 ? (
                  <EmptyState title="No friends yet">
                    <p className="text-[15px] text-muted">Search for a classmate above, or add people from an outing's attendee list.</p>
                  </EmptyState>
                ) : null}
                {friends.map((person) => (
                  <ListRow key={person.id} roomy name={person.name} to={`/profile/${person.id}`} subtitle={about(person)}>
                    <RowAction to={`/profile/${person.id}`}>View</RowAction>
                  </ListRow>
                ))}
              </>
            )}
          </div>

          <div className="flex w-full shrink-0 flex-col gap-4 xl:w-[420px]">
            <Panel className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-navy">Requests ({incoming.length})</h2>
              {incoming.length === 0 ? <p className="text-[13px] text-muted">No pending requests.</p> : null}
              {incoming.map((person) => (
                <div key={person.request_id} className="flex flex-wrap items-center gap-3">
                  <Avatar name={person.name} size={40} />
                  <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="truncate text-[15px] font-semibold text-navy">{person.name}</span>
                    <span className="truncate text-[13px] text-muted">{requestAbout(person)}</span>
                  </div>
                  <Button variant="small-primary" disabled={busy} onClick={() => run(() => api(`/friends/requests/${person.request_id}/accept`, { method: 'POST' }))}>Accept</Button>
                  <Button variant="small-secondary" disabled={busy} onClick={() => run(() => api(`/friends/requests/${person.request_id}`, { method: 'DELETE' }))}>Decline</Button>
                </div>
              ))}
            </Panel>
            <Panel className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-navy">Sent ({sent.length})</h2>
              {sent.length === 0 ? <p className="text-[13px] text-muted">No requests waiting on someone else.</p> : null}
              {sent.map((person) => (
                <ListRow key={person.request_id} name={person.name} to={`/profile/${person.id}`} subtitle={requestAbout(person)}>
                  <RowAction disabled={busy} title="Cancel request" onClick={() => run(() => api(`/friends/requests/${person.request_id}`, { method: 'DELETE' }))}>Requested</RowAction>
                </ListRow>
              ))}
            </Panel>
          </div>
        </div>
      ) : null}
    </>
  );
}
