import { createContext, useCallback, useContext, useMemo, useReducer, useRef } from 'react';

// Два контекста: стабильные действия (notify/dismiss) и изменяемый список уведомлений,
// чтобы компоненты, которые только показывают уведомления, не перерисовывались.
const NotificationContext = createContext(null);
const NotificationItemsContext = createContext([]);

// Состояние уведомлений управляется через useReducer.
function reducer(state, action) {
  switch (action.type) {
    case 'add':
      return [...state, action.payload].slice(-5);
    case 'remove':
      return state.filter((n) => n.id !== action.id);
    case 'clear':
      return [];
    default:
      return state;
  }
}

export function NotificationProvider({ children }) {
  const [items, dispatch] = useReducer(reducer, []);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    dispatch({ type: 'remove', id });
  }, []);

  // setTimeout: уведомление автоматически скрывается через timeout мс.
  const notify = useCallback(
    (text, kind = 'info', timeout = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      dispatch({ type: 'add', payload: { id, text, kind, timeout } });
      if (timeout > 0) timers.current.set(id, setTimeout(() => dismiss(id), timeout));
      return id;
    },
    [dismiss],
  );

  const actions = useMemo(
    () => ({
      notify,
      dismiss,
      success: (t, ms) => notify(t, 'success', ms),
      error: (t, ms) => notify(t, 'error', ms ?? 6000),
      warning: (t, ms) => notify(t, 'warning', ms),
      clear: () => dispatch({ type: 'clear' }),
    }),
    [notify, dismiss],
  );
  return (
    <NotificationContext.Provider value={actions}>
      <NotificationItemsContext.Provider value={items}>{children}</NotificationItemsContext.Provider>
    </NotificationContext.Provider>
  );
}

export const useNotify = () => useContext(NotificationContext);
export const useNotificationItems = () => useContext(NotificationItemsContext);
