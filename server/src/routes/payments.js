import { Router } from 'express';
import { Payment, ParkingSpace, Client, Reservation, PAYMENT_METHODS } from '../models/index.js';
import { parseListQuery, pick, assertObjectId, notFound, HttpError, badRequest } from '../utils/http.js';
import { logEvent } from '../services/events.js';
import { clearExpiration } from '../services/reservationTimer.js';

const router = Router(); // требует авторизации

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
};

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    searchFields: ['note', 'method'],
    numberFields: ['amount', 'months'],
    sortFields: ['paidAt', 'amount', 'months', 'periodEnd', 'createdAt', 'updatedAt'],
    defaultSort: '-paidAt',
  });
  if (req.query.client) {
    assertObjectId(req.query.client, 'Клиент');
    filter.client = req.query.client;
  }
  if (req.query.space) {
    assertObjectId(req.query.space, 'Место');
    filter.space = req.query.space;
  }
  // Поиск также по фамилии клиента и номеру места.
  if (req.query.q && filter.$or) {
    const rx = new RegExp(String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const clients = await Client.find({ $or: [{ lastName: rx }, { firstName: rx }] }, '_id');
    if (clients.length) filter.$or.push({ client: { $in: clients.map((c) => c._id) } });
    const n = Number(req.query.q);
    if (Number.isInteger(n)) {
      const spaces = await ParkingSpace.find({ number: n }, '_id');
      if (spaces.length) filter.$or.push({ space: { $in: spaces.map((s) => s._id) } });
    }
  }
  const [items, total, sum] = await Promise.all([
    Payment.find(filter).sort(sort).skip(skip).limit(limit).populate('client', 'lastName firstName middleName').populate('space', 'number price'),
    Payment.countDocuments(filter),
    Payment.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  res.json({ items, total, sum: sum[0]?.total ?? 0 });
});

router.get('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Оплата');
  const payment = await Payment.findById(req.params.id).populate('client').populate('space');
  if (!payment) throw notFound('Оплата');
  res.json(payment);
});

// onPayment: оплата места клиентом на N месяцев. Сумма считается на сервере по цене места.
router.post('/', async (req, res) => {
  const { clientId, spaceId, method = 'card', note } = req.body || {};
  const months = Number(req.body?.months ?? 1);
  const errors = {};
  if (!clientId) errors.clientId = 'Выберите клиента';
  if (!spaceId) errors.spaceId = 'Выберите место';
  if (!Number.isInteger(months) || months < 1 || months > 12) errors.months = 'От 1 до 12 месяцев';
  if (!PAYMENT_METHODS.includes(method)) errors.method = 'Недопустимый способ оплаты';
  if (Object.keys(errors).length) throw badRequest('Ошибка валидации данных', errors);
  assertObjectId(clientId, 'Клиент');
  assertObjectId(spaceId, 'Место');

  const [client, space] = await Promise.all([Client.findById(clientId), ParkingSpace.findById(spaceId)]);
  if (!client) throw notFound('Клиент');
  if (!space) throw notFound('Место');
  if (space.status === 'maintenance') throw new HttpError(409, `Место №${space.number} на обслуживании`);
  if (space.client && String(space.client) !== String(client._id)) {
    throw new HttpError(409, `Место №${space.number} закреплено за другим клиентом`);
  }

  const reservation = await Reservation.findOne({ space: space._id, status: 'pending' });
  if (reservation && String(reservation.client) !== String(client._id)) {
    throw new HttpError(409, `Место №${space.number} забронировано другим клиентом`);
  }

  const now = new Date();
  const periodStart = space.paidUntil && space.paidUntil > now ? space.paidUntil : now;
  const periodEnd = addMonths(periodStart, months);
  const amount = Math.round(space.price * months * 100) / 100;

  const payment = await Payment.create({
    client: client._id,
    space: space._id,
    months,
    amount,
    method,
    note,
    periodStart,
    periodEnd,
    paidAt: now,
    reservation: reservation?._id ?? null,
  });

  if (reservation) {
    reservation.status = 'paid';
    reservation.closedAt = now;
    await reservation.save();
    clearExpiration(reservation._id);
  }
  space.client = client._id;
  space.paidUntil = periodEnd;
  if (['free', 'reserved'].includes(space.status)) space.status = 'rented';
  await space.save();

  await logEvent({
    type: 'payment',
    client: client._id,
    space: space._id,
    createdBy: req.user._id,
    message: `Оплата ${amount} BYN за место №${space.number} (${months} мес.) от ${client.fullName}`,
  });
  res.status(201).json(await payment.populate([{ path: 'client', select: 'lastName firstName middleName' }, { path: 'space', select: 'number price' }]));
});

// Редактировать можно только способ оплаты и примечание (финансовые данные неизменны).
router.put('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Оплата');
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw notFound('Оплата');
  payment.set(pick(req.body, ['method', 'note']));
  await payment.save();
  res.json(await payment.populate([{ path: 'client', select: 'lastName firstName middleName' }, { path: 'space', select: 'number price' }]));
});

// Удаление (сторно) — допускается только для последней оплаты места; срок оплаты откатывается.
router.delete('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Оплата');
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw notFound('Оплата');
  const latest = await Payment.findOne({ space: payment.space }).sort('-periodEnd');
  if (latest && String(latest._id) !== String(payment._id)) {
    throw new HttpError(409, 'Можно отменить только последнюю оплату по этому месту');
  }
  const space = await ParkingSpace.findById(payment.space);
  if (space && space.paidUntil && space.paidUntil.getTime() === payment.periodEnd.getTime()) {
    space.paidUntil = payment.periodStart > new Date() ? payment.periodStart : null;
    await space.save();
  }
  await payment.deleteOne();
  res.json({ ok: true, id: payment._id });
});

export default router;
