import mongoose from 'mongoose';

export const CAMERA_STATUSES = ['online', 'degraded', 'offline', 'maintenance'];

// Камера системы видеонаблюдения автостоянки.
const cameraSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Код камеры обязателен'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [/^CAM-\d{2,3}$/, 'Код камеры в формате CAM-01'],
    },
    name: { type: String, required: [true, 'Название обязательно'], trim: true, maxlength: 60 },
    location: { type: String, trim: true, maxlength: 120 },
    zone: { type: String, enum: ['A', 'B', 'C', 'D', 'GATE'], default: 'A' },
    status: { type: String, enum: CAMERA_STATUSES, default: 'online' },
    fps: { type: Number, min: 0, max: 120, default: 25 },
    lastPing: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const Camera = mongoose.model('Camera', cameraSchema);
