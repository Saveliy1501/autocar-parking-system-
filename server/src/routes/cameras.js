import { Router } from 'express';
import { Camera, CAMERA_STATUSES } from '../models/index.js';
import { parseListQuery, pick, assertObjectId, notFound, HttpError } from '../utils/http.js';
import { logEvent } from '../services/events.js';

const router = Router(); // требует авторизации
const EDITABLE = ['code', 'name', 'location', 'zone'];

// Статус камер — опрашивается клиентом периодически (XMLHttpRequest).
router.get('/status', async (_req, res) => {
  const cameras = await Camera.find().sort('code');
  const now = Date.now();
  const items = cameras.map((c) => ({
    ...c.toJSON(),
    secondsSincePing: Math.round((now - c.lastPing.getTime()) / 1000),
  }));
  const summary = Object.fromEntries(CAMERA_STATUSES.map((s) => [s, items.filter((c) => c.status === s).length]));
  res.json({ serverTime: new Date(now).toISOString(), summary, items });
});

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    searchFields: ['code', 'name', 'location', 'zone', 'status'],
    sortFields: ['code', 'name', 'zone', 'status', 'createdAt'],
    defaultSort: 'code',
  });
  const [items, total] = await Promise.all([Camera.find(filter).sort(sort).skip(skip).limit(limit), Camera.countDocuments(filter)]);
  res.json({ items, total });
});

router.post('/', async (req, res) => {
  res.status(201).json(await Camera.create(pick(req.body, EDITABLE)));
});

router.put('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Камера');
  const cam = await Camera.findById(req.params.id);
  if (!cam) throw notFound('Камера');
  cam.set(pick(req.body, EDITABLE));
  await cam.save();
  res.json(cam);
});

router.delete('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Камера');
  const cam = await Camera.findByIdAndDelete(req.params.id);
  if (!cam) throw notFound('Камера');
  res.json({ ok: true, id: cam._id });
});

// onMaintenance для камеры: перезапуск (на 5 секунд уходит в обслуживание, затем снова online).
router.post('/:id/restart', async (req, res) => {
  assertObjectId(req.params.id, 'Камера');
  const cam = await Camera.findById(req.params.id);
  if (!cam) throw notFound('Камера');
  if (cam.status === 'maintenance') throw new HttpError(409, 'Камера уже перезапускается');
  cam.status = 'maintenance';
  cam.fps = 0;
  await cam.save();
  await logEvent({ type: 'maintenance', createdBy: req.user._id, message: `Перезапуск камеры ${cam.code} (${cam.name})` });

  setTimeout(() => {
    Camera.updateOne({ _id: cam._id, status: 'maintenance' }, { status: 'online', fps: 25, lastPing: new Date() }).catch(() => {});
  }, 5000).unref?.();
  res.json(cam);
});

export default router;
