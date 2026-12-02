import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import OutingCard from '../components/OutingCard.jsx';
import { BackLink, Button, Chip, ErrorNote, Field, INPUT, LoadState, PageHeader, Panel } from '../components/ui.jsx';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { costInput, parseCost, repeatList, repeatWords } from '../lib/format.js';
import { useApi } from '../lib/hooks.js';
import { CATEGORIES } from '../../../shared/categories.js';
import { WEEK_ORDER, pacificDate, pacificTime, zonedToUtc } from '../../../shared/time.js';

const DAY_LETTERS = { 0: 'S', 1: 'M', 2: 'T', 3: 'W', 4: 'T', 5: 'F', 6: 'S' };
const DAY_FULL = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };

function Checkbox({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className={`flex size-[22px] items-center justify-center rounded-md border peer-focus-visible:outline peer-focus-visible:outline-2
        peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link ${checked ? 'border-navy bg-navy' : 'border-line bg-surface'}`}
      >
        {checked ? <Icon name="check" /> : null}
      </span>
      <span className="text-sm text-navy">{children}</span>
    </label>
  );
}

/** "Where": free text, with suggestions from /api/places that also fill in latitude/longitude. */
function PlaceField({ value, onChange }) {
  const [results, setResults] = useState([]);
  const [source, setSource] = useState(null);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return undefined;
    const term = value.trim();
    if (term.length < 2) { setResults([]); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(`/places${qs({ q: term })}`, { signal: controller.signal })
        .then((data) => { setResults(data.places || []); setSource(data.source); setOpen(true); })
        .catch(() => {});
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [value]);

  const pick = (place) => {
    typed.current = false;
    onChange({ placeName: place.name, lat: place.lat, lng: place.lng });
    setOpen(false);
  };

  return (
    <div className="relative w-full">
      <Field label="Where">
        <input
          className={INPUT}
          value={value}
          maxLength={200}
          placeholder="Search a place, or type your own"
          autoComplete="off"
          onChange={(e) => { typed.current = true; onChange({ placeName: e.target.value, lat: null, lng: null }); }}
          onFocus={() => setOpen(results.length > 0)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        />
      </Field>
      {open && results.length > 0 ? (
        <ul className="absolute inset-x-0 top-full z-10 -mt-1 max-h-64 overflow-auto rounded-[10px] border border-line bg-surface py-1 shadow-lg">
          {results.map((place) => (
            <li key={`${place.name}-${place.address}`}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-[14px] py-2 text-left hover:bg-subtle"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(place)}
              >
                <Icon name="pin-14" />
                <span className="min-w-0 truncate text-[15px] text-navy">
                  {place.name}
                  {place.address ? <span className="text-muted"> · {place.address}</span> : null}
                </span>
              </button>
            </li>
          ))}
          {source === 'osm' ? (
            <li className="px-[14px] pb-1 pt-2 text-[11px] text-muted">
              Place search ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline" onMouseDown={(e) => e.preventDefault()}>
                OpenStreetMap
              </a>{' '}
              contributors
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function defaultTime() {
  // Next full hour, at least an hour out, in Pacific time.
  const at = new Date(Date.now() + 90 * 60000);
  return { date: pacificDate(at), time: `${pacificTime(at).slice(0, 2)}:00` };
}

function blankForm(user, groups) {
  const mine = new Set(groups.map((g) => g.id));
  const last = user.last_visibility || {};
  const groupIds = (last.groupIds || []).filter((id) => mine.has(id));
  const keepLast = !last.everyone && (last.friends || groupIds.length > 0);
  return {
    what: '', placeName: '', lat: null, lng: null, ...defaultTime(), category: '', size: 4, hardLimit: false,
    requiresApproval: false, cost: '', repeatDays: [],
    visibility: keepLast ? { everyone: false, friends: Boolean(last.friends), groupIds } : { everyone: true, friends: false, groupIds: [] },
  };
}

function formFromOuting(outing) {
  return {
    what: outing.what, placeName: outing.place_name, lat: outing.lat, lng: outing.lng,
    date: pacificDate(outing.starts_at), time: pacificTime(outing.starts_at), category: outing.category,
    size: outing.expected_size, hardLimit: outing.hard_limit, requiresApproval: outing.requires_approval,
    cost: costInput(outing.estimated_cost), repeatDays: outing.repeat_days || [],
    visibility: {
      everyone: outing.is_public, friends: outing.share_with_friends, groupIds: (outing.groups || []).map((g) => g.id),
    },
  };
}

function Editor({ initial, mode, outing }) {
  const { user, groups, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [scope, setScope] = useState('single');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editing = mode === 'edit';
  const inSeries = editing && Boolean(outing.series_id);

  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));
  const vis = form.visibility;

  // Groups shared on this outing that the host has since left still need a chip to untick.
  const groupChoices = useMemo(() => {
    const extra = (outing?.groups || []).filter((g) => !groups.some((mine) => mine.id === g.id));
    return [...groups, ...extra];
  }, [groups, outing]);

  const toggleGroup = (id) => {
    const has = vis.groupIds.includes(id);
    patch({ visibility: { everyone: false, friends: vis.friends, groupIds: has ? vis.groupIds.filter((g) => g !== id) : [...vis.groupIds, id] } });
  };
  const toggleDay = (d) => patch({ repeatDays: form.repeatDays.includes(d) ? form.repeatDays.filter((x) => x !== d) : [...form.repeatDays, d] });

  const startsAt = zonedToUtc(form.date, form.time);
  const preview = {
    what: form.what.trim(), category: form.category, place_name: form.placeName.trim(),
    starts_at: Number.isNaN(startsAt.getTime()) ? null : startsAt.toISOString(),
    expected_size: form.size, hard_limit: form.hardLimit, estimated_cost: parseCost(form.cost).value ?? null,
    host_name: user.name, repeat_days: form.repeatDays,
    going_names: outing?.going_names || [user.name], going_count: outing?.going_count || 1,
    host_hosted_count: outing?.host_hosted_count || 0, friends_going: 0, status: 'active',
  };

  const validate = () => {
    if (!form.what.trim()) return 'Say what you are doing';
    if (!form.placeName.trim()) return 'Say where it is';
    if (!form.category) return 'Pick a category';
    if (Number.isNaN(startsAt.getTime())) return 'Pick a date and time';
    const recurring = !editing && form.repeatDays.length > 0;
    if (!recurring && !(inSeries && scope === 'series') && startsAt.getTime() <= Date.now()) return 'The outing must be in the future';
    const cost = parseCost(form.cost);
    if (cost.error) return cost.error;
    if (!vis.everyone && !vis.friends && vis.groupIds.length === 0) return 'Choose who can see this outing';
    return '';
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    const body = {
      what: form.what.trim(), category: form.category, placeName: form.placeName.trim(), lat: form.lat, lng: form.lng,
      date: form.date, time: form.time, expectedSize: form.size, hardLimit: form.hardLimit,
      requiresApproval: form.requiresApproval, estimatedCost: parseCost(form.cost).value,
      repeatDays: form.repeatDays, visibility: vis,
    };
    try {
      if (editing) {
        await api(`/outings/${outing.id}${qs({ scope: inSeries && scope === 'series' ? 'series' : '' })}`, { method: 'PATCH', body });
        navigate(`/outings/${outing.id}`);
      } else {
        const created = await api('/outings', { method: 'POST', body });
        refresh(); // picks up the saved "who sees it" default
        navigate(`/outings/${created.id}`, { replace: true });
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };

  const cancelOuting = async () => {
    const whole = inSeries && scope === 'series';
    if (!window.confirm(whole
      ? 'Cancel every upcoming date in this series? Everyone who joined will be notified.'
      : 'Cancel this outing? Everyone who joined will be notified.')) return;
    setBusy(true);
    setError('');
    try {
      await api(`/outings/${outing.id}${qs({ scope: whole ? 'series' : '' })}`, { method: 'PATCH', body: { status: 'cancelled' } });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <PageHeader
        title={editing ? 'Edit outing' : 'Post an outing'}
        subtitle={editing ? outing.what : 'Share a plan and let people tag along'}
        back={editing
          ? <BackLink to={`/outings/${outing.id}`}>Back to outing</BackLink>
          : <BackLink to="/">Back to feed</BackLink>}
      />

      <div className="flex flex-col items-start gap-8 xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
          {inSeries ? (
            <div className="flex items-center gap-3 rounded-[14px] bg-subtle px-4 py-[14px]">
              <Icon name="repeat" />
              <p className="text-sm font-medium text-navy">
                This outing repeats {repeatList(outing.repeat_days)}. Choose where to apply changes on the right.
              </p>
            </div>
          ) : null}

          <Field
            label="What are you doing?"
            value={form.what}
            maxLength={100}
            placeholder="e.g. Dinner at Crossroads, Target run"
            onChange={(e) => patch({ what: e.target.value })}
          />

          <div className="flex flex-col gap-5">
            <PlaceField value={form.placeName} onChange={patch} />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field
                label="Date"
                type="date"
                value={form.date}
                min={pacificDate()}
                disabled={inSeries && scope === 'series'}
                hint={inSeries && scope === 'series' ? 'Each date in the series keeps its own day.' : undefined}
                onChange={(e) => patch({ date: e.target.value })}
              />
              <Field label="Time (Pacific)" type="time" value={form.time} onChange={(e) => patch({ time: e.target.value })} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-muted">Category</span>
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((c) => (
                <Chip key={c} selected={form.category === c} onClick={() => patch({ category: c })}>{c}</Chip>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <span className="text-[13px] font-semibold text-muted">Expected group size</span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="flex items-center gap-1 rounded-[10px] border border-line bg-surface px-1 py-[3px] font-semibold text-navy">
                  <button type="button" aria-label="Fewer people" disabled={form.size <= 2} onClick={() => patch({ size: form.size - 1 })} className="size-9 rounded-lg text-lg hover:bg-subtle disabled:opacity-40">−</button>
                  <span className="w-7 text-center text-[17px]" aria-live="polite">{form.size}</span>
                  <button type="button" aria-label="More people" disabled={form.size >= 20} onClick={() => patch({ size: form.size + 1 })} className="size-9 rounded-lg text-lg hover:bg-subtle disabled:opacity-40">+</button>
                </div>
                <Checkbox checked={form.hardLimit} onChange={(hardLimit) => patch({ hardLimit })}>Hard limit</Checkbox>
                <Checkbox checked={form.requiresApproval} onChange={(requiresApproval) => patch({ requiresApproval })}>Approve requests</Checkbox>
              </div>
            </div>
            <Field
              label="Estimated cost per person (optional)"
              value={form.cost}
              placeholder="Free or $6.00"
              inputMode="decimal"
              className="!py-0"
              onChange={(e) => patch({ cost: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
            {!editing ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-muted">Repeats (optional)</span>
                <div className="grid max-w-[316px] grid-cols-7 gap-1.5">
                  {WEEK_ORDER.map((d) => {
                    const on = form.repeatDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        aria-label={DAY_FULL[d]}
                        onClick={() => toggleDay(d)}
                        className={`flex aspect-square w-full items-center justify-center rounded-full border text-sm font-semibold transition
                          ${on ? 'border-navy bg-navy text-white' : 'border-line bg-surface text-muted hover:bg-subtle'}`}
                      >
                        {DAY_LETTERS[d]}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[13px] text-muted">
                  {form.repeatDays.length > 0
                    ? `Creates an outing every ${repeatWords(form.repeatDays)} for the next 4 weeks.`
                    : 'Leave empty for a one-time outing.'}
                </p>
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-muted">Who sees it</span>
              <div className="flex flex-wrap items-center gap-2">
                <Chip selected={vis.everyone} onClick={() => patch({ visibility: { everyone: true, friends: false, groupIds: [] } })}>Everyone</Chip>
                <Chip selected={vis.friends} onClick={() => patch({ visibility: { everyone: false, friends: !vis.friends, groupIds: vis.groupIds } })}>Friends</Chip>
                {groupChoices.map((g) => (
                  <Chip key={g.id} selected={vis.groupIds.includes(g.id)} onClick={() => toggleGroup(g.id)}>{g.name}</Chip>
                ))}
              </div>
              {groupChoices.length === 0 ? <p className="text-[13px] text-muted">Join or create a group to share with just that group.</p> : null}
            </div>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-4 xl:w-[360px]">
          {inSeries ? (
            <Panel className="flex flex-col gap-3">
              <span className="text-[13px] font-semibold text-muted">Apply changes to</span>
              <div className="flex flex-wrap items-center gap-2">
                <Chip selected={scope === 'single'} onClick={() => setScope('single')}>This date only</Chip>
                <Chip selected={scope === 'series'} onClick={() => setScope('series')}>Whole series</Chip>
              </div>
            </Panel>
          ) : null}
          {!editing ? (
            <>
              <span className="text-[13px] font-semibold text-muted">Preview</span>
              <OutingCard outing={preview} compact preview />
              <p className="text-[13px] text-muted">This is how your outing appears in the feed.</p>
            </>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" className="w-full" disabled={busy}>{editing ? 'Save changes' : 'Post outing'}</Button>
          {editing ? (
            <>
              <Button variant="danger" className="w-full" disabled={busy} onClick={cancelOuting}>
                {inSeries && scope === 'series' ? 'Cancel whole series' : 'Cancel outing'}
              </Button>
              <p className="text-[13px] text-muted">Cancelling notifies everyone who joined.</p>
            </>
          ) : (
            <Button variant="secondary" className="w-full" to="/">Cancel</Button>
          )}
        </div>
      </div>
    </form>
  );
}

export function NewOuting() {
  const { user, groups } = useAuth();
  const [initial] = useState(() => blankForm(user, groups));
  return <Editor mode="new" initial={initial} />;
}

export function EditOuting() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(`/outings/${id}`);
  if (!data) return <LoadState loading={loading} error={error} onRetry={reload} />;
  // Host only. Everyone else goes back to the outing.
  if (data.outing.host_id !== user.id || data.outing.status === 'cancelled') return <Navigate to={`/outings/${id}`} replace />;
  return <Editor key={id} mode="edit" outing={data.outing} initial={formFromOuting(data.outing)} />;
}
