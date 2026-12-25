import mongoose from 'mongoose';

export const EVENT_TYPES = ['entry', 'exit', 'denied', 'violation', 'maintenance', 'notify', 'reservation', 'payment'];

// Журнал событий автостоянки: въезды/выезды, отказы, нарушения, уведомления клиентам и т.д.
const parkingEventSchema = new mongoose.Schema(
  {
    type: { type: String, enum: { values: EVENT_TYPES, message: 'Недопустимый тип события' }, required: true },
    plate: { type: String, trim: true, uppercase: true, maxlength: 20 },
    space: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkingSpace', default: null },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    car: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', default: null },
    message: {
      type: String,
      required: [true, 'Описание события обязательно'],
      trim: true,
      minlength: [3, 'Описание — минимум 3 символа'],
      maxlength: [500, 'Описание — максимум 500 символов'],
    },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

parkingEventSchema.index({ createdAt: -1 });

export const ParkingEvent = mongoose.model('ParkingEvent', parkingEventSchema);
