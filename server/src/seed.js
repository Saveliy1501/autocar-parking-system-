// Наполнение БД демонстрационными данными (не менее 10 записей в каждом списке).
// Запуск: npm run seed (из корня проекта). ВНИМАНИЕ: существующие данные удаляются.
import mongoose from 'mongoose';
import { config } from './config.js';
import { User, Client, Car, ParkingSpace, Payment, Reservation, Camera, ParkingEvent } from './models/index.js';

const DAY = 24 * 3600 * 1000;
const daysFromNow = (d) => new Date(Date.now() + d * DAY);
const addMonths = (date, m) => {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + m);
  return d;
};

const CLIENTS = [
  ['Иванов', 'Сергей', 'Петрович', '+375 (29) 111-22-33', 'ivanov@mail.by', 'AB1234567', '1985-03-14', 'Постоянный клиент'],
  ['Петрова', 'Анна', 'Игоревна', '+375 (33) 222-33-44', 'petrova@mail.by', 'MP7654321', '1990-07-02', ''],
  ['Сидоренко', 'Олег', 'Викторович', '+375 (44) 333-44-55', '', 'HB2345678', '1978-11-21', 'Два автомобиля'],
  ['Ковалёв', 'Дмитрий', 'Андреевич', '+375 (29) 444-55-66', 'kovalev@gmail.com', 'KH3456789', '1988-01-30', ''],
  ['Новик', 'Елена', 'Сергеевна', '+375 (25) 555-66-77', 'novik@tut.by', 'AB4567890', '1995-05-17', 'Просит SMS-уведомления'],
  ['Жук', 'Андрей', 'Николаевич', '+375 (29) 666-77-88', '', 'MC5678901', '1972-09-09', ''],
  ['Козлова', 'Марина', 'Олеговна', '+375 (33) 777-88-99', 'kozlova@yandex.by', 'AB6789012', '1983-12-25', 'Совладелец авто с мужем'],
  ['Козлов', 'Игорь', 'Владимирович', '+375 (33) 777-00-11', 'kozlov@yandex.by', 'AB6789013', '1981-04-04', ''],
  ['Мельник', 'Татьяна', 'Ивановна', '+375 (44) 888-99-00', 'melnik@mail.ru', 'HB7890123', '1966-06-06', 'Место для инвалидов'],
  ['Бондарь', 'Павел', 'Юрьевич', '+375 (29) 999-00-11', 'bondar@gmail.com', 'KB8901234', '1999-02-11', 'Электромобиль'],
  ['Шевчук', 'Наталья', 'Петровна', '+375 (25) 123-45-67', '', 'AB9012345', '1993-08-19', ''],
  ['Лукашевич', 'Виктор', 'Степанович', '+375 (29) 765-43-21', 'luk@tut.by', 'MP0123456', '1975-10-01', 'Задолженность по оплате'],
];

// [госномер, марка, модель, цвет, год, индексы владельцев]
const CARS = [
  ['1234 AB-7', 'Volkswagen', 'Passat B8', 'серый', 2017, [0]],
  ['5678 MK-7', 'Toyota', 'Camry', 'белый', 2020, [1]],
  ['9012 EX-7', 'Skoda', 'Octavia', 'синий', 2019, [2]],
  ['3456 EX-7', 'Renault', 'Logan', 'красный', 2015, [2]],
  ['7890 AH-5', 'BMW', 'X5', 'чёрный', 2021, [3]],
  ['2345 IT-7', 'Kia', 'Rio', 'зелёный', 2018, [4]],
  ['6789 BC-7', 'Geely', 'Coolray', 'оранжевый', 2023, [5]],
  ['0123 KM-7', 'Hyundai', 'Tucson', 'серебристый', 2022, [6, 7]],
  ['4567 OP-6', 'Lada', 'Vesta', 'белый', 2019, [7]],
  ['8901 HX-7', 'Mercedes-Benz', 'E 200', 'чёрный', 2016, [8]],
  ['1357 EB-7', 'Tesla', 'Model 3', 'белый', 2022, [9]],
  ['2468 TT-7', 'Nissan', 'Qashqai', 'бордовый', 2014, [10]],
  ['3690 PA-7', 'Audi', 'A6', 'серый', 2012, [11]],
  ['1470 CM-7', 'Ford', 'Focus', 'синий', 2011, [0, 1]],
  ['2580 IK-1', 'Mazda', 'CX-5', 'красный', 2020, [3]],
];

async function main() {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log(`[seed] ${config.mongoUri}`);
  await Promise.all([User, Client, Car, ParkingSpace, Payment, Reservation, Camera, ParkingEvent].map((m) => m.deleteMany({})));
  await Promise.all([User, Client, Car, ParkingSpace, Payment, Reservation, Camera, ParkingEvent].map((m) => m.syncIndexes()));

  // Пользователи
  const admin = new User({ username: 'admin', displayName: 'Администратор', email: 'admin@autocar.by', role: 'admin' });
  await admin.setPassword('admin123');
  const operator = new User({ username: 'operator', displayName: 'Оператор смены', email: 'operator@autocar.by', role: 'operator' });
  await operator.setPassword('operator123');
  await User.create([admin, operator]);

  // Клиенты
  const clients = await Client.create(
    CLIENTS.map(([lastName, firstName, middleName, phone, email, passport, birthDate, comment]) => ({
      lastName, firstName, middleName, phone, email, passport, birthDate: new Date(birthDate), comment,
    })),
  );

  // Автомобили (связь многие-ко-многим через owners)
  const cars = await Car.create(
    CARS.map(([plate, brand, model, color, year, owners]) => ({ plate, brand, model, color, year, owners: owners.map((i) => clients[i]._id) })),
  );

  // Парковочные места: 3 зоны по 10 мест + 2 на минус первом уровне
  const spacesData = [];
  const zones = [
    { zone: 'A', base: 100, level: 1, price: 90 },
    { zone: 'B', base: 200, level: 1, price: 75 },
    { zone: 'C', base: 300, level: 2, price: 60 },
  ];
  for (const z of zones) {
    for (let i = 1; i <= 10; i++) {
      const type = i === 1 ? 'disabled' : i === 2 && z.zone === 'A' ? 'electric' : i >= 9 ? 'large' : 'standard';
      const price = z.price + (type === 'large' ? 25 : type === 'electric' ? 35 : 0);
      spacesData.push({ number: z.base + i, zone: z.zone, level: z.level, type, price, description: `Зона ${z.zone}, ряд ${Math.ceil(i / 5)}` });
    }
  }
  spacesData.push({ number: 901, zone: 'D', level: -1, type: 'large', price: 120, description: 'Подземный уровень, для микроавтобусов' });
  spacesData.push({ number: 902, zone: 'D', level: -1, type: 'standard', price: 110, description: 'Подземный уровень, у лифта' });
  const spaces = await ParkingSpace.create(spacesData);
  const byNumber = Object.fromEntries(spaces.map((s) => [s.number, s]));

  // Аренда: [номер места, индекс клиента, месяцев оплачено (отрицательно — долг), индекс автомобиля на месте или null]
  const rentals = [
    [101, 8, 2, 9], // Мельник — место для инвалидов, авто на месте
    [102, 9, 3, 10], // Бондарь — электро
    [103, 0, 1, 0],
    [104, 1, 6, null],
    [105, 2, 1, 2],
    [106, 2, 1, null],
    [201, 3, 12, 4],
    [202, 4, 1, null],
    [203, 6, 2, 7],
    [204, 5, 1, null],
    [301, 10, 1, 11],
    [302, 11, -1, null], // долг
    [305, 7, 3, null],
  ];

  const payments = [];
  const now = new Date();
  for (const [num, ci, months, carIdx] of rentals) {
    const space = byNumber[num];
    const client = clients[ci];
    const start = months > 0 ? daysFromNow(-10 - ci) : daysFromNow(-45);
    const end = months > 0 ? addMonths(start, months) : addMonths(start, 1);
    const p = await Payment.create({
      client: client._id, space: space._id, months: Math.abs(months), amount: space.price * Math.abs(months),
      method: ['card', 'cash', 'online'][ci % 3], periodStart: start, periodEnd: end, paidAt: start,
      note: months > 0 ? 'Оплата по договору' : 'Просроченная оплата',
    });
    payments.push(p);
    space.client = client._id;
    space.paidUntil = end;
    if (carIdx !== null) {
      space.status = 'occupied';
      space.currentCar = cars[carIdx]._id;
      space.occupiedSince = new Date(now.getTime() - (ci + 1) * 3600 * 1000);
    } else {
      space.status = 'rented';
    }
    await space.save();
  }
  byNumber[110].status = 'maintenance';
  byNumber[110].description = 'Ремонт разметки';
  await byNumber[110].save();
  byNumber[309].status = 'maintenance';
  await byNumber[309].save();

  // Камеры
  await Camera.create([
    { code: 'CAM-01', name: 'Въезд — шлагбаум', location: 'КПП, въездная полоса', zone: 'GATE' },
    { code: 'CAM-02', name: 'Выезд — шлагбаум', location: 'КПП, выездная полоса', zone: 'GATE' },
    { code: 'CAM-03', name: 'Зона A — обзор', location: 'Потолок, 1 уровень, север', zone: 'A' },
    { code: 'CAM-04', name: 'Зона B — обзор', location: 'Потолок, 1 уровень, юг', zone: 'B' },
    { code: 'CAM-05', name: 'Зона C — обзор', location: '2 уровень, центр', zone: 'C', status: 'degraded', fps: 10 },
    { code: 'CAM-06', name: 'Подземный уровень', location: 'Уровень -1, лифт', zone: 'D' },
    { code: 'CAM-07', name: 'Пандус', location: 'Пандус между уровнями', zone: 'C' },
    { code: 'CAM-08', name: 'Пешеходный выход', location: 'Лестница, 1 уровень', zone: 'A', status: 'offline', fps: 0 },
    { code: 'CAM-09', name: 'Зона A — ряд 2', location: '1 уровень, восток', zone: 'A' },
    { code: 'CAM-10', name: 'Зона B — ряд 2', location: '1 уровень, запад', zone: 'B' },
  ]);

  // Журнал событий
  const ev = (type, message, extra = {}) => ({ type, message, createdBy: operator._id, ...extra });
  await ParkingEvent.create([
    ev('entry', `Въезд: ${cars[0].plate} → место №103. Шлагбаум открыт`, { plate: cars[0].plate, car: cars[0]._id, space: byNumber[103]._id, client: clients[0]._id }),
    ev('entry', `Въезд: ${cars[4].plate} → место №201. Шлагбаум открыт`, { plate: cars[4].plate, car: cars[4]._id, space: byNumber[201]._id, client: clients[3]._id }),
    ev('exit', `Выезд: ${cars[5].plate} → место №202. Шлагбаум открыт`, { plate: cars[5].plate, car: cars[5]._id, space: byNumber[202]._id, client: clients[4]._id }),
    ev('denied', 'Въезд запрещён: Автомобиль не зарегистрирован на стоянке', { plate: '7777 XX-7', severity: 'critical' }),
    ev('denied', 'Въезд запрещён: Аренда места не оплачена (задолженность)', { plate: cars[12].plate, car: cars[12]._id, space: byNumber[302]._id, severity: 'warning' }),
    ev('violation', 'Автомобиль занял чужое место №204', { plate: cars[8].plate, car: cars[8]._id, space: byNumber[204]._id, severity: 'warning' }),
    ev('maintenance', 'Место №110 переведено на обслуживание', { space: byNumber[110]._id, severity: 'warning' }),
    ev('maintenance', 'Перезапуск камеры CAM-05 (Зона C — обзор)'),
    ev('notify', `[SMS → ${clients[11].phone}] Напоминаем о задолженности за место №302`, { client: clients[11]._id }),
    ev('notify', `[EMAIL → ${clients[0].email}] Ваш договор продлён`, { client: clients[0]._id }),
    ev('payment', `Оплата ${byNumber[201].price * 12} BYN за место №201 (12 мес.)`, { client: clients[3]._id, space: byNumber[201]._id }),
    ev('reservation', 'Бронь места №208 снята автоматически: не оплачена вовремя', { space: byNumber[208]._id, severity: 'warning' }),
  ]);

  // Одна активная бронь — чтобы был виден таймер обратного отсчёта
  const resSpace = byNumber[205];
  await Reservation.create({ space: resSpace._id, client: clients[5]._id, expiresAt: new Date(Date.now() + config.reservationTtlMinutes * 60 * 1000), createdBy: operator._id });
  resSpace.status = 'reserved';
  resSpace.client = clients[5]._id;
  await resSpace.save();
  // Историческая (просроченная) бронь
  await Reservation.create({ space: byNumber[208]._id, client: clients[1]._id, status: 'expired', expiresAt: daysFromNow(-1), closedAt: daysFromNow(-1), createdBy: operator._id });

  const counts = await Promise.all([User, Client, Car, ParkingSpace, Payment, Reservation, Camera, ParkingEvent].map((m) => m.countDocuments()));
  console.log('[seed] готово:', Object.fromEntries(['users', 'clients', 'cars', 'spaces', 'payments', 'reservations', 'cameras', 'events'].map((k, i) => [k, counts[i]])));
  console.log('[seed] вход: admin / admin123  или  operator / operator123');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('[seed] ошибка:', err);
  await mongoose.disconnect();
  process.exit(1);
});
