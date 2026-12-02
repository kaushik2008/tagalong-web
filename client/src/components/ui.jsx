import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { initials } from '../lib/format.js';

const BUTTON = {
  primary: 'bg-gold text-navy rounded-[10px] px-5 py-3 text-[15px] border border-transparent hover:brightness-95',
  secondary: 'bg-surface text-navy rounded-[10px] px-5 py-3 text-[15px] border border-line hover:bg-subtle',
  danger: 'bg-surface text-danger rounded-[10px] px-5 py-3 text-[15px] border border-danger hover:bg-danger/5',
  'small-primary': 'bg-gold text-navy rounded-lg px-[14px] py-2 text-sm border border-transparent hover:brightness-95',
  'small-secondary': 'bg-surface text-navy rounded-lg px-[14px] py-2 text-sm border border-line hover:bg-subtle',
};

/** Button/Primary, Secondary, Danger, Small Primary, Small Secondary. Renders a Link when `to` is set. */
export function Button({ variant = 'primary', to, className = '', children, ...rest }) {
  const classes = `inline-flex items-center justify-center whitespace-nowrap font-semibold transition
    disabled:opacity-60 ${BUTTON[variant]} ${className}`;
  if (to) return <Link to={to} className={classes} {...rest}>{children}</Link>;
  return <button type="button" className={classes} {...rest}>{children}</button>;
}

/** Chip/Default and Chip/Selected. */
export function Chip({ selected = false, className = '', children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-full border px-[14px] py-[7px] text-sm
        text-navy transition ${selected
        ? 'border-selected bg-selected font-semibold'
        : 'border-line bg-surface font-medium hover:bg-subtle'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function CategoryTag({ children }) {
  return (
    <span className="inline-flex shrink-0 rounded-full bg-subtle px-[10px] py-1 text-xs font-semibold text-navy">
      {children}
    </span>
  );
}

const AVATAR_TEXT = { 30: 'text-[13px]', 36: 'text-[13px]', 40: 'text-[13px]', 48: 'text-base', 96: 'text-[32px]' };

/** Initials avatar. `label` overrides the computed initials (group badges). */
export function Avatar({ name, label, size = 36, gold = false, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border-2 font-semibold text-navy
        ${size >= 96 ? 'rounded-full' : 'rounded-[18px]'}
        ${gold ? 'border-sidebar-surface bg-gold' : 'border-surface bg-subtle'}
        ${AVATAR_TEXT[size] || 'text-[13px]'} ${className}`}
      style={{ width: size, height: size }}
    >
      {label || initials(name)}
    </span>
  );
}

/** Form Field: label above a bordered input. Pass `children` to replace the input. */
export function Field({ label, hint, className = '', children, ...input }) {
  return (
    <label className={`flex min-w-0 flex-col gap-[6px] py-[6px] ${className}`}>
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children || <input className={INPUT} {...input} />}
      {hint ? <span className="text-[13px] text-muted">{hint}</span> : null}
    </label>
  );
}

export const INPUT = `w-full rounded-[10px] border border-line bg-surface px-[14px] py-3 text-[15px] text-navy
  outline-none focus:border-link disabled:bg-subtle disabled:text-muted`;

/** List Row: avatar, two lines of text, and a trailing action. */
export function ListRow({ name, label, subtitle, to, roomy = false, children }) {
  const text = (
    <>
      <Avatar name={name} label={label} size={40} />
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="truncate text-[15px] font-semibold text-navy">{name}</span>
        {subtitle ? <span className="truncate text-[13px] text-muted">{subtitle}</span> : null}
      </span>
    </>
  );
  return (
    <div className={`flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 ${roomy ? 'py-6' : 'py-3'}`}>
      {to
        ? <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">{text}</Link>
        : <div className="flex min-w-0 flex-1 items-center gap-3">{text}</div>}
      {children}
    </div>
  );
}

/** Small text action used at the end of list rows ("Remove", "Add friend", "View"). */
export function RowAction({ to, className = '', children, ...rest }) {
  const classes = `shrink-0 whitespace-nowrap text-sm font-semibold text-link hover:underline disabled:opacity-60 disabled:no-underline ${className}`;
  if (to) return <Link to={to} className={classes}>{children}</Link>;
  if (!rest.onClick) return <span className={`shrink-0 whitespace-nowrap text-sm font-semibold text-link ${className}`}>{children}</span>;
  return <button type="button" className={classes} {...rest}>{children}</button>;
}

export function BackLink({ to, onClick, children }) {
  const classes = 'inline-flex items-center gap-1 self-start text-sm font-medium text-link hover:underline';
  const inner = <><Icon name="chev-left" />{children}</>;
  if (to) return <Link to={to} className={classes}>{inner}</Link>;
  return <button type="button" onClick={onClick} className={classes}>{inner}</button>;
}

/** Segmented control ("Explore | Friends & Groups", "Hosted | Joined"). */
export function Tabs({ value, onChange, options, label }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex gap-1 self-start rounded-xl border border-line bg-surface p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={`whitespace-nowrap rounded-[9px] px-4 py-2 text-sm font-semibold transition
            ${value === option.value ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, back, children }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-col gap-1">
        {back}
        <h1 className="text-[28px] font-bold text-navy">{title}</h1>
        {subtitle ? <p className="text-[15px] text-muted">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-3">{children}</div> : null}
    </header>
  );
}

export function Panel({ className = '', children }) {
  return <section className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>{children}</section>;
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <p role="alert" className="text-sm font-medium text-danger">{children}</p>;
}

/** Loading, error and empty states for a page-level fetch. */
export function LoadState({ loading, error, onRetry }) {
  if (loading) return <p className="py-10 text-[15px] text-muted">Loading…</p>;
  if (error) {
    return (
      <Panel className="flex flex-col items-start gap-3">
        <p className="text-[15px] text-navy">{error.status === 404 ? "This isn't available. It may be private, cancelled or gone." : error.message}</p>
        {error.status === 404
          ? <Button variant="small-secondary" to="/">Back to feed</Button>
          : <Button variant="small-secondary" onClick={onRetry}>Try again</Button>}
      </Panel>
    );
  }
  return null;
}

export function EmptyState({ title, children }) {
  return (
    <div className="flex w-full flex-col items-start gap-3 rounded-2xl border border-dashed border-line px-6 py-8">
      <p className="text-[17px] font-semibold text-navy">{title}</p>
      {children}
    </div>
  );
}
