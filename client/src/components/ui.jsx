// Небольшие презентационные компоненты (стрелочные функции, значения props по умолчанию).
import { useEffect } from 'react';
import { formatLocal, formatUtc } from '../utils/time.js';
import { SPACE_STATUS, CAMERA_STATUS, AI_MODE } from '../utils/labels.js';

// Индикатор статуса (цветная точка + подпись).
export const StatusBadge = ({ status, kind = 'space', size = 'md' }) => {
  const labels = kind === 'camera' ? CAMERA_STATUS : SPACE_STATUS;
  return (
    <span className={`status-badge status-badge--${status} status-badge--${size}`}>
      <span className="status-badge__dot" aria-hidden="true" />
      {labels[status] || status}
    </span>
  );
};

// Дата в часовом поясе пользователя и в UTC.
export const DateTimeCell = ({ value, compact = false }) =>
  value ? (
    <span className={`datetime${compact ? ' datetime--compact' : ''}`} title={`UTC: ${formatUtc(value, true)}`}>
      <span className="datetime__local">{formatLocal(value)}</span>
      <span className="datetime__utc">UTC {formatUtc(value)}</span>
    </span>
  ) : (
    <span className="muted">—</span>
  );

export const Loader = ({ text = 'Загрузка…' }) => (
  <div className="loader" role="status">
    <span className="loader__spinner" aria-hidden="true" />
    {text}
  </div>
);

export const EmptyState = ({ title = 'Нет данных', hint = '' }) => (
  <div className="empty-state">
    <div className="empty-state__title">{title}</div>
    {hint && <div className="empty-state__hint">{hint}</div>}
  </div>
);

export const ErrorMessage = ({ error, onRetry }) =>
  error ? (
    <div className="alert alert--error" role="alert">
      <span>{error.message || String(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn--sm btn--ghost" onClick={onRetry}>
          Повторить
        </button>
      )}
    </div>
  ) : null;

export const ProgressBar = ({ value = 0, label = '', variant = 'accent' }) => (
  <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <div className={`progress__fill progress__fill--${variant}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    <span className="progress__label">{label || `${value}%`}</span>
  </div>
);

export const StatCard = ({ label, value, hint = '', tone = 'default' }) => (
  <div className={`stat-card stat-card--${tone}`}>
    <div className="stat-card__value">{value}</div>
    <div className="stat-card__label">{label}</div>
    {hint && <div className="stat-card__hint">{hint}</div>}
  </div>
);

// Поле формы с подписью и сообщением об ошибке.
export const FormField = ({ label, error, hint = '', htmlFor, required = false, children }) => (
  <div className={`form-field${error ? ' form-field--invalid' : ''}`}>
    <label className="form-field__label" htmlFor={htmlFor}>
      {label}
      {required && <span className="form-field__required"> *</span>}
    </label>
    {children}
    {error ? <div className="form-field__error">{error}</div> : hint && <div className="form-field__hint">{hint}</div>}
  </div>
);

// Модальное окно: закрывается по Escape (onKeyDown на документе) и по клику на подложку.
export const Modal = ({ title, onClose, children, wide = false }) => {
  useEffect(() => {
    const handleKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', handleKey);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal__dialog${wide ? ' modal__dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal__header">
          <h2 className="modal__title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
};

export const ModeBadge = ({ mode }) => (
  <span className={`mode-badge mode-badge--${mode === 'intertraff' ? 'live' : 'demo'}`}>
    {AI_MODE[mode] || 'Не настроено'}
  </span>
);
