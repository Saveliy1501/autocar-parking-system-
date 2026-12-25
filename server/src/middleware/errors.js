import mongoose from 'mongoose';
import multer from 'multer';
import { HttpError } from '../utils/http.js';

const DUPLICATE_MESSAGES = {
  number: 'Место с таким номером уже существует',
  plateKey: 'Автомобиль с таким госномером уже существует',
  username: 'Пользователь с таким логином уже существует',
  code: 'Камера с таким кодом уже существует',
};

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Маршрут ${req.method} ${req.originalUrl} не найден` });
}


export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, errors: err.errors });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = {};
    for (const [field, e] of Object.entries(err.errors)) {
      errors[field] = e.kind === 'Number' || e.name === 'CastError' ? `Поле «${field}»: некорректное значение` : e.message;
    }
    return res.status(400).json({ message: 'Ошибка валидации данных', errors });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ message: `Некорректное значение поля «${err.path}»` });
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0];
    const text = DUPLICATE_MESSAGES[field] || 'Запись с такими данными уже существует';
    return res.status(409).json({ message: text, errors: { [field === 'plateKey' ? 'plate' : field]: text } });
  }
  if (err instanceof multer.MulterError) {
    const text = err.code === 'LIMIT_FILE_SIZE' ? 'Файл слишком большой' : `Ошибка загрузки: ${err.message}`;
    return res.status(400).json({ message: text });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Некорректный JSON в теле запроса' });
  }
  console.error('[error]', err);
  res.status(500).json({ message: 'Внутренняя ошибка сервера' });
}
