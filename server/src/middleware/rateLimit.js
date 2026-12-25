import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';

const message = (text) => ({ message: text });

// Ограничение для неавторизованных запросов ко всему API (авторизованные не ограничиваются).
export const anonLimiter = rateLimit({
  windowMs: config.anonRateWindowMinutes * 60 * 1000,
  limit: config.anonRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => Boolean(req.user),
  message: message(
    `Превышен лимит запросов для гостей (${config.anonRateLimit} за ${config.anonRateWindowMinutes} мин). Войдите в систему.`,
  ),
});

// Защита от перебора паролей.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Слишком много попыток входа. Повторите через 15 минут.'),
});

// AI-операции дорогие — отдельный лимит даже для авторизованных.
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Слишком много запросов к AI-сервисам, подождите минуту.'),
});
