import mongoose from 'mongoose';

export const PAYMENT_METHODS = ['cash', 'card', 'online'];

// Ежемесячная оплата места клиентом.
const paymentSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: [true, 'Клиент обязателен'] },
    space: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkingSpace', required: [true, 'Место обязательно'] },
    months: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'Период — от 1 месяца'],
      max: [12, 'Период — не более 12 месяцев'],
      validate: { validator: Number.isInteger, message: 'Количество месяцев — целое число' },
    },
    amount: {
      type: Number,
      required: [true, 'Сумма обязательна'],
      min: [0.01, 'Сумма должна быть положительной'],
      max: [1000000, 'Слишком большая сумма'],
    },
    method: { type: String, enum: { values: PAYMENT_METHODS, message: 'Способ оплаты: cash, card или online' }, default: 'card' },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    paidAt: { type: Date, default: Date.now },
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation', default: null },
    note: { type: String, trim: true, maxlength: [300, 'Примечание — максимум 300 символов'] },
  },
  { timestamps: true },
);

paymentSchema.pre('validate', function checkPeriod() {
  if (this.periodStart && this.periodEnd && this.periodEnd <= this.periodStart) {
    this.invalidate('periodEnd', 'Окончание периода должно быть позже начала');
  }
});

export const Payment = mongoose.model('Payment', paymentSchema);
