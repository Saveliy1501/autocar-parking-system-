import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/http.js';
import { useForm } from '../hooks/useForm.js';
import { useResourceList } from '../hooks/useResourceList.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { validatePayment } from '../utils/validation.js';
import { fullName, shortName, PAYMENT_METHOD } from '../utils/labels.js';
import { formatMoney, formatDate } from '../utils/time.js';
import { timerStore } from '../utils/timerStore.js';
import { FormField, DateTimeCell, Modal, StatCard, Loader, EmptyState, ErrorMessage } from './ui.jsx';
import SearchSortBar from './SearchSortBar.jsx';
import ReservationCountdown from './ReservationCountdown.jsx';
import { NotifyForm } from './forms.jsx';

const SORT_OPTIONS = [
  { value: 'paidAt', label: 'Дата оплаты' },
  { value: 'amount', label: 'Сумма' },
  { value: 'months', label: 'Период (мес.)' },
  { value: 'periodEnd', label: 'Оплачено до' },
  { value: 'updatedAt', label: 'Дата изменения' },
];

/**
 * BillingManager — управление оплатами (функциональный компонент со стрелочной функцией).
 * Обработчики: onPayment (новая оплата), onCustomerNotify (уведомление должнику).
 */
const BillingManager = ({ onPayment = () => {}, onCustomerNotify = () => {}, initialSpaceId = '', initialClientId = '', ttlMinutes = 15 }) => {
  const notify = useNotify();
  const [refs, setRefs] = useState({ clients: [], spaces: [], reservations: [], loading: true, error: null });
  const [notifyTarget, setNotifyTarget] = useState(null);
  const [editPayment, setEditPayment] = useState(null);
  const restoredTimers = useMemo(() => Object.keys(timerStore.all()).length, []);

  const payments = useResourceList('/payments', { initialSort: 'paidAt', initialOrder: 'desc' });

  const form = useForm({ clientId: initialClientId, spaceId: initialSpaceId, months: 1, method: 'card', note: '' }, validatePayment);
  const { values, errors, submitting, fieldProps, handleSubmit, setValues } = form;

  // Promise.all: параллельная загрузка справочников (клиенты, места, активные брони).
  const loadRefs = useCallback(async () => {
    try {
      const [clients, spaces, reservations] = await Promise.all([
        api.get('/clients', { limit: 500, sort: 'lastName' }),
        api.get('/spaces', { limit: 500, sort: 'number' }),
        api.get('/reservations', { status: 'pending', sort: 'expiresAt' }),
      ]);
      timerStore.retain(reservations.items.map((r) => r._id));
      setRefs({ clients: clients.items, spaces: spaces.items, reservations: reservations.items, loading: false, error: null });
    } catch (err) {
      setRefs((r) => ({ ...r, loading: false, error: err }));
    }
  }, []);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  // Если место предвыбрано и закреплено за клиентом — подставляем клиента.
  useEffect(() => {
    if (!values.spaceId || values.clientId) return;
    const space = refs.spaces.find((s) => s._id === values.spaceId);
    const res = refs.reservations.find((r) => r.space?._id === values.spaceId);
    const clientId = res?.client?._id || space?.client?._id;
    if (clientId) setValues((v) => ({ ...v, clientId }));
  }, [values.spaceId, values.clientId, refs, setValues]);

  // Места, доступные для оплаты выбранным клиентом: его места и свободные/его брони.
  const availableSpaces = useMemo(
    () =>
      refs.spaces.filter((s) => {
        if (s.status === 'maintenance') return false;
        if (!s.client) return s.status === 'free';
        return !values.clientId || s.client._id === values.clientId;
      }),
    [refs.spaces, values.clientId],
  );

  const selectedSpace = refs.spaces.find((s) => s._id === values.spaceId);
  const months = Number(values.months) || 0;
  const amount = selectedSpace && months >= 1 && months <= 12 ? selectedSpace.price * months : 0;

  const debtors = useMemo(
    () => refs.spaces.filter((s) => ['rented', 'occupied'].includes(s.status) && !s.isPaid && s.client),
    [refs.spaces],
  );

  const submitPayment = handleSubmit(
    async (v) => {
      const payment = await api.post('/payments', { ...v, months: Number(v.months) });
      notify.success(`Оплата ${formatMoney(payment.amount)} за место №${payment.space.number} принята`);
      onPayment(payment);
      form.reset({ clientId: '', spaceId: '', months: 1, method: 'card', note: '' });
      await Promise.all([loadRefs(), payments.reload()]);
    },
    (err) => notify.error(err.message),
  );

  // onClick с параметром: «Оплатить» бронь — заполняет форму.
  const payReservation = (r) => {
    setValues({ clientId: r.client._id, spaceId: r.space._id, months: 1, method: 'card', note: 'Оплата брони' });
    document.getElementById('payment-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const cancelReservation = async (r) => {
    if (!window.confirm(`Отменить бронь места №${r.space.number}?`)) return;
    try {
      await api.post(`/spaces/${r.space._id}/cancel-reservation`);
      timerStore.remove(r._id);
      notify.warning(`Бронь места №${r.space.number} отменена`);
      loadRefs();
    } catch (err) {
      notify.error(err.message);
    }
  };

  const handleExpire = useCallback(() => {
    notify.warning('Бронь снята автоматически: не оплачена в течение отведённого времени', 6000);
    loadRefs();
  }, [notify, loadRefs]);

  const sendNotification = async (v) => {
    const res = await api.post(`/clients/${notifyTarget.client._id}/notify`, v);
    notify.success('Уведомление отправлено клиенту');
    onCustomerNotify({ client: notifyTarget.client, ...v, event: res.event });
    setNotifyTarget(null);
  };

  const savePaymentEdit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/payments/${editPayment._id}`, { method: editPayment.method, note: editPayment.note });
      notify.success('Оплата обновлена');
      setEditPayment(null);
      payments.reload();
    } catch (err) {
      notify.error(err.message);
    }
  };

  const deletePayment = async (p) => {
    if (!window.confirm(`Отменить (сторно) оплату ${formatMoney(p.amount)} по месту №${p.space?.number}?`)) return;
    try {
      await api.del(`/payments/${p._id}`);
      notify.warning('Оплата отменена, срок оплаты места пересчитан');
      await Promise.all([payments.reload(), loadRefs()]);
    } catch (err) {
      notify.error(err.message);
    }
  };

  if (refs.loading) return <Loader />;

  return (
    <div className="billing">
      <ErrorMessage error={refs.error} onRetry={loadRefs} />
      <div className="stats-row">
        <StatCard label="Сумма (по фильтру)" value={formatMoney(payments.sum)} tone="success" />
        <StatCard label="Оплат" value={payments.total} />
        <StatCard label="Должников" value={debtors.length} tone={debtors.length ? 'danger' : 'default'} />
        <StatCard label="Активных броней" value={refs.reservations.length} tone="warning" hint={restoredTimers ? `таймеров из localStorage: ${restoredTimers}` : ''} />
      </div>

      <div className="billing__grid">
        <section className="panel" id="payment-form">
          <h2 className="panel__title">Новая оплата</h2>
          <form className="form" onSubmit={submitPayment} noValidate>
            <FormField label="Клиент" htmlFor="f-clientId" error={errors.clientId} required>
              <select className="input" {...fieldProps('clientId')}>
                <option value="">— выберите клиента —</option>
                {refs.clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {fullName(c)}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Место" htmlFor="f-spaceId" error={errors.spaceId} required>
              <select className="input" {...fieldProps('spaceId')}>
                <option value="">— выберите место —</option>
                {availableSpaces.map((s) => (
                  <option key={s._id} value={s._id}>
                    №{s.number} · зона {s.zone} · {s.price} BYN · {s.status === 'free' ? 'свободно' : s.status === 'reserved' ? 'бронь' : `оплачено до ${formatDate(s.paidUntil)}`}
                  </option>
                ))}
              </select>
            </FormField>
            <div className="form-grid">
              <FormField label="Месяцев" htmlFor="f-months" error={errors.months} required>
                <input className="input" type="number" min="1" max="12" step="1" {...fieldProps('months')} />
              </FormField>
              <FormField label="Способ" htmlFor="f-method" error={errors.method}>
                <select className="input" {...fieldProps('method')}>
                  {Object.entries(PAYMENT_METHOD).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <FormField label="Примечание" htmlFor="f-note" error={errors.note}>
              <input className="input" maxLength={300} {...fieldProps('note')} />
            </FormField>
            <div className="billing__total">
              К оплате: <strong className="mono">{formatMoney(amount)}</strong>
              {selectedSpace && <span className="muted"> ({selectedSpace.price} BYN × {months || 0} мес.)</span>}
            </div>
            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? 'Проведение…' : 'Принять оплату'}
            </button>
          </form>
        </section>

        <section className="panel">
          <h2 className="panel__title">Брони, ожидающие оплаты</h2>
          <p className="muted">Неоплаченная бронь снимается автоматически через {ttlMinutes} мин.</p>
          {refs.reservations.length === 0 ? (
            <EmptyState title="Нет активных броней" hint="Забронировать место можно в каталоге или на схеме мониторинга" />
          ) : (
            <ul className="list">
              {refs.reservations.map((r) => (
                <li key={r._id} className="list__item">
                  <div>
                    <strong>Место №{r.space?.number}</strong> · {shortName(r.client)}
                    <div className="muted">{formatMoney(r.space?.price)}/мес</div>
                  </div>
                  <ReservationCountdown id={r._id} expiresAt={r.expiresAt} label={`Место №${r.space?.number}`} totalMs={ttlMinutes * 60000} onExpire={handleExpire} />
                  <div className="list__actions">
                    <button type="button" className="btn btn--xs btn--primary" onClick={() => payReservation(r)}>
                      Оплатить
                    </button>
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => cancelReservation(r)}>
                      Отменить
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h2 className="panel__title">Должники</h2>
          {debtors.length === 0 ? (
            <EmptyState title="Задолженностей нет" />
          ) : (
            <ul className="list">
              {debtors.map((s) => (
                <li key={s._id} className="list__item">
                  <div>
                    <Link to={`/clients/${s.client._id}`}>{fullName(s.client)}</Link>
                    <div className="text-danger">
                      Место №{s.number} · оплачено до {formatDate(s.paidUntil)}
                    </div>
                  </div>
                  <div className="list__actions">
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setNotifyTarget({ client: s.client, space: s })}>
                      Уведомить
                    </button>
                    <button type="button" className="btn btn--xs btn--primary" onClick={() => setValues({ clientId: s.client._id, spaceId: s._id, months: 1, method: 'card', note: 'Погашение задолженности' })}>
                      Оплатить
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel">
        <h2 className="panel__title">История оплат</h2>
        <SearchSortBar
          q={payments.q}
          onSearch={payments.setQ}
          sort={payments.sort}
          order={payments.order}
          sortOptions={SORT_OPTIONS}
          onSortChange={(s, o) => {
            payments.setSort(s);
            payments.setOrder(o);
          }}
          placeholder="Фамилия, № места, сумма, примечание…"
          total={payments.total}
        />
        <ErrorMessage error={payments.error} onRetry={payments.reload} />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Дата оплаты</th>
                <th>Клиент</th>
                <th>Место</th>
                <th>Период</th>
                <th className="num">Сумма</th>
                <th>Способ</th>
                <th>Изменено</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {payments.items.map((p) => (
                <tr key={p._id}>
                  <td>
                    <DateTimeCell value={p.paidAt} />
                  </td>
                  <td>{p.client ? <Link to={`/clients/${p.client._id}`}>{shortName(p.client)}</Link> : '—'}</td>
                  <td>{p.space ? <Link to={`/spaces/${p.space._id}`}>№{p.space.number}</Link> : '—'}</td>
                  <td className="nowrap">
                    {formatDate(p.periodStart)} – {formatDate(p.periodEnd)}
                    <div className="muted">{p.months} мес.</div>
                  </td>
                  <td className="num mono">{formatMoney(p.amount)}</td>
                  <td>
                    {PAYMENT_METHOD[p.method]}
                    {p.note && <div className="muted">{p.note}</div>}
                  </td>
                  <td>
                    <DateTimeCell value={p.updatedAt} compact />
                  </td>
                  <td className="row-actions">
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setEditPayment({ ...p })}>
                      Изменить
                    </button>
                    <button type="button" className="btn btn--xs btn--danger-ghost" onClick={() => deletePayment(p)}>
                      Сторно
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!payments.loading && payments.items.length === 0 && <EmptyState title="Оплаты не найдены" />}
        </div>
      </section>

      {notifyTarget && (
        <Modal title="Уведомление клиенту" onClose={() => setNotifyTarget(null)}>
          <NotifyForm
            client={notifyTarget.client}
            defaultMessage={`Уважаемый(ая) ${notifyTarget.client.firstName}, напоминаем о задолженности за место №${notifyTarget.space.number} (${notifyTarget.space.price} BYN/мес). AutoCar.`}
            onSubmit={sendNotification}
            onCancel={() => setNotifyTarget(null)}
          />
        </Modal>
      )}

      {editPayment && (
        <Modal title={`Оплата по месту №${editPayment.space?.number}`} onClose={() => setEditPayment(null)}>
          <form className="form" onSubmit={savePaymentEdit}>
            <p className="muted">Сумма и период не редактируются — для исправления отмените оплату (сторно) и проведите заново.</p>
            <FormField label="Способ оплаты" htmlFor="e-method">
              <select id="e-method" className="input" value={editPayment.method} onChange={(e) => setEditPayment({ ...editPayment, method: e.target.value })}>
                {Object.entries(PAYMENT_METHOD).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Примечание" htmlFor="e-note" hint={`${(editPayment.note || '').length}/300`}>
              <input id="e-note" className="input" maxLength={300} value={editPayment.note || ''} onChange={(e) => setEditPayment({ ...editPayment, note: e.target.value })} />
            </FormField>
            <div className="form-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setEditPayment(null)}>
                Отмена
              </button>
              <button type="submit" className="btn btn--primary">
                Сохранить
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default BillingManager;
