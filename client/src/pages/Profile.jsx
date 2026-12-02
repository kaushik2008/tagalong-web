import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CardGrid } from '../components/OutingCard.jsx';
import { YEARS } from './Welcome.jsx';
import { Avatar, BackLink, Button, Chip, EmptyState, ErrorNote, Field, LoadState, Panel, Tabs } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { firstName, plural } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';

function Stat({ value, label }) {
  return (
    <div className="flex flex-col items-center gap-[2px] rounded-xl px-5 py-3">
      <span className="text-[22px] font-bold text-navy">{value}</span>
      <span className="text-xs font-medium text-muted">{label}</span>
    </div>
  );
}

function EditProfile({ person, onDone }) {
  const { refresh } = useAuth();
  const [name, setName] = useState(person.name);
  const [year, setYear] = useState(person.year || '');
  const [major, setMajor] = useState(person.major || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/me', { method: 'PATCH', body: { name, year, major } });
      await refresh();
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Panel>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
          <Field label="Major (optional)" value={major} maxLength={80} onChange={(e) => setMajor(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-muted">Year</span>
          <div className="flex flex-wrap gap-2">
            {YEARS.map((y) => <Chip key={y} selected={year === y} onClick={() => setYear(y)}>{y}</Chip>)}
          </div>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-[10px]">
          <Button type="submit" variant="small-primary" disabled={busy}>Save profile</Button>
          <Button variant="small-secondary" onClick={onDone}>Cancel</Button>
        </div>
      </form>
    </Panel>
  );
}

export default function Profile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(`/users/${id}`);
  const [tab, setTab] = useState('hosted');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [editing, setEditing] = useState(false);

  if (!data) return <LoadState loading={loading} error={error} onRetry={reload} />;
  const { user: person, hosted, joined } = data;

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

  const report = () => {
    const reason = window.prompt(`Why are you reporting ${person.name}?`);
    if (reason?.trim()) run(() => api('/reports', { method: 'POST', body: { userId: person.id, reason } }).then(() => window.alert('Thanks. Your report was sent.')));
  };
  const block = () => {
    if (!window.confirm(`Block ${person.name}? You won't see each other's outings, and any friendship is removed.`)) return;
    run(() => api('/blocks', { method: 'POST', body: { userId: person.id } }));
  };

  // Add friend -> Requested -> Friends
  let friendButton = null;
  if (person.is_self) {
    friendButton = <Button variant="secondary" onClick={() => setEditing(true)}>Edit profile</Button>;
  } else if (person.blocked_by_me) {
    friendButton = <Button variant="secondary" disabled={busy} onClick={() => run(() => api(`/blocks/${person.id}`, { method: 'DELETE' }))}>Unblock</Button>;
  } else if (person.friend_status === 'friends') {
    friendButton = (
      <Button
        variant="secondary"
        disabled={busy}
        title="Remove friend"
        onClick={() => { if (window.confirm(`Remove ${person.name} as a friend?`)) run(() => api(`/friends/${person.id}`, { method: 'DELETE' })); }}
      >
        Friends
      </Button>
    );
  } else if (person.friend_status === 'requested') {
    friendButton = <Button variant="secondary" disabled={busy} title="Cancel request" onClick={() => run(() => api(`/friends/requests/${person.friend_request_id}`, { method: 'DELETE' }))}>Requested</Button>;
  } else if (person.friend_status === 'incoming') {
    friendButton = <Button disabled={busy} onClick={() => run(() => api(`/friends/requests/${person.friend_request_id}/accept`, { method: 'POST' }))}>Accept request</Button>;
  } else {
    friendButton = <Button disabled={busy} onClick={() => run(() => api('/friends/requests', { method: 'POST', body: { userId: person.id } }))}>Add friend</Button>;
  }

  const meta = [
    person.is_self ? null : plural(person.mutual_count, 'mutual friend'),
    ...person.groups.map((g) => g.name),
  ].filter(Boolean).join(' · ');
  const list = tab === 'hosted' ? hosted : joined;

  return (
    <>
      <BackLink onClick={() => navigate(-1)}>Back</BackLink>
      <section className="flex flex-wrap items-center gap-6 rounded-[20px] border border-line bg-surface p-6">
        <Avatar name={person.name} size={96} />
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
          <h1 className="break-words text-[28px] font-bold text-navy">{person.name}</h1>
          <p className="text-[15px] text-muted">{[person.year, person.major].filter(Boolean).join(' · ') || 'Berkeley student'}</p>
          {meta ? <p className="text-sm font-semibold text-link">{meta}</p> : null}
        </div>
        <div className="flex gap-3">
          <Stat value={person.hosted_count} label="Hosted" />
          <Stat value={person.joined_count} label="Joined" />
          <Stat value={person.friend_count} label="Friends" />
        </div>
        <div className="flex flex-col items-center gap-[6px]">
          {friendButton}
          {!person.is_self ? (
            <div className="flex gap-3 text-[11px] text-muted">
              <button type="button" onClick={report} className="hover:underline">Report</button>
              {!person.blocked_by_me ? <button type="button" onClick={block} className="hover:underline">Block</button> : null}
            </div>
          ) : null}
        </div>
      </section>
      <ErrorNote>{actionError}</ErrorNote>
      {editing ? <EditProfile person={person} onDone={() => { setEditing(false); reload(); }} /> : null}

      {person.blocked_by_me ? (
        <EmptyState title={`You blocked ${firstName(person.name)}`}>
          <p className="text-[15px] text-muted">You don't see each other's outings. Unblock to change that.</p>
        </EmptyState>
      ) : (
        <>
          <Tabs
            label="Outings"
            value={tab}
            onChange={setTab}
            options={[{ value: 'hosted', label: 'Hosted' }, { value: 'joined', label: 'Joined' }]}
          />
          {list.length > 0 ? <CardGrid outings={list} showRepeat /> : (
            <EmptyState title={tab === 'hosted' ? 'No hosted outings to show' : 'No joined outings to show'}>
              <p className="text-[15px] text-muted">
                {person.is_self
                  ? tab === 'hosted' ? 'Outings you post show up here.' : 'Outings you join show up here.'
                  : 'You only see outings that are shared with you.'}
              </p>
            </EmptyState>
          )}
        </>
      )}
    </>
  );
}
