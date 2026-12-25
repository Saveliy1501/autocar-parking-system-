import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { config, isIntertraffConfigured, isGoogleAuthConfigured } from './config.js';
import { optionalAuth, requireAuth } from './middleware/auth.js';
import { anonLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import spaceRoutes from './routes/spaces.js';
import clientRoutes from './routes/clients.js';
import carRoutes from './routes/cars.js';
import paymentRoutes from './routes/payments.js';
import reservationRoutes from './routes/reservations.js';
import accessRoutes from './routes/access.js';
import cameraRoutes from './routes/cameras.js';
import aiRoutes from './routes/ai.js';
import statsRoutes from './routes/stats.js';
import { restoreReservationTimers } from './services/reservationTimer.js';
import { startCameraSimulator, stopCameraSimulator } from './services/cameraSimulator.js';

const app = express();
app.set('trust proxy', 'loopback');
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

const api = express.Router();
api.use(optionalAuth, anonLimiter);
api.get('/health', (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1, time: new Date().toISOString() }));
api.use('/auth', authRoutes);
api.use('/stats', statsRoutes);
api.use('/spaces', spaceRoutes);
api.use('/clients', requireAuth, clientRoutes);
api.use('/cars', requireAuth, carRoutes);
api.use('/payments', requireAuth, paymentRoutes);
api.use('/reservations', requireAuth, reservationRoutes);
api.use('/access', requireAuth, accessRoutes);
api.use('/cameras', requireAuth, cameraRoutes);
api.use('/ai', requireAuth, aiRoutes);
api.use(notFoundHandler);
app.use('/api', api);

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);

async function main() {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log(`[db] подключено: ${config.mongoUri}`);
  const restored = await restoreReservationTimers();
  if (restored) console.log(`[reservations] восстановлено таймеров: ${restored}`);
  startCameraSimulator();

  const server = app.listen(config.port, () => {
    console.log(`[server] http://localhost:${config.port}/api`);
    console.log(
      `[ai] номера: ${isIntertraffConfigured() ? 'Intertraff VMM' : 'не настроено'}; ` +
        `вход Google: ${isGoogleAuthConfigured() ? 'включён' : 'не настроен'}`,
    );
  });

  const shutdown = async () => {
    stopCameraSimulator();
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] не удалось запустить:', err.message);
  console.error('Проверьте, что MongoDB запущена (npm run db) и MONGO_URI в server/.env корректен.');
  process.exit(1);
});
