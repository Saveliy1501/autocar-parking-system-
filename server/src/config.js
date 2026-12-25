// Централизованная конфигурация сервера (значения берутся из server/.env).
const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const config = {
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/autocar',
  jwtSecret: process.env.JWT_SECRET || 'autocar-dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  // Время (в минутах), через которое неоплаченная бронь места снимается автоматически.
  reservationTtlMinutes: num(process.env.RESERVATION_TTL_MINUTES, 15),

  // Ограничения API для неавторизованных запросов.
  anonRateLimit: num(process.env.ANON_RATE_LIMIT, 100), // запросов за окно
  anonRateWindowMinutes: num(process.env.ANON_RATE_WINDOW_MINUTES, 15),

  intertraff: {
    apiKey: process.env.INTERTRAFF_API_KEY || '',
    region: process.env.INTERTRAFF_REGION || 'eu',
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  },
};

export const isIntertraffConfigured = () =>
  Boolean(config.intertraff.apiKey);
export const isGoogleAuthConfigured = () => Boolean(config.google.clientId);