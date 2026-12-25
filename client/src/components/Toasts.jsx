import { useNotify, useNotificationItems } from '../context/NotificationContext.jsx';

// Всплывающие уведомления (скрываются автоматически через setTimeout в NotificationContext).
const Toasts = () => {
  const { dismiss } = useNotify();
  const items = useNotificationItems();
  return (
    <div className="toasts" aria-live="polite">
      {items.map((n) => (
        <div key={n.id} className={`toast toast--${n.kind}`} role="status">
          <span className="toast__text">{n.text}</span>
          <button type="button" className="toast__close" onClick={() => dismiss(n.id)} aria-label="Скрыть">
            ×
          </button>
          {n.timeout > 0 && <span className="toast__timer" style={{ animationDuration: `${n.timeout}ms` }} />}
        </div>
      ))}
    </div>
  );
};

export default Toasts;
