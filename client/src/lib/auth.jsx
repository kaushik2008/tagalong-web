import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, groups: [], notifications: [], loading: Boolean(getToken()) });

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setState({ user: null, groups: [], notifications: [], loading: false });
      return null;
    }
    try {
      const me = await api('/me');
      setState({ ...me, loading: false });
      return me.user;
    } catch {
      setState((s) => ({ ...s, user: getToken() ? s.user : null, loading: false }));
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const onSignedOut = () => setState({ user: null, groups: [], notifications: [], loading: false });
    window.addEventListener('tagalong:signed-out', onSignedOut);
    return () => window.removeEventListener('tagalong:signed-out', onSignedOut);
  }, []);

  const value = useMemo(() => ({
    ...state,
    refresh,
    async signIn(token) {
      setToken(token);
      return refresh();
    },
    signOut() {
      setToken(null);
      setState({ user: null, groups: [], notifications: [], loading: false });
    },
  }), [state, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
