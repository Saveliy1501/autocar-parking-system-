import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/index.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { badRequest, HttpError } from '../utils/http.js';
import { config, isGoogleAuthConfigured, isIntertraffConfigured } from '../config.js';

const router = Router();
const googleClient = isGoogleAuthConfigured() ? new OAuth2Client(config.google.clientId) : null;

const respondWithToken = async (res, user, status = 200) => {
  user.lastLoginAt = new Date();
  await user.save();
  res.status(status).json({ token: signToken(user), user: user.toPublic() });
};

router.get('/config', (_req, res) => {
  res.json({
    googleClientId: config.google.clientId || null,
    reservationTtlMinutes: config.reservationTtlMinutes,
    ai: {
      plateRecognition: isIntertraffConfigured() ? 'intertraff' : 'not-configured',
    },
  });
});

router.post('/register', loginLimiter, async (req, res) => {
  const { username, password, email, displayName } = req.body || {};
  const errors = {};
  if (typeof password !== 'string' || password.length < 6) errors.password = 'Пароль — минимум 6 символов';
  else if (password.length > 72) errors.password = 'Пароль — максимум 72 символа';
  else if (!/[A-Za-zА-Яа-я]/.test(password) || !/\d/.test(password)) errors.password = 'Пароль должен содержать буквы и цифры';
  if (typeof username !== 'string' || !username.trim()) errors.username = 'Логин обязателен';
  if (Object.keys(errors).length) throw badRequest('Ошибка валидации данных', errors);

  if (await User.exists({ username: username.trim().toLowerCase() })) {
    throw new HttpError(409, 'Пользователь с таким логином уже существует', { username: 'Логин занят' });
  }
  const user = new User({ username, email: email || undefined, displayName, provider: 'local' });
  await user.setPassword(password);
  await user.validate();
  await respondWithToken(res, user, 201);
});

router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    throw badRequest('Введите логин и пароль', {
      ...(username ? {} : { username: 'Логин обязателен' }),
      ...(password ? {} : { password: 'Пароль обязателен' }),
    });
  }
  const user = await User.findOne({ username: String(username).trim().toLowerCase() }).select('+passwordHash');
  if (!user || !(await user.checkPassword(String(password)))) {
    throw new HttpError(401, 'Неверный логин или пароль');
  }
  await respondWithToken(res, user);
});

router.post('/google', loginLimiter, async (req, res) => {
  if (!googleClient) throw new HttpError(501, 'Вход через Google не настроен (GOOGLE_CLIENT_ID)');
  const { credential } = req.body || {};
  if (!credential) throw badRequest('Нет токена Google');

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: config.google.clientId });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Токен Google недействителен');
  }
  if (!payload?.email_verified) throw new HttpError(401, 'E-mail аккаунта Google не подтверждён');

  let user = await User.findOne({ googleId: payload.sub });
  if (!user) {
    const base = payload.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24) || 'user';
    let username = base.length >= 3 ? base : `${base}_g`;
    let i = 1;
    while (await User.exists({ username })) username = `${base}${i++}`;
    user = new User({
      username,
      email: payload.email,
      displayName: payload.name,
      avatar: payload.picture,
      googleId: payload.sub,
      provider: 'google',
    });
  }
  await respondWithToken(res, user);
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

export default router;
