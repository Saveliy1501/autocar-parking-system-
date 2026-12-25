import { Router } from 'express';
import { ParkingSpace, Client, Car, Payment, ParkingEvent, Reservation, SPACE_STATUSES } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Публичная сводка по занятости (для главной страницы и схемы стоянки).
router.get('/public', async (_req, res) => {
  const [byStatus, byZone, priceRange] = await Promise.all([
    ParkingSpace.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ParkingSpace.aggregate([{ $group: { _id: '$zone', total: { $sum: 1 }, free: { $sum: { $cond: [{ $eq: ['$status', 'free'] }, 1, 0] } } } }, { $sort: { _id: 1 } }]),
    ParkingSpace.aggregate([{ $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' }, avg: { $avg: '$price' } } }]),
  ]);
  const statuses = Object.fromEntries(SPACE_STATUSES.map((s) => [s, 0]));
  byStatus.forEach((s) => (statuses[s._id] = s.count));
  const total = Object.values(statuses).reduce((a, b) => a + b, 0);
  res.json({
    total,
    statuses,
    zones: byZone.map((z) => ({ zone: z._id, total: z.total, free: z.free })),
    price: priceRange[0] ? { min: priceRange[0].min, max: priceRange[0].max, avg: Math.round(priceRange[0].avg * 100) / 100 } : null,
  });
});

// Расширенная статистика для авторизованного оператора.
router.get('/private', requireAuth, async (_req, res) => {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [clients, cars, revenue, debtors, todayEvents, pending] = await Promise.all([
    Client.countDocuments(),
    Car.countDocuments(),
    Payment.aggregate([{ $match: { paidAt: { $gte: monthStart } } }, { $group: { _id: null, sum: { $sum: '$amount' } } }]),
    ParkingSpace.countDocuments({ status: { $in: ['rented', 'occupied'] }, $or: [{ paidUntil: null }, { paidUntil: { $lt: new Date() } }] }),
    ParkingEvent.countDocuments({ createdAt: { $gte: new Date(Date.now() - 24 * 3600 * 1000) } }),
    Reservation.countDocuments({ status: 'pending' }),
  ]);
  res.json({ clients, cars, revenueThisMonth: revenue[0]?.sum ?? 0, debtors, eventsLast24h: todayEvents, pendingReservations: pending });
});

export default router;
