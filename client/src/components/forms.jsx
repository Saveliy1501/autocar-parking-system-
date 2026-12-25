// Формы добавления/редактирования записей (React-формы с клиентской валидацией).
import { useEffect, useMemo, useState } from 'react';
import { useForm } from '../hooks/useForm.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { api } from '../api/http.js';
import { FormField } from './ui.jsx';
import { validateSpace, validateClient, validateCar, validateNotify, formatPlate, isValidPlate } from '../utils/validation.js';
import { toDateInput } from '../utils/time.js';
import { SPACE_TYPE, fullName } from '../utils/labels.js';

const FormActions = ({ submitting, onCancel, submitLabel = 'Сохранить' }) => (
  <div className="form-actions">
    {onCancel && (
      <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={submitting}>
        Отмена
      </button>
    )}
    <button type="submit" className="btn btn--primary" disabled={submitting}>
      {submitting ? 'Сохранение…' : submitLabel}
    </button>
  </div>
);

/* ---------- Парковочное место ---------- */
export function SpaceForm({ initial = {}, onSubmit, onCancel }) {
  const notify = useNotify();
  const start = useMemo(
    () => ({
      number: initial.number ?? '',
      price: initial.price ?? '',
      zone: initial.zone ?? 'A',
      level: initial.level ?? 1,
      type: initial.type ?? 'standard',
      description: initial.description ?? '',
    }),
    [initial],
  );
  const { values, errors, submitting, handleSubmit, fieldProps } = useForm(start, validateSpace);

  const submit = handleSubmit(
    (v) => onSubmit({ ...v, number: Number(v.number), price: Number(v.price), level: v.level === '' ? 1 : Number(v.level) }),
    (err) => notify.error(err.message),
  );

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <FormField label="Номер места" htmlFor="f-number" error={errors.number} required hint="Целое число 1–999">
          <input className="input" type="number" min="1" max="999" step="1" {...fieldProps('number')} />
        </FormField>
        <FormField label="Цена, BYN/мес" htmlFor="f-price" error={errors.price} required>
          <input className="input" type="number" min="1" max="10000" step="0.01" {...fieldProps('price')} />
        </FormField>
        <FormField label="Зона" htmlFor="f-zone" error={errors.zone} required>
          <select className="input" {...fieldProps('zone')}>
            {['A', 'B', 'C', 'D'].map((z) => (
              <option key={z} value={z}>
                Зона {z}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Уровень" htmlFor="f-level" error={errors.level} hint="от -3 до 10">
          <input className="input" type="number" min="-3" max="10" step="1" {...fieldProps('level')} />
        </FormField>
        <FormField label="Тип места" htmlFor="f-type">
          <select className="input" {...fieldProps('type')}>
            {Object.entries(SPACE_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label="Описание" htmlFor="f-description" error={errors.description} hint={`${values.description.length}/300`}>
        <textarea className="input" rows={2} maxLength={300} {...fieldProps('description')} />
      </FormField>
      <FormActions submitting={submitting} onCancel={onCancel} />
    </form>
  );
}

/* ---------- Клиент ---------- */
export function ClientForm({ initial = {}, onSubmit, onCancel }) {
  const notify = useNotify();
  const start = useMemo(
    () => ({
      lastName: initial.lastName ?? '',
      firstName: initial.firstName ?? '',
      middleName: initial.middleName ?? '',
      phone: initial.phone ?? '+375 ',
      email: initial.email ?? '',
      passport: initial.passport ?? '',
      birthDate: toDateInput(initial.birthDate),
      comment: initial.comment ?? '',
    }),
    [initial],
  );
  const { values, errors, submitting, handleSubmit, fieldProps } = useForm(start, validateClient);
  const submit = handleSubmit(
    (v) => onSubmit({ ...v, passport: v.passport.trim().toUpperCase(), birthDate: v.birthDate || null }),
    (err) => notify.error(err.message),
  );

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <FormField label="Фамилия" htmlFor="f-lastName" error={errors.lastName} required>
          <input className="input" autoComplete="family-name" maxLength={50} {...fieldProps('lastName')} />
        </FormField>
        <FormField label="Имя" htmlFor="f-firstName" error={errors.firstName} required>
          <input className="input" autoComplete="given-name" maxLength={50} {...fieldProps('firstName')} />
        </FormField>
        <FormField label="Отчество" htmlFor="f-middleName" error={errors.middleName}>
          <input className="input" maxLength={50} {...fieldProps('middleName')} />
        </FormField>
        <FormField label="Телефон" htmlFor="f-phone" error={errors.phone} required>
          <input className="input" type="tel" autoComplete="tel" placeholder="+375 (29) 123-45-67" {...fieldProps('phone')} />
        </FormField>
        <FormField label="E-mail" htmlFor="f-email" error={errors.email}>
          <input className="input" type="email" autoComplete="email" {...fieldProps('email')} />
        </FormField>
        <FormField label="Паспорт" htmlFor="f-passport" error={errors.passport} hint="AB1234567">
          <input className="input" maxLength={9} {...fieldProps('passport')} />
        </FormField>
        <FormField label="Дата рождения" htmlFor="f-birthDate" error={errors.birthDate}>
          <input className="input" type="date" {...fieldProps('birthDate')} />
        </FormField>
      </div>
      <FormField label="Комментарий" htmlFor="f-comment" error={errors.comment} hint={`${values.comment.length}/500`}>
        <textarea className="input" rows={2} maxLength={500} {...fieldProps('comment')} />
      </FormField>
      <FormActions submitting={submitting} onCancel={onCancel} />
    </form>
  );
}

/* ---------- Автомобиль (несколько владельцев) ---------- */
export function CarForm({ initial = {}, onSubmit, onCancel }) {
  const notify = useNotify();
  const [clients, setClients] = useState([]);
  const [ownerFilter, setOwnerFilter] = useState('');
  const start = useMemo(
    () => ({
      plate: initial.plate ?? '',
      brand: initial.brand ?? '',
      model: initial.model ?? '',
      color: initial.color ?? '',
      year: initial.year ?? '',
      owners: (initial.owners || []).map((o) => o._id || o),
    }),
    [initial],
  );
  const { values, errors, submitting, handleSubmit, fieldProps, setField, setErrors } = useForm(start, validateCar);

  useEffect(() => {
    api.get('/clients', { limit: 500, sort: 'lastName' }).then((d) => setClients(d.items)).catch((e) => notify.error(e.message));
  }, [notify]);

  const visibleClients = useMemo(() => {
    const f = ownerFilter.trim().toLowerCase();
    return f ? clients.filter((c) => fullName(c).toLowerCase().includes(f) || values.owners.includes(c._id)) : clients;
  }, [clients, ownerFilter, values.owners]);

  // onChange чекбокса с передачей параметра (id клиента) в обработчик.
  const toggleOwner = (id) => {
    const next = values.owners.includes(id) ? values.owners.filter((x) => x !== id) : [...values.owners, id];
    setField('owners', next);
    setErrors((e) => ({ ...e, owners: next.length ? undefined : 'Выберите хотя бы одного владельца' }));
  };

  const submit = handleSubmit(
    (v) => onSubmit({ ...v, plate: formatPlate(v.plate), year: v.year === '' ? undefined : Number(v.year) }),
    (err) => notify.error(err.message),
  );

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <FormField label="Госномер" htmlFor="f-plate" error={errors.plate} required hint="Например: 1234 AB-7">
          <input className="input input--plate" maxLength={14} {...fieldProps('plate')} />
        </FormField>
        <FormField label="Марка" htmlFor="f-brand" error={errors.brand} required>
          <input className="input" maxLength={40} {...fieldProps('brand')} />
        </FormField>
        <FormField label="Модель" htmlFor="f-model" error={errors.model}>
          <input className="input" maxLength={40} {...fieldProps('model')} />
        </FormField>
        <FormField label="Цвет" htmlFor="f-color" error={errors.color}>
          <input className="input" maxLength={30} {...fieldProps('color')} />
        </FormField>
        <FormField label="Год выпуска" htmlFor="f-year" error={errors.year}>
          <input className="input" type="number" min="1950" max={new Date().getFullYear() + 1} {...fieldProps('year')} />
        </FormField>
      </div>
      <FormField label={`Владельцы (выбрано: ${values.owners.length})`} htmlFor="f-owner-filter" error={errors.owners} required>
        <input id="f-owner-filter" className="input" placeholder="Фильтр по ФИО…" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} />
        <div className="checklist">
          {visibleClients.map((c) => (
            <label key={c._id} className={`checklist__item${values.owners.includes(c._id) ? ' checklist__item--checked' : ''}`}>
              <input type="checkbox" checked={values.owners.includes(c._id)} onChange={() => toggleOwner(c._id)} />
              {fullName(c)} <span className="muted">{c.phone}</span>
            </label>
          ))}
        </div>
      </FormField>
      <FormActions submitting={submitting} onCancel={onCancel} />
    </form>
  );
}

/* ---------- Бронь места ---------- */
export const ReserveForm = ({ space, ttlMinutes = 15, onSubmit, onCancel }) => {
  const notify = useNotify();
  const [clients, setClients] = useState([]);
  const { values, errors, submitting, handleSubmit, fieldProps } = useForm({ clientId: '' }, (v) => (v.clientId ? {} : { clientId: 'Выберите клиента' }));

  useEffect(() => {
    api.get('/clients', { limit: 500, sort: 'lastName' }).then((d) => setClients(d.items)).catch((e) => notify.error(e.message));
  }, [notify]);

  return (
    <form className="form" onSubmit={handleSubmit((v) => onSubmit(v.clientId), (e) => notify.error(e.message))} noValidate>
      <p>
        Место <strong>№{space.number}</strong> (зона {space.zone}, {space.price} BYN/мес). Если бронь не будет оплачена в течение{' '}
        <strong>{ttlMinutes} минут</strong>, она снимется автоматически.
      </p>
      <FormField label="Клиент" htmlFor="f-clientId" error={errors.clientId} required>
        <select className="input" {...fieldProps('clientId')}>
          <option value="">— выберите клиента —</option>
          {clients.map((c) => (
            <option key={c._id} value={c._id}>
              {fullName(c)} · {c.phone}
            </option>
          ))}
        </select>
      </FormField>
      <p className="muted">Выбран: {values.clientId ? fullName(clients.find((c) => c._id === values.clientId)) : '—'}</p>
      <FormActions submitting={submitting} onCancel={onCancel} submitLabel="Забронировать" />
    </form>
  );
};

/* ---------- Уведомление клиента ---------- */
export const NotifyForm = ({ client, defaultMessage = '', onSubmit, onCancel }) => {
  const notify = useNotify();
  const { values, errors, submitting, handleSubmit, fieldProps } = useForm({ channel: 'sms', message: defaultMessage }, validateNotify);
  return (
    <form className="form" onSubmit={handleSubmit(onSubmit, (e) => notify.error(e.message))} noValidate>
      <p>
        Получатель: <strong>{fullName(client)}</strong> · {client.phone} {client.email && `· ${client.email}`}
      </p>
      <FormField label="Канал" htmlFor="f-channel">
        <select className="input" {...fieldProps('channel')}>
          <option value="sms">SMS</option>
          <option value="email" disabled={!client.email}>
            E-mail{!client.email && ' (не указан)'}
          </option>
          <option value="call">Звонок оператора</option>
        </select>
      </FormField>
      <FormField label="Текст" htmlFor="f-message" error={errors.message} required hint={`${values.message.length}/300`}>
        <textarea className="input" rows={3} maxLength={300} {...fieldProps('message')} />
      </FormField>
      <FormActions submitting={submitting} onCancel={onCancel} submitLabel="Отправить" />
    </form>
  );
};

/* ---------- Нарушение ---------- */
export const ViolationForm = ({ space = null, plate = '', message = '', onSubmit, onCancel }) => {
  const notify = useNotify();
  const validate = (v) => {
    const e = {};
    if (v.plate && !isValidPlate(v.plate)) e.plate = 'Например: 1234 AB-7';
    if ((v.message || '').trim().length < 3) e.message = 'Минимум 3 символа';
    return e;
  };
  const { errors, submitting, handleSubmit, fieldProps } = useForm(
    { plate, severity: 'warning', message: message || (space ? `Нарушение на месте №${space.number}: ` : '') },
    validate,
  );
  return (
    <form
      className="form"
      onSubmit={handleSubmit((v) => onSubmit({ ...v, plate: v.plate ? formatPlate(v.plate) : undefined, spaceId: space?._id }), (e) => notify.error(e.message))}
      noValidate
    >
      <div className="form-grid">
        <FormField label="Госномер нарушителя" htmlFor="f-plate" error={errors.plate}>
          <input className="input input--plate" {...fieldProps('plate')} />
        </FormField>
        <FormField label="Важность" htmlFor="f-severity">
          <select className="input" {...fieldProps('severity')}>
            <option value="info">Инфо</option>
            <option value="warning">Внимание</option>
            <option value="critical">Критично</option>
          </select>
        </FormField>
      </div>
      <FormField label="Описание" htmlFor="f-message" error={errors.message} required>
        <textarea className="input" rows={3} maxLength={500} {...fieldProps('message')} />
      </FormField>
      <FormActions submitting={submitting} onCancel={onCancel} submitLabel="Зафиксировать" />
    </form>
  );
};
