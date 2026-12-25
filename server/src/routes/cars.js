import { Router } from 'express';
import mongoose from 'mongoose';
import { Car, Client, ParkingSpace } from '../models/index.js';
import { parseListQuery, pick, assertObjectId, notFound, HttpError, badRequest } from '../utils/http.js';
import { plateKey } from '../utils/plate.js';

const router = Router(); // требует авторизации
const EDITABLE = ['plate', 'brand', 'model', 'color', 'year', 'owners'];

async function checkOwners(owners) {
  if (!Array.isArray(owners)) return;
  const unique = [...new Set(owners.map(String))];
  if (unique.some((id) => !mongoose.isValidObjectId(id))) throw badRequest('Некорректный владелец', { owners: 'Некорректный идентификатор' });
  const count = await Client.countDocuments({ _id: { $in: unique } });
  if (count !== unique.length) throw badRequest('Владелец не найден', { owners: 'Один из владельцев не существует' });
  return unique;
}

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip, q } = parseListQuery(req.query, {
    searchFields: ['plate', 'brand', 'model', 'color'],
    numberFields: ['year'],
    sortFields: ['plate', 'brand', 'model', 'year', 'createdAt', 'updatedAt'],
    defaultSort: 'plate',
  });
  // Поиск по номеру без учёта пробелов/дефисов.
  if (q && filter.$or) {
    const key = plateKey(q);
    if (key) filter.$or.push({ plateKey: new RegExp(key) });
  }
  const [items, total] = await Promise.all([
    Car.find(filter).sort(sort).skip(skip).limit(limit).populate('owners', 'lastName firstName middleName phone'),
    Car.countDocuments(filter),
  ]);
  res.json({ items, total });
});

router.get('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Автомобиль');
  const car = await Car.findById(req.params.id).populate('owners', 'lastName firstName middleName phone');
  if (!car) throw notFound('Автомобиль');
  const parkedAt = await ParkingSpace.findOne({ currentCar: car._id }, 'number zone');
  res.json({ ...car.toJSON(), parkedAt });
});

router.post('/', async (req, res) => {
  const data = pick(req.body, EDITABLE);
  data.owners = await checkOwners(data.owners);
  const car = await Car.create(data);
  res.status(201).json(await car.populate('owners', 'lastName firstName middleName'));
});

router.put('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Автомобиль');
  const car = await Car.findById(req.params.id);
  if (!car) throw notFound('Автомобиль');
  const data = pick(req.body, EDITABLE);
  if ('owners' in data) data.owners = await checkOwners(data.owners);
  car.set(data);
  await car.save();
  res.json(await car.populate('owners', 'lastName firstName middleName'));
});

router.delete('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'Автомобиль');
  const car = await Car.findById(req.params.id);
  if (!car) throw notFound('Автомобиль');
  if (await ParkingSpace.exists({ currentCar: car._id })) {
    throw new HttpError(409, 'Автомобиль сейчас находится на стоянке — сначала оформите выезд');
  }
  await car.deleteOne();
  res.json({ ok: true, id: car._id });
});

export default router;
