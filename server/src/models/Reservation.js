import mongoose from 'mongoose';

export const RESERVATION_STATUSES = ['pending', 'paid', 'expired', 'cancelled'];

// Бронь парковочного места. Если её не оплатить в течение 15 минут — снимается автоматически (setTimeout).
const reservationSchema = new mongoose.Schema(
  {
    space: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkingSpace', required: [true, 'Место обязательно'] },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: [true, 'Клиент обязателен'] },
    status: { type: String, enum: RESERVATION_STATUSES, default: 'pending' },
    expiresAt: { type: Date, required: true },
    closedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

reservationSchema.index({ status: 1, expiresAt: 1 });

export const Reservation = mongoose.model('Reservation', reservationSchema);
