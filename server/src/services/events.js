import { ParkingEvent } from '../models/index.js';

// Запись события в журнал. Ошибки журналирования не должны ломать основную операцию.
export async function logEvent(data) {
  try {
    return await ParkingEvent.create(data);
  } catch (err) {
    console.error('[events] не удалось записать событие:', err.message);
    return null;
  }
}
