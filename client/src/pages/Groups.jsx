import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, EmptyState, ErrorNote, INPUT, LoadState, PageHeader, Panel } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { groupInitials, plural } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';

export default function Groups() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const { data, error, loading, reload } = useApi('/groups');
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [createError, setCreateError] = useState('');
  const [busy, setBusy] = useState(false);

  const join = async (event) => {
    event.preventDefault();
    setBusy(true);
    setJoinError('');
    try {
      const { group } = await api('/groups/join', { method: 'POST', body: { code } });
      refresh();
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setJoinError(err.message);
      setBusy(false);
    }
  };

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setCreateError('');
    try {
      const { group } = await api('/groups', { method: 'POST', body: { name } });
      refresh();
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setCreateError(err.message);
      setBusy(false);
    }
  };

  const groups = data?.groups || [];

  return (
    <>
      <PageHeader title="Groups" subtitle="Private groups for your floor, building or friends">
        <Button onClick={() => setCreating((open) => !open)} aria-expanded={creating}>+ Create a group</Button>
      </PageHeader>

      {creating ? (
        <Panel>
          <form onSubmit={create} className="flex flex-col gap-3">
            <label htmlFor="group-name" className="text-[13px] font-semibold text-muted">Name your group</label>
            <div className="flex flex-wrap items-center gap-[10px]">
              <input id="group-name" autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Unit 2, Floor 4" className={`${INPUT} min-w-0 flex-1 !py-[11px]`} />
              <Button type="submit" variant="small-primary" disabled={busy || !name.trim()}>Create group</Button>
            </div>
            <p className="text-[13px] text-muted">You become the admin and get an invite link to share.</p>
            <ErrorNote>{createError}</ErrorNote>
          </form>
        </Panel>
      ) : null}

      <Panel>
        <form onSubmit={join} className="flex flex-col gap-3">
          <label htmlFor="invite-code" className="text-[13px] font-semibold text-muted">Have an invite code?</label>
          <div className="flex flex-wrap items-center gap-[10px]">
            <input
              id="invite-code"
              value={code}
              maxLength={6}
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Enter 6-character code"
              className={`${INPUT} min-w-0 flex-1 !py-[11px]`}
            />
            <Button type="submit" variant="small-primary" disabled={busy || code.length !== 6}>Join group</Button>
          </div>
          <ErrorNote>{joinError}</ErrorNote>
        </form>
      </Panel>

      <LoadState loading={loading} error={error} onRetry={reload} />
      {data ? <h2 className="text-[17px] font-semibold text-navy">Your groups ({groups.length})</h2> : null}
      {data && groups.length === 0 ? (
        <EmptyState title="You're not in any groups yet">
          <p className="text-[15px] text-muted">Create one for your floor or friend group, or paste an invite code above.</p>
        </EmptyState>
      ) : null}
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.id} className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7 lg:min-h-[158px]">
            <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
              <Avatar label={groupInitials(group.name)} size={48} />
              <div className="flex min-w-0 flex-col gap-[2px]">
                <span className="truncate text-xl font-semibold text-navy sm:text-2xl">{group.name}</span>
                <span className="text-base text-muted">{plural(group.member_count, 'member')} · {group.role === 'admin' ? 'Admin' : 'Member'}</span>
              </div>
            </div>
            <span className="text-[17px] font-medium text-link">{plural(group.upcoming_count, 'upcoming outing')}</span>
            <Button variant="secondary" to={`/groups/${group.id}`} className="w-full sm:w-[200px]">Open group</Button>
          </div>
        ))}
      </div>
    </>
  );
}
