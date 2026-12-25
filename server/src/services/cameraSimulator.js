// Эмуляция системы видеонаблюдения: камеры периодически шлют «пинг»,
// иногда теряют связь или работают с пониженным качеством.
import { Camera } from '../models/index.js';

let interval = null;

function nextStatus(current) {
  const r = Math.random();
  if (current === 'maintenance') return current; // обслуживание снимается вручную/по таймеру
  if (current === 'offline') return r < 0.5 ? 'online' : 'offline';
  if (current === 'degraded') return r < 0.6 ? 'online' : r < 0.85 ? 'degraded' : 'offline';
  return r < 0.9 ? 'online' : r < 0.97 ? 'degraded' : 'offline';
}

async function tick() {
  const cameras = await Camera.find();
  const now = new Date();
  await Promise.all(
    cameras.map((cam) => {
      const status = nextStatus(cam.status);
      const update = { status };
      if (status === 'online' || status === 'degraded') update.lastPing = now;
      update.fps = status === 'online' ? 25 : status === 'degraded' ? 8 + Math.round(Math.random() * 7) : 0;
      return Camera.updateOne({ _id: cam._id }, update);
    }),
  );
}

export function startCameraSimulator(periodMs = 8000) {
  if (interval) return;
  interval = setInterval(() => tick().catch((e) => console.error('[cameras]', e.message)), periodMs);
  interval.unref?.();
}

export function stopCameraSimulator() {
  clearInterval(interval);
  interval = null;
}
