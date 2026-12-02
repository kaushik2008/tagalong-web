import { Link, NavLink, Outlet } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Avatar, Button } from './ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { shortName } from '../lib/format.js';

function Logo({ small = false }) {
  return (
    <Link to="/" className="flex items-center gap-[10px]">
      <span className={`flex items-center justify-center rounded-[10px] bg-gold font-bold text-navy ${small ? 'size-8 text-[13px]' : 'size-9 text-[15px]'}`}>TA</span>
      <span className={`font-bold text-white ${small ? 'text-lg' : 'text-xl'}`}>TagAlong</span>
    </Link>
  );
}

function useNav() {
  const { user } = useAuth();
  return [
    { to: '/', label: 'Feed', icon: 'home', end: true },
    { to: '/groups', label: 'Groups', icon: 'users' },
    { to: '/friends', label: 'Friends', icon: 'userplus' },
    { to: `/profile/${user.id}`, label: 'Profile', icon: 'user' },
  ];
}

function Sidebar() {
  const { user, signOut } = useAuth();
  const nav = useNav();
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col gap-[6px] border-r border-sidebar-surface bg-navy px-5 pb-6 pt-7 lg:flex">
      <div className="pb-[18px]"><Logo /></div>
      <Button to="/new" className="w-full">+ Post an outing</Button>
      <div className="h-[14px] shrink-0" />
      <nav className="flex flex-col gap-[6px]" aria-label="Main">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `flex items-center gap-3 rounded-[10px] px-3 py-[10px] text-[15px] transition
              ${isActive ? 'bg-sidebar-active font-semibold text-white' : 'font-medium text-sidebar-muted hover:bg-sidebar-surface'}`}
          >
            {({ isActive }) => (
              <>
                <Icon name={item.icon} tint className={isActive ? 'text-gold' : 'text-sidebar-muted'} />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="min-h-px flex-1" />
      <div className="flex items-center gap-[10px] rounded-xl bg-sidebar-surface p-3">
        <Avatar name={user.name} size={36} gold />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-white">{shortName(user.name)}</span>
          <span className="truncate text-xs text-sidebar-muted" title={user.email}>{user.email}</span>
        </div>
      </div>
      <button type="button" onClick={signOut} className="self-start px-3 pt-1 text-xs font-medium text-sidebar-muted hover:text-white">
        Sign out
      </button>
    </aside>
  );
}

function MobileBars() {
  const nav = useNav();
  const { signOut } = useAuth();
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-navy px-4 py-3 lg:hidden">
        <Logo small />
        <div className="flex items-center gap-3">
          <button type="button" onClick={signOut} className="text-xs font-medium text-sidebar-muted">Sign out</button>
          <Button to="/new" variant="small-primary">+ Post</Button>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-sidebar-surface bg-navy pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `flex flex-1 flex-col items-center gap-1 py-2 text-[11px]
              ${isActive ? 'font-semibold text-white' : 'font-medium text-sidebar-muted'}`}
          >
            {({ isActive }) => (
              <>
                <Icon name={item.icon} tint className={isActive ? 'text-gold' : 'text-sidebar-muted'} />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

function Notices() {
  const { notifications, refresh } = useAuth();
  if (!notifications?.length) return null;
  const dismiss = async () => {
    await api('/notifications/read', { method: 'POST' }).catch(() => {});
    refresh();
  };
  return (
    <div role="status" className="flex items-start justify-between gap-4 rounded-[14px] bg-selected px-4 py-[14px]">
      <ul className="flex min-w-0 flex-col gap-1">
        {notifications.map((n) => <li key={n.id} className="text-sm font-medium text-navy">{n.message}</li>)}
      </ul>
      <button type="button" onClick={dismiss} className="shrink-0 text-sm font-semibold text-link hover:underline">Dismiss</button>
    </div>
  );
}

/** App shell: navy sidebar on desktop, top bar + bottom tabs on phones. */
export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-page lg:flex-row">
      <Sidebar />
      <MobileBars />
      <main className="flex min-w-0 flex-1 flex-col gap-6 px-4 pb-24 pt-6 lg:px-10 lg:py-8">
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6">
          <Notices />
          <Outlet />
        </div>
      </main>
    </div>
  );
}
