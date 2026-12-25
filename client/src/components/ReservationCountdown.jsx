import { useEffect, useRef, useState } from 'react';
import { timerStore } from '../utils/timerStore.js';
import { formatDuration } from '../utils/time.js';

/**
 * Обратный отсчёт до автоматического снятия брони (setTimeout каждую секунду).
 * Состояние таймера сохраняется в localStorage.
 */
const ReservationCountdown = ({ id, expiresAt, label = '', totalMs = 15 * 60 * 1000, onExpire = () => {} }) => {
  const saved = timerStore.get(id);
  const deadline = new Date(expiresAt || saved?.expiresAt).getTime();
  const [left, setLeft] = useState(() => deadline - Date.now());
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    timerStore.save(id, { expiresAt: new Date(deadline).toISOString(), label });
    let timer;
    const tick = () => {
      const ms = deadline - Date.now();
      setLeft(ms);
      timerStore.save(id, { remainingMs: Math.max(ms, 0) });
      if (ms <= 0) {
        timerStore.remove(id);
        // Небольшая задержка, чтобы сервер успел снять бронь по своему таймеру.
        timer = setTimeout(() => onExpireRef.current(id), 1500);
        return;
      }
      timer = setTimeout(tick, Math.min(1000, ms));
    };
    tick();
    return () => clearTimeout(timer);
  }, [id, deadline, label]);

  const percent = Math.max(0, Math.min(100, (left / totalMs) * 100));
  const urgent = left < 60 * 1000;
  return (
    <span className={`countdown${urgent ? ' countdown--urgent' : ''}${left <= 0 ? ' countdown--expired' : ''}`} title="До автоматического снятия брони">
      <span className="countdown__bar" style={{ width: `${percent}%` }} />
      <span className="countdown__text mono">{left > 0 ? formatDuration(left) : 'бронь снята'}</span>
    </span>
  );
};

export default ReservationCountdown;
