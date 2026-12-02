import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Button, ErrorNote, LoadState, PageHeader, Panel } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { groupInitials, plural } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';

/** Where an invite link (/join/CODE) lands: sign in first if needed, then one tap to join. */
export default function JoinInvite() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const { data, error, loading, reload } = useApi(`/groups/invite/${encodeURIComponent(code)}`);
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  if (data?.group.is_member) return <Navigate to={`/groups/${data.group.id}`} replace />;

  const join = async () => {
    setBusy(true);
    setJoinError('');
    try {
      const { group } = await api('/groups/join', { method: 'POST', body: { code } });
      refresh();
      navigate(`/groups/${group.id}`, { replace: true });
    } catch (err) {
      setJoinError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Join a group" subtitle="You were invited to a private group on TagAlong" />
      {error?.status === 404 ? (
        <Panel className="flex flex-col items-start gap-3">
          <p className="text-[15px] text-navy">This invite link no longer works. Ask the group admin for the new code.</p>
          <Button variant="small-secondary" to="/groups">Go to groups</Button>
        </Panel>
      ) : <LoadState loading={loading} error={error} onRetry={reload} />}
      {data ? (
        <Panel className="flex flex-wrap items-center gap-x-8 gap-y-4 !px-7 !py-6">
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
            <Avatar label={groupInitials(data.group.name)} size={48} />
            <div className="flex min-w-0 flex-col gap-[2px]">
              <span className="truncate text-2xl font-semibold text-navy">{data.group.name}</span>
              <span className="text-base text-muted">{plural(data.group.member_count, 'member')}</span>
            </div>
          </div>
          <Button disabled={busy} onClick={join}>Join group</Button>
          <ErrorNote>{joinError}</ErrorNote>
        </Panel>
      ) : null}
    </>
  );
}
