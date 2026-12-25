import { Router } from 'express';
import { ParkingSpace, Reservation, Client, SPACE_STATUSES } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { parseListQuery, pick, assertObjectId, notFound, HttpError, badRequest } from '../utils/http.js';
import { logEvent } from '../services/events.js';
import { scheduleExpiration, clearExpiration } from '../services/reservationTimer.js';
import { config } from '../config.js';

const router = Router();
const EDITABLE = ['number', 'price', 'zone', 'level', 'type', 'description'];
const SORT_FIELDS = ['number', 'price', 'zone', 'level', 'type', 'status', 'createdAt', 'updatedAt', 'paidUntil'];

const serialize = (space, req) => {
  const obj = space.toJSON();
  if (!req.user) {
    obj.client = obj.client ? { hidden: true } : null;
    obj.currentCar = obj.currentCar ? { hidden: true } : null;
  }
  return obj;
};

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    searchFields: ['description', 'zone', 'type', 'status'],
    numberFields: ['number', 'price', 'level'],
    sortFields: SORT_FIELDS,
    defaultSort: 'number',
  });
  if (SPACE_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (['A', 'B', 'C', 'D'].includes(req.query.zone)) filter.zone = req.query.zone;
  if (typeof req.query.type === 'string' && req.query.type) filter.type = req.query.type;

  const [items, total] = await Promise.all([
    ParkingSpace.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('client', 'lastName firstName middleName phone')
      .populate('currentCar', 'plate brand model'),
    ParkingSpace.countDocuments(filter),
  ]);
  res.json({ items: items.map((s) => serialize(s, req)), total });
});

router.get('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const space = await ParkingSpace.findById(req.params.id)
    .populate('client', 'lastName firstName middleName phone email')
    .populate('currentCar', 'plate brand model color');
  if (!space) throw notFound('Место');

  const result = serialize(space, req);
  if (req.user) {
    result.reservation = await Reservation.findOne({ space: space._id, status: 'pending' }).populate(
      'client',
      'lastName firstName middleName',
    );
  }
  res.json(result);
});

router.post('/', requireAuth, async (req, res) => {
  const space = await ParkingSpace.create(pick(req.body, EDITABLE));
  res.status(201).json(space);
});

router.put('/:id', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const space = await ParkingSpace.findById(req.params.id);
  if (!space) throw notFound('Место');
  space.set(pick(req.body, EDITABLE));
  await space.save();
  res.json(space);
});

router.delete('/:id', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const space = await ParkingSpace.findById(req.params.id);
  if (!space) throw notFound('Место');
  if (['rented', 'occupied', 'reserved'].includes(space.status)) {
    throw new HttpError(409, 'Нельзя удалить место, которое арендовано, занято или забронировано');
  }
  await space.deleteOne();
  res.json({ ok: true, id: space._id });
});

router.post('/:id/reserve', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const { clientId } = req.body || {};
  if (!clientId) throw badRequest('Выберите клиента', { clientId: 'Клиент обязателен' });
  assertObjectId(clientId, 'Клиент');

  const [space, client] = await Promise.all([ParkingSpace.findById(req.params.id), Client.findById(clientId)]);
  if (!space) throw notFound('Место');
  if (!client) throw notFound('Клиент');
  if (space.status !== 'free') throw new HttpError(409, `Место №${space.number} недоступно для брони (статус: ${space.status})`);

  const reservation = await Reservation.create({
    space: space._id,
    client: client._id,
    expiresAt: new Date(Date.now() + config.reservationTtlMinutes * 60 * 1000),
    createdBy: req.user._id,
  });
  space.status = 'reserved';
  space.client = client._id;
  await space.save();
  scheduleExpiration(reservation);

  await logEvent({
    type: 'reservation',
    space: space._id,
    client: client._id,
    createdBy: req.user._id,
    message: `Место №${space.number} забронировано для ${client.fullName}. Оплатить до ${reservation.expiresAt.toISOString()}`,
  });
  res.status(201).json({ reservation, space });
});

router.post('/:id/cancel-reservation', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const reservation = await Reservation.findOne({ space: req.params.id, status: 'pending' });
  if (!reservation) throw notFound('Активная бронь');
  reservation.status = 'cancelled';
  reservation.closedAt = new Date();
  await reservation.save();
  clearExpiration(reservation._id);

  const space = await ParkingSpace.findById(req.params.id);
  if (space?.status === 'reserved') {
    space.status = 'free';
    space.client = null;
    await space.save();
  }
  await logEvent({ type: 'reservation', space: space?._id, client: reservation.client, createdBy: req.user._id, message: `Бронь места №${space?.number} отменена оператором` });
  res.json({ reservation, space });
});

router.post('/:id/maintenance', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const space = await ParkingSpace.findById(req.params.id);
  if (!space) throw notFound('Место');
  const enable = Boolean(req.body?.enable);

  if (enable) {
    if (['occupied', 'reserved'].includes(space.status)) {
      throw new HttpError(409, 'Нельзя начать обслуживание: место занято автомобилем или забронировано');
    }
    space.status = 'maintenance';
  } else {
    if (space.status !== 'maintenance') throw new HttpError(409, 'Место не находится на обслуживании');
    space.status = space.client ? 'rented' : 'free';
  }
  await space.save();
  await logEvent({
    type: 'maintenance',
    space: space._id,
    createdBy: req.user._id,
    severity: enable ? 'warning' : 'info',
    message: enable ? `Место №${space.number} переведено на обслуживание` : `Обслуживание места №${space.number} завершено`,
  });
  res.json(space);
});

router.post('/:id/release', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'Место');
  const space = await ParkingSpace.findById(req.params.id);
  if (!space) throw notFound('Место');
  if (space.status === 'occupied') throw new HttpError(409, 'Сначала автомобиль должен выехать со стоянки');
  if (space.status !== 'rented') throw new HttpError(409, 'Место не арендовано');
  space.set({ status: 'free', client: null, paidUntil: null });
  await space.save();
  await logEvent({ type: 'maintenance', space: space._id, createdBy: req.user._id, message: `Аренда места №${space.number} прекращена` });
  res.json(space);
});

export default router;
