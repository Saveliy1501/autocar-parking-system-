import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/http.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { Loader, ErrorMessage, DateTimeCell, StatusBadge, Modal } from '../components/ui.jsx';
import { ClientForm, NotifyForm } from '../components/forms.jsx';
import { EVENT_TYPE, PAYMENT_METHOD } from '../utils/labels.js';
import { formatDate, formatMoney } from '../utils/time.js';

export default function ClientDetailPage() {
  const { id } = useParams();
  const notify = useNotify();
  const [client, setClient] = useState(null);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null);

  const load = useCallback(() => {
    api
      .get(`/clients/${id}`)
      .then((c) => {
        setClient(c);
        setError(null);
      })
      .catch(setError);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorMessage error={error} onRetry={load} />;
  if (!client) return <Loader />;

  const save = async (values) => {
    await api.put(`/clients/${id}`, values);
    notify.success('Изменения сохранены');
    setDialog(null);
    load();
  };
  const sendNotify = async (values) => {
    await api.post(`/clients/${id}/notify`, values);
    notify.success('Уведомление отправлено');
    setDialog(null);
    load();
  };

  return (
    <div className="page">
      <nav className="breadcrumbs">
        <Link to="/clients">Клиенты</Link> / <span>{client.fullName}</span>
      </nav>
      <div className="page-head">
        <h1>{client.fullName}</h1>
        <div className="detail__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog('notify')}>
            Уведомить
          </button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setDialog('edit')}>
            Изменить
          </button>
        </div>
      </div>

      <div className="detail">
        <section className="panel">
          <h2 className="panel__title">Данные клиента</h2>
          <dl className="kv">
            <dt>Телефон</dt>
            <dd className="mono">{client.phone}</dd>
            <dt>E-mail</dt>
            <dd>{client.email || '—'}</dd>
            <dt>Паспорт</dt>
            <dd className="mono">{client.passport || '—'}</dd>
            <dt>Дата рождения</dt>
            <dd>{formatDate(client.birthDate)}</dd>
            <dt>Комментарий</dt>
            <dd>{client.comment || '—'}</dd>
            <dt>Добавлен</dt>
            <dd>
              <DateTimeCell value={client.createdAt} />
            </dd>
            <dt>Изменён</dt>
            <dd>
              <DateTimeCell value={client.updatedAt} />
            </dd>
          </dl>
        </section>

        <section className="panel">
          <h2 className="panel__title">Автомобили ({client.cars?.length || 0})</h2>
          <ul className="list">
            {client.cars?.map((car) => (
              <li key={car._id} className="list__item">
                <span className="plate-mini">{car.plate}</span>
                <span>
                  {car.brand} {car.model} {car.color && `· ${car.color}`} {car.year && `· ${car.year}`}
                </span>
              </li>
            ))}
          </ul>
          <h2 className="panel__title">Места ({client.spaces?.length || 0})</h2>
          <ul className="list">
            {client.spaces?.map((s) => (
              <li key={s._id} className="list__item">
                <Link to={`/spaces/${s._id}`}>
                  Место №{s.number} (зона {s.zone})
                </Link>
                <StatusBadge status={s.status} size="sm" />
                <span className={s.paidUntil && new Date(s.paidUntil) < new Date() ? 'text-danger' : 'muted'}>до {formatDate(s.paidUntil)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2 className="panel__title">Оплаты</h2>
          <table className="table">
            <tbody>
              {client.payments.map((p) => (
                <tr key={p._id}>
                  <td>
                    <DateTimeCell value={p.paidAt} compact />
                  </td>
                  <td>№{p.space?.number}</td>
                  <td>{p.months} мес.</td>
                  <td className="num mono">{formatMoney(p.amount)}</td>
                  <td>{PAYMENT_METHOD[p.method]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h2 className="panel__title">События</h2>
          <ul className="timeline">
            {client.events.map((e) => (
              <li key={e._id} className={`timeline__item timeline__item--${e.severity}`}>
                <span className="tag">{EVENT_TYPE[e.type]}</span> {e.message}
                <DateTimeCell value={e.createdAt} compact />
              </li>
            ))}
          </ul>
        </section>
      </div>

      {dialog === 'edit' && (
        <Modal title={client.fullName} onClose={() => setDialog(null)} wide>
          <ClientForm initial={client} onSubmit={save} onCancel={() => setDialog(null)} />
        </Modal>
      )}
      {dialog === 'notify' && (
        <Modal title="Уведомление клиенту" onClose={() => setDialog(null)}>
          <NotifyForm client={client} onSubmit={sendNotify} onCancel={() => setDialog(null)} />
        </Modal>
      )}
    </div>
  );
}
