// Who is signed in (ADR-4). On start it swaps a stored refresh token for a new
// session; sign-in, sign-up, invitations and the landing page's demo cards all
// end in the same place. `users` holds names for showing who did what.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, hasStoredSession, refreshSession, setSignedOutHandler, storeSession } from './api.js';
import { readSetting } from './storage.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  // 'starting' until we know whether a stored session is still valid.
  const [state, setState] = useState(() => ({ status: hasStoredSession() ? 'starting' : 'out', user: null }));
  const [users, setUsers] = useState([]);

  const signedIn = useCallback((session) => {
    storeSession(session);
    setState({ status: 'in', user: session.user });
    return session.user;
  }, []);

  const signOut = useCallback(async () => {
    const refreshToken = readSetting('refresh', null);
    storeSession(null);
    setState({ status: 'out', user: null });
    setUsers([]);
    if (refreshToken) {
      await api('learning', '/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }).catch(
        () => {},
      );
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => setState({ status: 'out', user: null }));
    if (!hasStoredSession()) return;
    refreshSession()
      .then((session) =>
        setState(session ? { status: 'in', user: session.user } : { status: 'out', user: null }),
      )
      // A network problem at start: show the public pages; the next call retries.
      .catch(() => setState({ status: 'out', user: null }));
  }, []);

  // Names for "who did this", of the people the signed-in user may see.
  useEffect(() => {
    if (state.status !== 'in') return;
    api('learning', '/people')
      .then((r) => setUsers(r.items))
      .catch(() => setUsers([]));
  }, [state.status, state.user?.id]);

  const user = state.user;
  const is = (...roles) => Boolean(user) && user.roles.some((r) => roles.includes(r));
  const nameOf = (id) => users.find((u) => u.id === id)?.name ?? (id === user?.id ? user.name : id);

  const value = {
    status: state.status,
    user,
    users,
    is,
    nameOf,
    signOut,
    login: async (email, password) =>
      signedIn(
        await api('learning', '/auth/login', { method: 'POST', body: { email, password }, auth: false }),
      ),
    demoLogin: async (userId) =>
      signedIn(await api('learning', '/auth/demo', { method: 'POST', body: { userId }, auth: false })),
    signup: async (form) => {
      const result = await api('learning', '/auth/signup', { method: 'POST', body: form, auth: false });
      if (result.pending) return { pending: true };
      signedIn(result);
      return { pending: false };
    },
    acceptInvite: async (body) =>
      signedIn(await api('learning', '/auth/accept-invite', { method: 'POST', body, auth: false })),
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
