import { useState } from 'react';
import { api } from '../lib/api.js';
import { RowAction } from './ui.jsx';

/**
 * The friend link at the end of a person row: Add friend -> Requested -> Friend.
 * `person` needs { id, friend_status, friend_request_id }.
 */
export default function FriendAction({ person, onChange }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(person.friend_status || null);
  const [requestId, setRequestId] = useState(person.friend_request_id || null);

  const act = async (fn) => {
    setBusy(true);
    try {
      const out = await fn();
      setStatus(out.status ?? null);
      if (out.requestId) setRequestId(out.requestId);
      if (onChange) onChange();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (status === 'friends') return <RowAction>Friend</RowAction>;
  if (status === 'requested') {
    return (
      <RowAction disabled={busy} title="Cancel request" onClick={() => act(() => api(`/friends/requests/${requestId}`, { method: 'DELETE' }))}>
        Requested
      </RowAction>
    );
  }
  if (status === 'incoming') {
    return (
      <RowAction disabled={busy} onClick={() => act(() => api(`/friends/requests/${requestId}/accept`, { method: 'POST' }))}>
        Accept request
      </RowAction>
    );
  }
  return (
    <RowAction disabled={busy} onClick={() => act(() => api('/friends/requests', { method: 'POST', body: { userId: person.id } }))}>
      Add friend
    </RowAction>
  );
}
