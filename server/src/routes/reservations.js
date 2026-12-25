import { Router } from 'express';
import { Reservation, RESERVATION_STATUSES } from '../models/index.js';
import { parseListQuery } from '../utils/http.js';

const router = Router(); // требует авторизации

router.get('/', async (req, res) => {
  const { filter, sort, limit, skip } = parseListQuery(req.query, {
    sortFields: ['createdAt', 'expiresAt', 'status'],
    defaultSort: '-createdAt',
  });
  if (RESERVATION_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Reservation.find(filter).sort(sort).skip(skip).limit(limit).populate('space', 'number price zone').populate('client', 'lastName firstName middleName'),
    Reservation.countDocuments(filter),
  ]);
  res.json({ items, total, serverTime: new Date().toISOString() });
});

export default router;
