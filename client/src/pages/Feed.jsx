import { useSearchParams } from 'react-router-dom';
import { CardGrid } from '../components/OutingCard.jsx';
import { Button, Chip, EmptyState, LoadState, PageHeader, Tabs } from '../components/ui.jsx';
import { qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { firstName, plural } from '../lib/format.js';
import { useApi, useCoords } from '../lib/hooks.js';
import { CATEGORIES } from '../../../shared/categories.js';

const TIMES = [
  { value: 'now', label: 'Now' },
  { value: 'tonight', label: 'Tonight' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'weekend', label: 'This weekend' },
];

function FilterGroup({ label, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export default function Feed() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { coords, error: geoError, request } = useCoords();

  const tab = params.get('tab') === 'joined' ? 'joined' : 'explore';
  const time = params.get('time') || '';
  const category = params.get('category') || '';
  const friendsGoing = params.get('friendsGoing') === '1';
  const byDistance = params.get('sort') === 'distance' && Boolean(coords);

  // Filters live in the URL so Back returns to the same view and a filtered feed can be shared.
  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const toggleSort = async () => {
    if (byDistance) return set('sort', '');
    const position = coords || await request();
    if (position) set('sort', 'distance');
    return undefined;
  };

  // One request: the server applies tab, time, category, friends-going, sort and visibility together.
  const path = `/outings${qs({
    tab, time, category, friendsGoing: friendsGoing ? 1 : '', sort: byDistance ? 'distance' : '',
    lat: coords?.lat, lng: coords?.lng,
  })}`;
  const { data, error, loading, reload } = useApi(path, { pollMs: 10000 });
  const outings = data?.outings || [];
  const filtered = Boolean(time || category || friendsGoing);

  return (
    <>
      <PageHeader
        title="What's happening"
        subtitle={`Hi ${firstName(user.name)} · ${data ? (tab === 'joined' ? `${plural(outings.length, 'outing')} you're going to` : plural(outings.length, 'open outing')) : 'Loading outings'}${coords ? ' near you' : ''}`}
      >
        <Tabs
          label="Feed"
          value={tab}
          onChange={(value) => set('tab', value === 'joined' ? 'joined' : '')}
          options={[{ value: 'explore', label: 'Explore' }, { value: 'joined', label: 'Joined Events' }]}
        />
        <Button variant="secondary" onClick={toggleSort} aria-pressed={byDistance}>
          {byDistance ? 'Sort: Nearest' : 'Sort: Soonest'}
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <FilterGroup label="When">
          {TIMES.map((t) => (
            <Chip key={t.value} selected={time === t.value} onClick={() => set('time', time === t.value ? '' : t.value)}>
              {t.label}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup label="Category">
          <Chip selected={!category} onClick={() => set('category', '')}>All</Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c} selected={category === c} onClick={() => set('category', category === c ? '' : c)}>{c}</Chip>
          ))}
          <Chip selected={friendsGoing} onClick={() => set('friendsGoing', friendsGoing ? '' : '1')}>Friends going</Chip>
        </FilterGroup>
      </div>
      {geoError ? <p className="text-sm text-muted">{geoError}</p> : null}

      <LoadState loading={loading} error={error} onRetry={reload} />
      {data && outings.length > 0 ? <CardGrid outings={outings} /> : null}
      {data && outings.length === 0 ? (
        <EmptyState title={filtered ? 'No outings match those filters' : tab === 'joined' ? "You haven't joined any outings yet" : 'No open outings right now'}>
          <p className="text-[15px] text-muted">
            {filtered
              ? 'Try a different time or category, or post the plan yourself.'
              : tab === 'joined'
                ? 'Outings you join or host show up here until they are over. Find one in Explore and tap Join.'
                : 'Be the first: post a plan and let people tag along.'}
          </p>
          <div className="flex flex-wrap gap-3">
            {filtered ? <Button variant="small-secondary" onClick={() => setParams(tab === 'joined' ? { tab } : {}, { replace: true })}>Clear filters</Button> : null}
            {!filtered && tab === 'joined' ? <Button variant="small-secondary" onClick={() => setParams({}, { replace: true })}>Browse Explore</Button> : null}
            <Button variant="small-primary" to="/new">+ Post an outing</Button>
          </div>
        </EmptyState>
      ) : null}
    </>
  );
}
