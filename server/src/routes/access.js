// Контроль доступа (въезд/выезд): проверка прав по номеру автомобиля и открытие шлагбаума.
import { Router } from 'express';
import { Car, ParkingSpace, ParkingEvent, EVENT_TYPES } from '../models/index.js';
import { parseListQuery, assertObjectId, notFound, HttpError, badRequest } from '../utils/http.js';
import { plateKey, formatPlate, isValidPlate } from '../utils/plate.js';
import { logEvent } from '../services/events.js';

const router = Router(); // требует авторизации

const validateBody = (body = {}) => {
  const plate = formatPlate(body.plate || '');
  const direction = body.direction === 'out' ? 'out' : 'in';
  if (!isValidPlate(plate)) throw badRequest('Некорректный госномер', { plate: 'Например 1234 AB-7' });
  return { plate, direction };
};

/**
 * Проверка прав на въезд/выезд. Клиент паркуется только на своём месте,
 * которое определяется по номеру автомобиля (через владельцев автомобиля).
 */
async function checkAccess(plate, direction) {
  const car = await Car.findOne({ plateKey: plateKey(plate) }).populate('owners', 'lastName firstName middleName phone');
  if (!car) return { allowed: false, code: 'unknown_car', reason: 'Автомобиль не зарегистрирован на стоянке' };

  if (direction === 'out') {
    const space = await ParkingSpace.findOne({ currentCar: car._id });
    if (!space) return { allowed: false, code: 'not_inside', reason: 'Автомобиль не находится на стоянке', car };
    return { allowed: true, car, space, reason: `Выезд с места №${space.number}` };
  }

  const inside = await ParkingSpace.findOne({ currentCar: car._id });
  if (inside) return { allowed: false, code: 'already_inside', reason: `Автомобиль уже на стоянке (место №${inside.number})`, car };

  const ownerIds = car.owners.map((o) => o._id);
  const spaces = await ParkingSpace.find({ client: { $in: ownerIds }, status: { $in: ['rented', 'occupied', 'maintenance'] } }).sort('number');
  if (!spaces.length) return { allowed: false, code: 'no_space', reason: 'У владельцев автомобиля нет арендованного места', car };

  const now = Date.now();
  const paid = spaces.filter((s) => s.paidUntil && s.paidUntil.getTime() >= now);
  if (!paid.length) return { allowed: false, code: 'unpaid', reason: 'Аренда места не оплачена (задолженность)', car, space: spaces[0] };

  const freePaid = paid.find((s) => s.status === 'rented');
  if (!freePaid) {
    const busy = paid.find((s) => s.status === 'occupied');
    return busy
      ? { allowed: false, code: 'space_busy', reason: `Место №${busy.number} уже занято другим автомобилем клиента`, car, space: busy }
      : { allowed: false, code: 'maintenance', reason: 'Место клиента на обслуживании', car, space: paid[0] };
  }
  return { allowed: true, car, space: freePaid, reason: `Въезд разрешён, место №${freePaid.number}` };
}

// Шаг 2 цепочки въезда: проверка прав.
router.post('/check', async (req, res) => {
  const { plate, direction } = validateBody(req.body);
  const result = await checkAccess(plate, direction);
  const shownPlate = result.car?.plate || plate; // каноничное написание из БД
  if (!result.allowed) {
    await logEvent({
      type: 'denied',
      plate: shownPlate,
      car: result.car?._id,
      space: result.space?._id,
      severity: result.code === 'unknown_car' ? 'critical' : 'warning',
      createdBy: req.user._id,
      message: `${direction === 'in' ? 'Въезд' : 'Выезд'} запрещён: ${result.reason}`,
    });
  }
  res.json({
    plate: shownPlate,
    direction,
    allowed: result.allowed,
    code: result.code ?? 'ok',
    reason: result.reason,
    car: result.car ?? null,
    space: result.space ? { _id: result.space._id, number: result.space.number, paidUntil: result.space.paidUntil } : null,
  });
});

// Шаг 3 цепочки: открытие шлагбаума (повторная проверка + фиксация въезда/выезда).
router.post('/barrier', async (req, res) => {
  const { plate, direction } = validateBody(req.body);
  const result = await checkAccess(plate, direction);
  if (!result.allowed) throw new HttpError(403, `Шлагбаум не открыт: ${result.reason}`);

  const { space, car } = result;
  const shownPlate = car.plate;
  const now = new Date();
  if (direction === 'in') space.set({ status: 'occupied', currentCar: car._id, occupiedSince: now });
  else space.set({ status: 'rented', currentCar: null, occupiedSince: null });
  await space.save();

  const event = await logEvent({
    type: direction === 'in' ? 'entry' : 'exit',
    plate: shownPlate,
    car: car._id,
    space: space._id,
    client: space.client,
    createdBy: req.user._id,
    message: `${direction === 'in' ? 'Въезд' : 'Выезд'}: ${shownPlate} → место №${space.number}. Шлагбаум открыт`,
  });
  res.json({ barrier: 'opened', openedAt: now, plate: shownPlate, direction, space: { _id: space._id, number: space.number, status: space.status }, event });
});

// onViolation: фиксация нарушения (например, автомобиль стоит на чужом месте).
router.post('/violation', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (message.length < 3) throw badRequest('Опишите нарушение', { message: 'Минимум 3 символа' });
  const plate = req.body?.plate ? formatPlate(req.body.plate) : undefined;
  if (plate && !isValidPlate(plate)) throw badRequest('Некорректный госномер', { plate: 'Например 1234 AB-7' });
  let space = null;
  if (req.body?.spaceId) {
    assertObjectId(req.body.spaceId, 'Место');
    space = await ParkingSpace.findById(req.body.spaceId);
    if (!space) throw notFound('Место');
  }
  const car = plate ? await Car.findOne({ plateKey: plateKey(plate) }) : null;
  const event = await ParkingEvent.create({
    type: 'violation',
    plate,
    car: car?._id,
    space: space?._id,
    client: space?.client,
    severity: ['info', 'warning', 'critical'].includes(req.body?.severity) ? req.body.severity : 'warning',
    message,
    createdBy: req.user._id,
  });
  res.status(201).json(event);
});

// Журнал событий: поиск, сортировка, фильтр по типу.
router.get('/events', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    searchFields: ['plate', 'message', 'type', 'severity'],
    sortFields: ['createdAt', 'type', 'severity', 'plate'],
    defaultSort: '-createdAt',
  });
  if (EVENT_TYPES.includes(req.query.type)) filter.type = req.query.type;
  const [items, total] = await Promise.all([
    ParkingEvent.find(filter).sort(sort).skip(skip).limit(limit).populate('space', 'number').populate('client', 'lastName firstName').populate('createdBy', 'username'),
    ParkingEvent.countDocuments(filter),
  ]);
  res.json({ items, total });
});

router.delete('/events/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Событие');
  const event = await ParkingEvent.findByIdAndDelete(req.params.id);
  if (!event) throw notFound('Событие');
  res.json({ ok: true, id: event._id });
});

export default router;
