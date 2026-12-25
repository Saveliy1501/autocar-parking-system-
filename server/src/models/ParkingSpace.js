import mongoose from 'mongoose';

export const SPACE_STATUSES = ['free', 'reserved', 'rented', 'occupied', 'maintenance'];
export const SPACE_TYPES = ['standard', 'large', 'electric', 'disabled'];
export const SPACE_ZONES = ['A', 'B', 'C', 'D'];


const parkingSpaceSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      required: [true, 'Номер места обязателен'],
      unique: true,
      min: [1, 'Номер места — от 1'],
      max: [999, 'Номер места — не более 999'],
      validate: { validator: Number.isInteger, message: 'Номер места — целое число' },
    },
    price: {
      type: Number,
      required: [true, 'Цена обязательна'],
      min: [1, 'Цена — минимум 1 BYN'],
      max: [10000, 'Цена — максимум 10000 BYN'],
    },
    zone: { type: String, enum: { values: SPACE_ZONES, message: 'Зона: A, B, C или D' }, default: 'A' },
    level: {
      type: Number,
      default: 1,
      min: [-3, 'Уровень — от -3'],
      max: [10, 'Уровень — до 10'],
      validate: { validator: Number.isInteger, message: 'Уровень — целое число' },
    },
    type: { type: String, enum: { values: SPACE_TYPES, message: 'Недопустимый тип места' }, default: 'standard' },
    status: { type: String, enum: { values: SPACE_STATUSES, message: 'Недопустимый статус' }, default: 'free' },
    description: { type: String, trim: true, maxlength: [300, 'Описание — максимум 300 символов'] },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    paidUntil: { type: Date, default: null },
    currentCar: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', default: null },
    occupiedSince: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

parkingSpaceSchema.virtual('isPaid').get(function isPaid() {
  return Boolean(this.paidUntil && this.paidUntil.getTime() >= Date.now());
});

parkingSpaceSchema.pre('validate', function checkConsistency() {
  if (['rented', 'occupied'].includes(this.status) && !this.client) {
    this.invalidate('client', 'Для арендованного/занятого места нужен клиент');
  }
  if (this.status === 'occupied' && !this.currentCar) {
    this.invalidate('currentCar', 'Для занятого места нужен автомобиль');
  }
});

export const ParkingSpace = mongoose.model('ParkingSpace', parkingSpaceSchema);
