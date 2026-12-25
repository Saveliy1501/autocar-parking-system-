import mongoose from 'mongoose';
import { formatPlate, plateKey, isValidPlate } from '../utils/plate.js';

// Автомобиль. У одного автомобиля может быть несколько клиентов-владельцев (owners),
// у одного клиента — несколько автомобилей.
const carSchema = new mongoose.Schema(
  {
    plate: {
      type: String,
      required: [true, 'Госномер обязателен'],
      set: formatPlate,
      validate: { validator: isValidPlate, message: 'Госномер: 4–10 букв/цифр, например 1234 AB-7' },
    },
    plateKey: { type: String, unique: true, index: true },
    brand: {
      type: String,
      required: [true, 'Марка обязательна'],
      trim: true,
      minlength: [2, 'Марка — минимум 2 символа'],
      maxlength: [40, 'Марка — максимум 40 символов'],
    },
    model: { type: String, trim: true, maxlength: [40, 'Модель — максимум 40 символов'] },
    color: { type: String, trim: true, maxlength: [30, 'Цвет — максимум 30 символов'] },
    year: {
      type: Number,
      min: [1950, 'Год выпуска — не раньше 1950'],
      validate: [
        { validator: Number.isInteger, message: 'Год выпуска — целое число' },
        { validator: (v) => v <= new Date().getFullYear() + 1, message: 'Год выпуска не может быть в будущем' },
      ],
    },
    owners: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Client' }],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'Укажите хотя бы одного владельца' },
    },
  },
  { timestamps: true },
);

carSchema.pre('validate', function syncPlateKey() {
  if (this.plate) this.plateKey = plateKey(this.plate);
});

export const Car = mongoose.model('Car', carSchema);
