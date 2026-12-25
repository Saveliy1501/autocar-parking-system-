import mongoose from 'mongoose';

const nameRule = (label) => ({
  type: String,
  trim: true,
  maxlength: [50, `${label} — максимум 50 символов`],
  match: [/^[A-Za-zА-Яа-яЁёІіЎў' -]*$/, `${label}: допустимы только буквы, пробел, дефис и апостроф`],
});

// Клиент автостоянки. Оплачивает место ежемесячно, может владеть несколькими автомобилями.
const clientSchema = new mongoose.Schema(
  {
    lastName: { ...nameRule('Фамилия'), required: [true, 'Фамилия обязательна'], minlength: [2, 'Фамилия — минимум 2 символа'] },
    firstName: { ...nameRule('Имя'), required: [true, 'Имя обязательно'], minlength: [2, 'Имя — минимум 2 символа'] },
    middleName: nameRule('Отчество'),
    phone: {
      type: String,
      required: [true, 'Телефон обязателен'],
      trim: true,
      match: [/^\+?\d[\d\s()-]{6,18}\d$/, 'Телефон в формате +375 (29) 123-45-67'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 120,
      match: [/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Некорректный e-mail'],
    },
    passport: {
      type: String,
      trim: true,
      uppercase: true,
      match: [/^$|^[A-Z]{2}\d{7}$/, 'Паспорт в формате AB1234567'],
    },
    birthDate: {
      type: Date,
      validate: {
        validator: (v) => {
          if (!v) return true;
          const age = (Date.now() - v.getTime()) / (365.25 * 24 * 3600 * 1000);
          return age >= 18 && age <= 120;
        },
        message: 'Клиенту должно быть от 18 до 120 лет',
      },
    },
    comment: { type: String, trim: true, maxlength: [500, 'Комментарий — максимум 500 символов'] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

clientSchema.virtual('fullName').get(function fullName() {
  return [this.lastName, this.firstName, this.middleName].filter(Boolean).join(' ');
});

// Связь «многие ко многим» хранится в автомобиле (Car.owners) — здесь только виртуальное поле.
clientSchema.virtual('cars', { ref: 'Car', localField: '_id', foreignField: 'owners' });
clientSchema.virtual('spaces', { ref: 'ParkingSpace', localField: '_id', foreignField: 'client' });

clientSchema.index({ lastName: 1, firstName: 1 });

export const Client = mongoose.model('Client', clientSchema);
