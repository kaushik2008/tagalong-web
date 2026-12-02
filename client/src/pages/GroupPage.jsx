import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CardGrid } from '../components/OutingCard.jsx';
import { BackLink, Button, EmptyState, ErrorNote, ListRow, LoadState, PageHeader, Panel, RowAction } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { plural } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';

const MEMBERS_SHOWN = 3;

export default function GroupPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const { data, error, loading, reload } = useApi(`/groups/${id}`, { pollMs: 15000 });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);

  if (!data) return <LoadState loading={loading} error={error} onRetry={reload} />;
  const { group, members, outings } = data;
  const isAdmin = group.role === 'admin';
  const inviteLink = `${window.location.origin}/join/${group.invite_code}`;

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

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this invite link', inviteLink);
    }
  };

  const resetCode = () => {
    if (!window.confirm('Reset the invite code? The current link and code stop working.')) return;
    run(() => api(`/groups/${id}/invite-code`, { method: 'POST' }));
  };

  const remove = (member) => {
    if (!window.confirm(`Remove ${member.name} from ${group.name}?`)) return;
    run(() => api(`/groups/${id}/members/${member.id}`, { method: 'DELETE' }));
  };

  const leave = async () => {
    if (!window.confirm(`Leave ${group.name}? You'll stop seeing its new outings, but keep the ones you already joined.`)) return;
    setBusy(true);
    try {
      await api(`/groups/${id}/members/${user.id}`, { method: 'DELETE' });
      refresh();
      navigate('/groups', { replace: true });
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  };

  const shown = showAll ? members : members.slice(0, MEMBERS_SHOWN);

  return (
    <>
      <PageHeader
        title={group.name}
        subtitle={`${plural(members.length, 'member')} · ${isAdmin ? "You're an admin" : "You're a member"}`}
        back={<BackLink to="/groups">Groups</BackLink>}
      >
        <Button variant="secondary" disabled={busy} onClick={leave}>Leave group</Button>
      </PageHeader>
      <ErrorNote>{actionError}</ErrorNote>

      <div className="flex flex-col items-start gap-8 xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
          <h2 className="text-[17px] font-semibold text-navy">Upcoming in this group</h2>
          {outings.length > 0 ? (
            <CardGrid outings={outings} showRepeat />
          ) : (
            <EmptyState title="No outings in this group yet">
              <p className="text-[15px] text-muted">Post one and pick "{group.name}" under Who sees it.</p>
              <Button variant="small-primary" to="/new">+ Post an outing</Button>
            </EmptyState>
          )}
        </div>

        <div className="flex w-full shrink-0 flex-col gap-4 xl:w-[380px]">
          <Panel className="flex flex-col items-start gap-[10px]">
            <span className="text-[13px] font-semibold text-muted">Invite code</span>
            <span className="text-[30px] font-bold tracking-[3.6px] text-navy">{group.invite_code}</span>
            <div className="flex flex-wrap gap-[10px]">
              <Button variant="small-primary" onClick={copy}>{copied ? 'Link copied' : 'Copy invite link'}</Button>
              {isAdmin ? <Button variant="small-secondary" disabled={busy} onClick={resetCode}>Reset code</Button> : null}
            </div>
          </Panel>

          <Panel className="flex flex-col gap-[10px]">
            <div className="flex items-start justify-between font-semibold">
              <h2 className="text-[15px] text-navy">Members ({members.length})</h2>
              {members.length > MEMBERS_SHOWN ? (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm text-link hover:underline">
                  {showAll ? 'Show fewer' : 'See all'}
                </button>
              ) : null}
            </div>
            {shown.map((member) => (
              <ListRow key={member.id} name={member.name} to={`/profile/${member.id}`} subtitle={member.role === 'admin' ? 'Admin' : 'Member'}>
                {member.id === user.id
                  ? <RowAction>You</RowAction>
                  : isAdmin ? <RowAction disabled={busy} onClick={() => remove(member)}>Remove</RowAction> : null}
              </ListRow>
            ))}
          </Panel>
        </div>
      </div>
    </>
  );
}
