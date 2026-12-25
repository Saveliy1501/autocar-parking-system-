import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, onUnauthorized } from '../api/http.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));
  const [config, setConfig] = useState({ googleClientId: null, reservationTtlMinutes: 15, ai: {} });

  const logout = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(logout);
    api.get('/auth/config').then(setConfig).catch(() => {});
    if (!tokenStore.get()) return;
    api
      .get('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => tokenStore.set(null))
      .finally(() => setLoading(false));
  }, [logout]);

  const applySession = useCallback(({ token, user: u }) => {
    tokenStore.set(token);
    setUser(u);
    return u;
  }, []);

  const login = useCallback((username, password) => api.post('/auth/login', { username, password }).then(applySession), [applySession]);
  const register = useCallback((data) => api.post('/auth/register', data).then(applySession), [applySession]);
  const loginWithGoogle = useCallback((credential) => api.post('/auth/google', { credential }).then(applySession), [applySession]);

  const value = useMemo(
    () => ({ user, isAuth: Boolean(user), loading, config, login, register, loginWithGoogle, logout }),
    [user, loading, config, login, register, loginWithGoogle, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
