import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getConfig, getToken } from './api.js';

/**
 * Loads `path` and keeps it fresh: refetches every `pollMs` while the tab is visible.
 * Returns { data, error, loading, reload }. `path` may be null to skip.
 */
export function useApi(path, { pollMs = 0 } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path), path });
  const latest = useRef(path);
  latest.current = path;

  const load = useCallback(async (quiet = false) => {
    if (!path) return;
    try {
      const data = await api(path);
      if (latest.current === path) setState({ data, error: null, loading: false, path });
    } catch (error) {
      // A failed background refresh keeps showing what we already have.
      if (latest.current === path) setState((s) => (quiet && s.data && s.path === path ? s : { data: null, error, loading: false, path }));
    }
  }, [path]);

  useEffect(() => {
    if (!path) return undefined;
    setState((s) => (s.path === path ? s : { data: null, error: null, loading: true, path }));
    load();
    if (!pollMs) return undefined;
    const timer = setInterval(() => { if (!document.hidden) load(true); }, pollMs);
    const onVisible = () => { if (!document.hidden) load(true); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [path, pollMs, load]);

  const stale = state.path !== path;
  return {
    data: stale ? null : state.data,
    error: stale ? null : state.error,
    loading: stale ? Boolean(path) : state.loading,
    reload: useCallback(() => load(true), [load]),
  };
}

let supabasePromise;
async function getSupabase() {
  const config = await getConfig();
  if (!config.supabaseUrl || !config.supabaseAnonKey) return null;
  if (!supabasePromise) {
    supabasePromise = import('@supabase/supabase-js').then(({ createClient }) => createClient(
      config.supabaseUrl,
      config.supabaseAnonKey,
      { accessToken: async () => getToken() }, // our session token, so row-level security applies
    ));
  }
  return supabasePromise;
}

/**
 * Live attendee updates through Supabase Realtime when SUPABASE_URL / SUPABASE_ANON_KEY are
 * configured. Without them this does nothing and the page's polling keeps things current.
 */
export function useOutingRealtime(outingId, onChange) {
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    if (!outingId) return undefined;
    let cleanup = null;
    let cancelled = false;
    getSupabase().then((supabase) => {
      if (!supabase || cancelled) return;
      const channel = supabase
        .channel(`outing-${outingId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'outing_members', filter: `outing_id=eq.${outingId}` }, () => callback.current())
        .subscribe();
      cleanup = () => supabase.removeChannel(channel);
    }).catch(() => {});
    return () => { cancelled = true; if (cleanup) cleanup(); };
  }, [outingId]);
}

const GEO_KEY = 'tagalong_geo';

/** Browser geolocation, asked for only when the user wants distance sorting. */
export function useCoords() {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState(null);

  const request = useCallback(() => new Promise((resolve) => {
    if (!navigator.geolocation) {
      setError('This browser does not support location.');
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        try { localStorage.setItem(GEO_KEY, '1'); } catch { /* ignore */ }
        setCoords(next);
        setError(null);
        resolve(next);
      },
      () => {
        try { localStorage.removeItem(GEO_KEY); } catch { /* ignore */ }
        setError('Location is off, so outings are sorted by start time.');
        resolve(null);
      },
      { maximumAge: 300000, timeout: 8000 },
    );
  }), []);

  // If location was allowed before, pick it up again quietly so cards show distances.
  useEffect(() => {
    let allowed = false;
    try { allowed = localStorage.getItem(GEO_KEY) === '1'; } catch { /* ignore */ }
    if (allowed) request();
  }, [request]);

  return { coords, error, request };
}
