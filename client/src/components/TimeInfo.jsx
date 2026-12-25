import { useEffect, useState } from 'react';
import { userTimeZone, utcOffsetLabel, formatLongDate } from '../utils/time.js';


const TimeInfo = ({ compact = false }) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => clearTimeout(timer);
  }, []);

  const tz = userTimeZone();
  const local = now.toLocaleTimeString('ru-RU', { timeZone: tz });
  const utc = now.toLocaleTimeString('ru-RU', { timeZone: 'UTC' });

  if (compact) {
    return (
      <div className="time-info time-info--compact" title={`${tz} (${utcOffsetLabel(now)})`}>
        <span className="time-info__clock">{local}</span>
        <span className="time-info__utc">UTC {utc}</span>
      </div>
    );
  }
  return (
    <div className="time-info">
      <div>
        <span className="muted">Часовой пояс: </span>
        <strong>{tz}</strong> <span className="mono">({utcOffsetLabel(now)})</span>
      </div>
      <div>
        <span className="muted">Сегодня: </span>
        {formatLongDate(now)}
      </div>
      <div className="mono">
        Местное время {local} · UTC {utc}
      </div>
    </div>
  );
};

export default TimeInfo;
