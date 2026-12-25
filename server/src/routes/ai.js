import { Router } from 'express';
import multer from 'multer';
import { recognizePlate } from '../services/plateRecognition.js';
import { badRequest, HttpError } from '../utils/http.js';
import { aiLimiter } from '../middleware/rateLimit.js';

const router = Router(); // требует авторизации
router.use(aiLimiter);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, /^image\/(jpeg|png)$/.test(file.mimetype));
  },
});

router.post('/plate', imageUpload.single('image'), async (req, res) => {
  if (!req.file) {
    throw badRequest('Загрузите изображение JPG или PNG до 5 МБ', { image: 'Нужно изображение JPG или PNG' });
  }

  try {
    const result = await recognizePlate(req.file.buffer, req.file.mimetype);
    res.json({
      ...result,
      fileName: req.file.originalname,
      size: req.file.size,
    });
  } catch (err) {
    throw new HttpError(502, `Сервис распознавания номеров недоступен: ${err.message}`);
  }
});

export default router;
