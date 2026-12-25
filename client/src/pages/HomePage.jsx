import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatCard, Loader, ErrorMessage, ProgressBar } from '../components/ui.jsx';
import SpaceCard from '../components/SpaceCard.jsx';
import TimeInfo from '../components/TimeInfo.jsx';
import { formatMoney } from '../utils/time.js';
import { AI_MODE } from '../utils/labels.js';

export default function HomePage() {
  const { isAuth, user, config } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/stats/public'),
      api.get('/spaces', { status: 'free', sort: 'price', limit: 4 }),
      isAuth ? api.get('/stats/private') : Promise.resolve(null),
    ])
      .then(([pub, free, priv]) => !cancelled && setData({ pub, free: free.items, priv }))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [isAuth]);

  return (
    <div className="page home">
      <section className="hero">
        <div className="hero__text">
          <p className="hero__eyebrow mono">AUTOCAR · 24/7 · ОТАПЛИВАЕМАЯ</p>
          <h1 className="hero__title">Закрытая автостоянка с автоматизированной системой наблюдения</h1>
          <p className="hero__lead">
            Контролируем все выходы из комплекса, сохраняем ваше время на прогрев автомобиля и защищаем его от погодных условий.
            Оплата места — ежемесячно, въезд — автоматически по распознаванию номера.
          </p>
          <div className="hero__actions">
            <Link to="/spaces" className="btn btn--primary">
              Выбрать место
            </Link>
            <Link to="/monitor" className="btn btn--ghost">
              Схема стоянки
            </Link>
            {!isAuth && (
              <Link to="/login" className="btn btn--ghost">
                Вход для персонала
              </Link>
            )}
          </div>
        </div>
        <div className="hero__panel panel">
          {isAuth && <p>Здравствуйте, {user.displayName}!</p>}
          <TimeInfo />
          <ul className="hero__features">
            <li>Распознавание номеров: {AI_MODE[config.ai?.plateRecognition] || '—'}</li>
            <li>Бронь без оплаты снимается через {config.reservationTtlMinutes} мин</li>
          </ul>
        </div>
      </section>

      <ErrorMessage error={error} />
      {!data && !error && <Loader />}
      {data && (
        <>
          <section className="stats-row">
            <StatCard label="Всего мест" value={data.pub.total} />
            <StatCard label="Свободно" value={data.pub.statuses.free} tone="success" />
            <StatCard label="Занято" value={data.pub.statuses.occupied} tone="danger" />
            <StatCard label="Цена, BYN/мес" value={data.pub.price ? `${data.pub.price.min}–${data.pub.price.max}` : '—'} hint={data.pub.price ? `средняя ${data.pub.price.avg}` : ''} />
            {data.priv && (
              <>
                <StatCard label="Клиентов" value={data.priv.clients} tone="info" />
                <StatCard label="Выручка за месяц" value={formatMoney(data.priv.revenueThisMonth)} tone="success" />
                <StatCard label="Должников" value={data.priv.debtors} tone={data.priv.debtors ? 'danger' : 'default'} />
                <StatCard label="Событий за 24 ч" value={data.priv.eventsLast24h} />
              </>
            )}
          </section>

          <section className="panel">
            <h2 className="panel__title">Свободные места по зонам</h2>
            <div className="zone-bars">
              {data.pub.zones.map((z) => (
                <div key={z.zone} className="zone-bars__row">
                  <span className="zone-bars__label mono">Зона {z.zone}</span>
                  <ProgressBar value={Math.round((z.free / z.total) * 100)} label={`${z.free} из ${z.total} свободно`} variant="success" />
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="section-head">
              <h2>Самые доступные свободные места</h2>
              <Link to="/spaces?status=free">Все свободные →</Link>
            </div>
            <div className="card-grid">
              {data.free.map((s) => (
                <SpaceCard key={s._id} space={s} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
