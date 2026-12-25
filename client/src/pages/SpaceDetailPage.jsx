import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotificationContext.jsx';
import { StatusBadge, DateTimeCell, Loader, ErrorMessage, Modal } from '../components/ui.jsx';
import { SpaceForm, ReserveForm, ViolationForm } from '../components/forms.jsx';
import ReservationCountdown from '../components/ReservationCountdown.jsx';
import { SPACE_TYPE, PAYMENT_METHOD, fullName } from '../utils/labels.js';
import { formatMoney, formatDate, formatLocal } from '../utils/time.js';

// Карточка (детальный просмотр) парковочного места.
export default function SpaceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuth, config } = useAuth();
  const notify = useNotify();
  const [space, setSpace] = useState(null);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null); // 'edit' | 'reserve' | 'violation'

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([api.get(`/spaces/${id}`), isAuth ? api.get('/payments', { space: id, limit: 20 }) : Promise.resolve({ items: [] })]);
      setSpace(s);
      setPayments(p.items);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [id, isAuth]);

  useEffect(() => {
    load();
  }, [load]);

  // Универсальный обработчик действий с передачей параметров.
  const runAction = (path, body, message) => async () => {
    try {
      await api.post(`/spaces/${id}/${path}`, body);
      notify.success(message);
      load();
    } catch (err) {
      notify.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Удалить место №${space.number}?`)) return;
    try {
      await api.del(`/spaces/${id}`);
      notify.success(`Место №${space.number} удалено`);
      navigate('/spaces');
    } catch (err) {
      notify.error(err.message);
    }
  };

  const save = async (values) => {
    await api.put(`/spaces/${id}`, values);
    notify.success('Изменения сохранены');
    setDialog(null);
    load();
  };

  const reserve = async (clientId) => {
    await api.post(`/spaces/${id}/reserve`, { clientId });
    notify.success(`Место забронировано на ${config.reservationTtlMinutes} мин`);
    setDialog(null);
    load();
  };

  // onViolation
  const onViolation = async (values) => {
    await api.post('/access/violation', values);
    notify.warning('Нарушение зафиксировано в журнале');
    setDialog(null);
  };

  if (error) return <ErrorMessage error={error} onRetry={load} />;
  if (!space) return <Loader />;

  const debt = ['rented', 'occupied'].includes(space.status) && !space.isPaid;

  return (
    <div className="page">
      <nav className="breadcrumbs">
        <Link to="/spaces">Каталог мест</Link> / <span>Место №{space.number}</span>
      </nav>

      <div className="detail">
        <section className={`panel detail__main space-hero space-hero--${space.status}`}>
          <div className="space-hero__number mono">{String(space.number).padStart(3, '0')}</div>
          <div className="space-hero__info">
            <StatusBadge status={space.status} />
            <h1>
              Место №{space.number}, зона {space.zone}
            </h1>
            <p className="muted">{space.description || 'Без описания'}</p>
          </div>
        </section>

        <section className="panel">
          <h2 className="panel__title">Характеристики</h2>
          <dl className="kv">
            <dt>Тип</dt>
            <dd>{SPACE_TYPE[space.type]}</dd>
            <dt>Уровень</dt>
            <dd>{space.level}</dd>
            <dt>Стоимость</dt>
            <dd className="mono">{formatMoney(space.price)} / месяц</dd>
            <dt>Оплачено до</dt>
            <dd className={debt ? 'text-danger' : ''}>
              {formatDate(space.paidUntil)} {debt && '— задолженность'}
            </dd>
            {isAuth && (
              <>
                <dt>Клиент</dt>
                <dd>{space.client ? <Link to={`/clients/${space.client._id}`}>{fullName(space.client)}</Link> : '—'}</dd>
                <dt>Автомобиль на месте</dt>
                <dd>
                  {space.currentCar ? (
                    <>
                      <span className="plate-mini">{space.currentCar.plate}</span> {space.currentCar.brand} {space.currentCar.model}
                      <div className="muted">с {formatLocal(space.occupiedSince)}</div>
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
              </>
            )}
            {!isAuth && space.client && (
              <>
                <dt>Аренда</dt>
                <dd>Место арендовано (данные клиента доступны после входа)</dd>
              </>
            )}
            <dt>Добавлено</dt>
            <dd>
              <DateTimeCell value={space.createdAt} />
            </dd>
            <dt>Изменено</dt>
            <dd>
              <DateTimeCell value={space.updatedAt} />
            </dd>
          </dl>
        </section>

        {isAuth && space.reservation && (
          <section className="panel panel--warning">
            <h2 className="panel__title">Активная бронь</h2>
            <p>
              Клиент: <strong>{fullName(space.reservation.client)}</strong>. Создана: <DateTimeCell value={space.reservation.createdAt} compact />
            </p>
            <ReservationCountdown id={space.reservation._id} expiresAt={space.reservation.expiresAt} label={`Место №${space.number}`} totalMs={config.reservationTtlMinutes * 60000} onExpire={load} />
            <div className="detail__actions">
              <Link className="btn btn--primary btn--sm" to={`/billing?space=${space._id}&client=${space.reservation.client._id}`}>
                Перейти к оплате
              </Link>
              <button type="button" className="btn btn--ghost btn--sm" onClick={runAction('cancel-reservation', {}, 'Бронь отменена')}>
                Отменить бронь
              </button>
            </div>
          </section>
        )}

        {isAuth ? (
          <section className="panel">
            <h2 className="panel__title">Действия</h2>
            <div className="detail__actions">
              {space.status === 'free' && (
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setDialog('reserve')}>
                  Забронировать
                </button>
              )}
              {space.status !== 'maintenance' && (
                <Link className="btn btn--ghost btn--sm" to={`/billing?space=${space._id}${space.client ? `&client=${space.client._id}` : ''}`}>
                  Оплата
                </Link>
              )}
              {['free', 'rented'].includes(space.status) && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={runAction('maintenance', { enable: true }, 'Место переведено на обслуживание')}>
                  На обслуживание
                </button>
              )}
              {space.status === 'maintenance' && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={runAction('maintenance', { enable: false }, 'Обслуживание завершено')}>
                  Завершить обслуживание
                </button>
              )}
              {space.status === 'rented' && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={(e) => window.confirm('Прекратить аренду места?') && runAction('release', {}, 'Аренда прекращена')(e)}
                >
                  Прекратить аренду
                </button>
              )}
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog('edit')}>
                Изменить
              </button>
              <button type="button" className="btn btn--danger-ghost btn--sm" onClick={() => setDialog('violation')}>
                Нарушение
              </button>
              <button type="button" className="btn btn--danger-ghost btn--sm" onClick={handleDelete}>
                Удалить
              </button>
            </div>
          </section>
        ) : (
          <section className="panel">
            <p>
              Чтобы забронировать место, <Link to="/login">войдите в систему</Link> или обратитесь к оператору стоянки.
            </p>
          </section>
        )}

        {isAuth && (
          <section className="panel">
            <h2 className="panel__title">История оплат места</h2>
            {payments.length === 0 ? (
              <p className="muted">Оплат нет</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Клиент</th>
                    <th>Период</th>
                    <th className="num">Сумма</th>
                    <th>Способ</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <DateTimeCell value={p.paidAt} compact />
                      </td>
                      <td>{fullName(p.client)}</td>
                      <td>
                        {formatDate(p.periodStart)} – {formatDate(p.periodEnd)}
                      </td>
                      <td className="num mono">{formatMoney(p.amount)}</td>
                      <td>{PAYMENT_METHOD[p.method]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
      </div>

      {dialog === 'edit' && (
        <Modal title={`Место №${space.number}`} onClose={() => setDialog(null)}>
          <SpaceForm initial={space} onSubmit={save} onCancel={() => setDialog(null)} />
        </Modal>
      )}
      {dialog === 'reserve' && (
        <Modal title="Бронирование места" onClose={() => setDialog(null)}>
          <ReserveForm space={space} ttlMinutes={config.reservationTtlMinutes} onSubmit={reserve} onCancel={() => setDialog(null)} />
        </Modal>
      )}
      {dialog === 'violation' && (
        <Modal title="Фиксация нарушения" onClose={() => setDialog(null)}>
          <ViolationForm space={space} onSubmit={onViolation} onCancel={() => setDialog(null)} />
        </Modal>
      )}
    </div>
  );
}
