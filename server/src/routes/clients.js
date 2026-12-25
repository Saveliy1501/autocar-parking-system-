import { Router } from 'express';
import { Client, Car, ParkingSpace, Payment, ParkingEvent } from '../models/index.js';
import { parseListQuery, pick, assertObjectId, notFound, HttpError, badRequest } from '../utils/http.js';
import { logEvent } from '../services/events.js';

const router = Router(); // все маршруты требуют авторизации (подключено в index.js)
const EDITABLE = ['lastName', 'firstName', 'middleName', 'phone', 'email', 'passport', 'birthDate', 'comment', 'isActive'];

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    searchFields: ['lastName', 'firstName', 'middleName', 'phone', 'email', 'comment', 'passport'],
    sortFields: ['lastName', 'firstName', 'phone', 'createdAt', 'updatedAt'],
    defaultSort: 'lastName',
  });
  const [items, total] = await Promise.all([
    Client.find(filter).sort(sort).skip(skip).limit(limit).populate('cars', 'plate brand model').populate('spaces', 'number status paidUntil'),
    Client.countDocuments(filter),
  ]);
  res.json({ items, total });
});

router.get('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Клиент');
  const client = await Client.findById(req.params.id)
    .populate('cars', 'plate brand model color year')
    .populate('spaces', 'number status zone price paidUntil');
  if (!client) throw notFound('Клиент');
  const [payments, events] = await Promise.all([
    Payment.find({ client: client._id }).sort('-paidAt').limit(20).populate('space', 'number'),
    ParkingEvent.find({ client: client._id }).sort('-createdAt').limit(20),
  ]);
  res.json({ ...client.toJSON(), payments, events });
});

router.post('/', async (req, res) => {
  const client = await Client.create(pick(req.body, EDITABLE));
  res.status(201).json(client);
});

router.put('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Клиент');
  const client = await Client.findById(req.params.id);
  if (!client) throw notFound('Клиент');
  client.set(pick(req.body, EDITABLE));
  await client.save();
  res.json(client);
});

router.delete('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Клиент');
  const client = await Client.findById(req.params.id);
  if (!client) throw notFound('Клиент');
  if (await ParkingSpace.exists({ client: client._id })) {
    throw new HttpError(409, 'Нельзя удалить клиента, за которым закреплено или забронировано место');
  }
  // Убираем клиента из владельцев автомобилей; машины без владельцев удаляем.
  await Car.updateMany({ owners: client._id }, { $pull: { owners: client._id } });
  const orphan = await Car.deleteMany({ owners: { $size: 0 } });
  await client.deleteOne();
  res.json({ ok: true, id: client._id, removedCars: orphan.deletedCount });
});

// onCustomerNotify: уведомление клиента (фиксируется в журнале событий).
router.post('/:id/notify', async (req, res) => {
  assertObjectId(req.params.id, 'Клиент');
  const client = await Client.findById(req.params.id);
  if (!client) throw notFound('Клиент');
  const channel = ['sms', 'email', 'call'].includes(req.body?.channel) ? req.body.channel : 'sms';
  const text = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (text.length < 3 || text.length > 300) throw badRequest('Текст уведомления — от 3 до 300 символов', { message: 'От 3 до 300 символов' });
  if (channel === 'email' && !client.email) throw badRequest('У клиента не указан e-mail', { channel: 'Нет e-mail' });

  const event = await logEvent({
    type: 'notify',
    client: client._id,
    createdBy: req.user._id,
    message: `[${channel.toUpperCase()} → ${channel === 'email' ? client.email : client.phone}] ${text}`,
  });
  res.status(201).json({ ok: true, event });
});

export default router;
