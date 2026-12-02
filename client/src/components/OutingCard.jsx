import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Avatar, CategoryTag } from './ui.jsx';
import { costLabel, firstName, goingLabel, plural, repeatShort, spotsLabel, whenLabel } from '../lib/format.js';

/**
 * Outing Card from the design: category + time, title, place, then who's going, spots and cost.
 * `compact` is the tighter variant used for the post-form preview. `preview` renders it without a link.
 */
export default function OutingCard({ outing, compact = false, preview = false, showRepeat = false }) {
  const names = outing.going_names || [];
  const distance = typeof outing.distance_mi === 'number'
    ? ` · ${outing.distance_mi < 10 ? outing.distance_mi.toFixed(1) : Math.round(outing.distance_mi)} mi`
    : '';
  const cost = costLabel(outing.estimated_cost);
  const repeats = showRepeat && outing.repeat_days?.length > 0;

  const body = (
    <>
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <CategoryTag>{outing.category || 'Category'}</CategoryTag>
          {outing.host_hosted_count > 0 ? (
            <span className="truncate text-xs font-medium text-muted" title="Outings this host has posted">
              {plural(outing.host_hosted_count, 'outing')} hosted
            </span>
          ) : null}
        </div>
        <span className="shrink-0 text-[13px] font-medium text-muted">{whenLabel(outing.starts_at) || 'Pick a time'}</span>
      </div>
      <h3 className="w-full break-words text-lg font-semibold text-navy">{outing.what || 'What are you doing?'}</h3>
      <div className="flex w-full min-w-0 items-center gap-[6px]">
        <Icon name="pin-14" />
        <span className="truncate text-sm text-muted">{(outing.place_name || 'Where') + distance}</span>
      </div>
      <div className="h-px w-full shrink-0 bg-line" />
      <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0">
            {names.map((name, i) => (
              <Avatar key={`${name}-${i}`} name={name} size={30} className={i < names.length - 1 ? '-mr-1' : ''} />
            ))}
          </div>
          <span className="whitespace-nowrap text-[13px] font-medium text-navy">
            {names.length ? goingLabel(outing) : `${firstName(outing.host_name)} hosting`}
          </span>
        </div>
        <div className="flex items-center gap-[10px] whitespace-nowrap text-[13px]">
          {outing.friends_going > 0 ? (
            <span className="font-semibold text-navy">{plural(outing.friends_going, 'friend')} going</span>
          ) : null}
          <span className="font-semibold text-link">{repeats ? repeatShort(outing.repeat_days) : spotsLabel(outing)}</span>
          {cost ? <span className="font-medium text-muted">{cost}</span> : null}
        </div>
      </div>
    </>
  );

  const classes = `flex w-full flex-col items-start rounded-2xl border border-line bg-surface
    ${compact ? 'gap-[10px] p-[18px]' : 'h-full gap-[14px] p-6'}`;
  if (preview) return <div className={classes}>{body}</div>;
  return (
    <Link to={`/outings/${outing.id}`} className={`${classes} transition hover:border-link/40 hover:shadow-sm`}>
      {body}
    </Link>
  );
}

export function CardGrid({ outings, showRepeat = false, columns = 'md:grid-cols-2' }) {
  return (
    <div className={`grid w-full grid-cols-1 gap-6 ${columns}`}>
      {outings.map((outing) => <OutingCard key={outing.id} outing={outing} showRepeat={showRepeat} />)}
    </div>
  );
}
