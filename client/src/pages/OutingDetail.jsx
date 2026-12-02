import { useState } from 'react';
import { useParams } from 'react-router-dom';
import FriendAction from '../components/FriendAction.jsx';
import Icon from '../components/Icon.jsx';
import LocationMap from '../components/LocationMap.jsx';
import { BackLink, Button, CategoryTag, ErrorNote, INPUT, ListRow, LoadState, Panel, RowAction } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { costLong, plural, repeatList, shortName, spotsLabel, visibilityLabel, whenLabel } from '../lib/format.js';
import { useApi, useOutingRealtime } from '../lib/hooks.js';

function Detail({ icon, children }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Icon name={icon} />
      <span className="text-[15px] text-navy">{children}</span>
    </div>
  );
}

function ReportForm({ outingId, onDone }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (event) => {
    event.preventDefault();
    if (!reason.trim()) return setError('Tell us what is wrong');
    setBusy(true);
    try {
      await api('/reports', { method: 'POST', body: { outingId, reason } });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };
  return (
    <form onSubmit={send} className="flex w-full flex-col gap-2">
      <label htmlFor="report-reason" className="text-[13px] font-semibold text-muted">What's wrong with this outing?</label>
      <textarea id="report-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`${INPUT} resize-none`} />
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <Button type="submit" variant="small-primary" disabled={busy}>Send report</Button>
        <Button variant="small-secondary" onClick={onDone}>Never mind</Button>
      </div>
    </form>
  );
}

export default function OutingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  // Live spot count and attendee list: Supabase Realtime when configured, plus a light poll as the fallback.
  const { data, error, loading, reload } = useApi(`/outings/${id}`, { pollMs: 5000 });
  useOutingRealtime(id, reload);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  if (!data) return <LoadState loading={loading} error={error} onRetry={reload} />;
  const { outing, attendees, requests } = data;
  const isHost = outing.host_id === user.id;
  const host = attendees.find((a) => a.is_host);
  const cancelled = outing.status === 'cancelled';
  const over = new Date(outing.starts_at).getTime() < Date.now() - 2 * 3600000;
  const full = outing.hard_limit && outing.going_count >= outing.expected_size;
  const hasCoords = Number.isFinite(outing.lat) && Number.isFinite(outing.lng);

  const run = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
    } catch (err) {
      setActionError(err.message);
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const join = () => run(() => api(`/outings/${id}/join`, { method: 'POST' }));
  const leave = () => run(() => api(`/outings/${id}/join`, { method: 'DELETE' }));

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };

  let primary;
  if (cancelled || over) primary = null;
  else if (isHost) primary = <Button className="w-full" to={`/outings/${id}/edit`}>Edit outing</Button>;
  else if (outing.my_status === 'joined') primary = <Button variant="secondary" className="w-full" disabled={busy} onClick={leave}>Leave outing</Button>;
  else if (outing.my_status === 'requested') primary = <Button variant="secondary" className="w-full" disabled={busy} onClick={leave}>Requested · tap to withdraw</Button>;
  else if (full) primary = <Button className="w-full" disabled>Outing is full</Button>;
  else primary = <Button className="w-full" disabled={busy} onClick={join}>{outing.requires_approval ? 'Request to join' : 'Join outing'}</Button>;

  const headline = cancelled ? 'Cancelled' : over ? 'Already happened' : spotsLabel(outing);
  const summary = [
    `${outing.going_count} going`,
    `expected group of ${outing.expected_size}`,
    outing.hard_limit ? 'hard limit on' : 'no hard limit',
    outing.requires_approval ? 'host approves requests' : null,
  ].filter(Boolean).join(' · ');
  const cost = costLong(outing.estimated_cost);

  return (
    <div className="flex flex-col gap-5">
      <BackLink to="/">Back to feed</BackLink>
      <div className="flex flex-col items-start gap-8 xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
          {/* The pin on plain green stays as the backdrop while the map loads, and is all there is
              for a typed-in place that has no coordinates. */}
          <div className="relative flex h-[220px] w-full items-center justify-center overflow-hidden rounded-2xl bg-map-land sm:h-[360px]">
            <span className="flex size-11 items-center justify-center rounded-full bg-navy" role="img" aria-label={`Meeting place: ${outing.place_name}`}>
              <Icon name="pin-22" />
            </span>
            {hasCoords ? <LocationMap lat={outing.lat} lng={outing.lng} label={outing.place_name} /> : null}
          </div>

          <div className="flex flex-col items-start gap-2">
            <CategoryTag>{outing.category}</CategoryTag>
            <h1 className="break-words text-[26px] font-bold text-navy sm:text-[32px]">{outing.what}</h1>
          </div>

          <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
            <Detail icon="clock">{whenLabel(outing.starts_at)}</Detail>
            <Detail icon="pin-18">{outing.place_name}</Detail>
            {cost ? <Detail icon="dollar">{cost}</Detail> : null}
            <Detail icon="users-18">{visibilityLabel(outing)}</Detail>
            {outing.repeat_days?.length > 0 ? <Detail icon="repeat">Repeats {repeatList(outing.repeat_days)}</Detail> : null}
          </div>

          <h2 className="text-[17px] font-semibold text-navy">
            Who's going · {outing.going_count}{outing.hard_limit ? ` of ${outing.expected_size}` : ''}
          </h2>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
            {attendees.map((person) => {
              const self = person.id === user.id;
              const isFriend = person.friend_status === 'friends';
              // "Host · Friend", "Host · You", "You"; everyone else gets the Add friend / Requested / Friend link.
              const tags = [person.is_host ? 'Host' : null, self ? 'You' : null, !self && person.is_host && isFriend ? 'Friend' : null]
                .filter(Boolean).join(' · ');
              return (
                <ListRow
                  key={person.id}
                  name={self ? shortName(person.name) : person.name}
                  to={`/profile/${person.id}`}
                  subtitle={person.is_host ? `${plural(person.hosted_count, 'outing')} hosted` : person.year}
                >
                  {tags ? <span className="shrink-0 text-sm font-semibold text-link">{tags}</span> : null}
                  {!self && !(person.is_host && isFriend) ? (
                    <FriendAction key={`${person.id}-${person.friend_status}`} person={person} onChange={reload} />
                  ) : null}
                </ListRow>
              );
            })}
          </div>

          {isHost && requests.length > 0 ? (
            <>
              <h2 className="text-[17px] font-semibold text-navy">Requests to join ({requests.length})</h2>
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
                {requests.map((person) => (
                  <ListRow key={person.id} name={person.name} to={`/profile/${person.id}`} subtitle={person.year}>
                    <RowAction disabled={busy} onClick={() => run(() => api(`/outings/${id}/requests/${person.id}/approve`, { method: 'POST' }))}>Approve</RowAction>
                    <RowAction disabled={busy} className="!text-muted" onClick={() => run(() => api(`/outings/${id}/requests/${person.id}`, { method: 'DELETE' }))}>Decline</RowAction>
                  </ListRow>
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex w-full shrink-0 flex-col gap-4 xl:w-[380px]">
          <Panel className="flex flex-col items-start gap-3">
            <p className="text-2xl font-bold text-navy" aria-live="polite">{headline}</p>
            <p className="text-sm text-muted">{summary}</p>
            {primary}
            <ErrorNote>{actionError}</ErrorNote>
            <Button variant="secondary" className="w-full" onClick={share}>{copied ? 'Link copied' : 'Share link'}</Button>
            {isHost ? null : reported ? (
              <p className="text-[13px] font-medium text-muted">Thanks. Your report was sent.</p>
            ) : reporting ? (
              <ReportForm outingId={id} onDone={() => { setReporting(false); setReported(true); }} />
            ) : (
              <button type="button" onClick={() => setReporting(true)} className="flex items-center gap-[6px] text-[13px] font-medium text-muted hover:underline">
                <Icon name="flag" />Report this outing
              </button>
            )}
          </Panel>

          {host ? (
            <Panel className="flex flex-col gap-[10px]">
              <span className="text-[13px] font-semibold text-muted">Hosted by</span>
              <ListRow
                name={shortName(host.name)}
                to={`/profile/${host.id}`}
                subtitle={[`${plural(host.hosted_count, 'outing')} hosted`, host.year].filter(Boolean).join(' · ')}
              >
                {host.id === user.id
                  ? <RowAction>You</RowAction>
                  : <FriendAction key={`host-${host.friend_status}`} person={host} onChange={reload} />}
              </ListRow>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
