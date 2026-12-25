// Автоматическое снятие брони парковочного места при неоплате в течение N минут (setTimeout).
import { Reservation, ParkingSpace } from '../models/index.js';
import { logEvent } from './events.js';

const timers = new Map(); // reservationId -> Timeout

export async function expireReservation(reservationId) {
  timers.delete(String(reservationId));
  const reservation = await Reservation.findById(reservationId);
  if (!reservation || reservation.status !== 'pending') return null;

  reservation.status = 'expired';
  reservation.closedAt = new Date();
  await reservation.save();

  const space = await ParkingSpace.findById(reservation.space);
  if (space && space.status === 'reserved') {
    space.status = 'free';
    space.client = null;
    await space.save();
  }
  await logEvent({
    type: 'reservation',
    space: reservation.space,
    client: reservation.client,
    severity: 'warning',
    message: `Бронь места №${space?.number ?? '?'} снята автоматически: не оплачена вовремя`,
  });
  console.log(`[reservations] бронь ${reservationId} снята по таймауту`);
  return reservation;
}

export function scheduleExpiration(reservation) {
  const id = String(reservation._id);
  clearExpiration(id);
  const delay = Math.max(new Date(reservation.expiresAt).getTime() - Date.now(), 0);
  const timer = setTimeout(() => {
    expireReservation(id).catch((err) => console.error('[reservations]', err));
  }, delay);
  timer.unref?.();
  timers.set(id, timer);
}

export function clearExpiration(reservationId) {
  const id = String(reservationId);
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

// При старте сервера: просроченные брони снимаем, для остальных заново ставим таймеры.
export async function restoreReservationTimers() {
  const pending = await Reservation.find({ status: 'pending' });
  for (const r of pending) {
    if (r.expiresAt.getTime() <= Date.now()) await expireReservation(r._id);
    else scheduleExpiration(r);
  }
  return pending.length;
}

export const activeTimersCount = () => timers.size;
