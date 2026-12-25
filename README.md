# AutoCar — автоматизированная система управления автостоянкой

Full-stack веб-приложение для круглосуточной отапливаемой автостоянки: учёт мест и клиентов,
ежемесячные оплаты и брони, контроль въезда/выезда по распознаванию номерных знаков,
мониторинг камер и журнал событий.

**Стек:** React 19 · React Router 7 · Vite · Node.js 24 · Express 5 · MongoDB 8 · Mongoose 9 ·
JWT · Google OAuth · Intertraff VMM (CV/OCR) · CSS без фреймворков.

---

## Что умеет система

- **Каталог парковочных мест** — поиск, сортировка, фильтры, интерактивная схема занятости,
  карточка места; гость видит только публичные данные.
- **Клиенты, автомобили, оплаты** — полный CRUD, связь «клиент ↔ автомобиль» многие-ко-многим,
  оплата на 1–12 месяцев, сторно платежа, список должников.
- **Брони с таймаутом** — неоплаченная бронь автоматически снимается через заданный TTL (по умолчанию 15 мин);
  таймеры переживают перезапуск сервера, обратный отсчёт на клиенте сохраняется в `localStorage`.
- **КПП и контроль доступа** — въезд/выезд по номеру: распознавание → проверка прав и оплаты →
  открытие шлагбаума; нарушения фиксируются в журнале.
- **Распознавание номеров** — загрузка фото (файл, drag-and-drop, Ctrl+V), конвертация в JPEG на клиенте,
  отправка через `XMLHttpRequest` с прогрессом и отменой, результат — через AI-сервис Intertraff.
- **Мониторинг** — периодический опрос статуса камер и занятости мест (симулятор камер на сервере),
  статус-индикаторы, уведомления о событиях.
- **Авторизация** — JWT (логин/пароль, bcrypt) и вход через Google (Google Identity Services),
  роли `admin`/`operator`, rate limiting для гостей и отдельных эндпоинтов.
- **Даты и время** — отображение в часовом поясе пользователя и в UTC, живые часы в шапке/подвале.

---

## Архитектура

```
LR4/
├── server/                  REST API (Express 5, ES modules, Node 24)
│   ├── src/
│   │   ├── models/          8 моделей Mongoose: User, Client, Car, ParkingSpace,
│   │   │                    Payment, Reservation, Camera, ParkingEvent
│   │   ├── routes/          auth, spaces, clients, cars, payments, reservations,
│   │   │                    access, cameras, ai, stats
│   │   ├── services/        reservationTimer, cameraSimulator, plateRecognition, events
│   │   ├── middleware/      auth (JWT), rateLimit, errors
│   │   ├── utils/           parseListQuery, нормализация номеров
│   │   ├── config.js        конфигурация из .env
│   │   └── seed.js          генерация демо-данных (≥10 записей в каждом списке)
│   └── .env.example
├── client/                  SPA (React 19 + Vite)
│   ├── public/samples/      демо-фото номеров для распознавания
│   └── src/
│       ├── components/      LicensePlateReader, ParkingMonitor, BillingManager,
│       │                    AccessControl, ParkingScheme, ErrorBoundary, ...
│       ├── pages/           13 страниц (каталог, карточки, мониторинг, КПП, оплаты, ...)
│       ├── context/         AuthContext, ThemeContext, NotificationContext
│       ├── hooks/           useForm, useResourceList (debounce-поиск)
│       ├── api/             fetch-клиент + XHR-клиент
│       ├── utils/           валидация, работа со временем, image, timerStore
│       └── styles/          CSS-переменные, темы, Flexbox/Grid, анимации, адаптив
├── scripts/start-mongo.js   запуск локального mongod с данными в ./data/db
└── package.json             npm-скрипты для запуска всего стека
```

В продакшен-режиме (`npm run build && npm start`) Express раздаёт собранный SPA из `client/dist`
и обрабатывает клиентские маршруты `/{*splat}`, т.е. приложение запускается одним процессом.

---

## Технические решения

### Backend

- **Express 5 + модульная структура**: отдельные роутеры на домен, общий префикс `/api`,
  централизованные `notFoundHandler` / `errorHandler`, единый формат ошибок для клиента.
- **Mongoose 9 + валидация на уровне схем**: `required`, `min/max`, `minlength/maxlength`,
  `match`, `enum`, `unique`, кастомные `validate`, хуки `pre('validate')`
  (нормализация госномеров, вычисление возраста 18–120 лет, уникальность номеров без учёта пробелов).
- **Связи**: `ParkingSpace` ↔ `Client` ↔ `Car` (`owners[]` — many-to-many), `Payment`/`Reservation`
  ссылаются на место и клиента; агрегации для статистики и должников (`routes/stats.js`, `payments.js`).
- **Поиск и сортировка на сервере**: `parseListQuery` собирает фильтры, `sort`, пагинацию из query-параметров,
  защищаясь от произвольных полей сортировки.
- **JWT-аутентификация**: `optionalAuth` (гостевой доступ к публичным данным) + `requireAuth`
  (изменяющие и персональные маршруты), токен в `Authorization: Bearer`, `bcryptjs` для паролей,
  проверка Google ID-токена через `google-auth-library`.
- **Безопасность**: `express-rate-limit` (общий лимит для анонимов, отдельные — на логин и AI),
  `cors` с белым списком origin, `trust proxy` для корректного определения IP за прокси,
  ограничение размера JSON, валидация загрузок через `multer`, секреты только в `.env`.
- **Фоновые процессы без внешней инфраструктуры**:
  - `reservationTimer` — `Map` активных `setTimeout`; при старте `restoreReservationTimers()`
    восстанавливает таймеры из БД по `expiresAt`;
  - `cameraSimulator` — периодическая смена статусов камер, старт/стоп при старте/остановке сервера;
  - graceful shutdown по `SIGINT`/`SIGTERM` (остановка симулятора, закрытие сервера, отключение от Mongo).
- **Интеграция с AI**: `plateRecognition.js` — двухшаговая схема Intertraff VMM
  (`UploadJpeg` → `ObjectDetection` с `Detect_license_plate`/`Read_license_plate`),
  конфигурируемые регион и ключ; без ключа сервис деградирует предсказуемо (понятная ошибка,
  остальной функционал работает).

### Frontend

- **React 19 + Vite**: быстрый dev-сервер с HMR, продакшен-сборка, алиасы путей,
  proxy для API в dev-режиме.
- **React Router 7**: вложенные маршруты, layout с навигацией, защита приватных страниц
  через `AuthContext`, страница 404.
- **Состояние**: три контекста (`Auth`, `Theme`, `Notification`), локальное состояние компонентов,
  `useReducer` для сложных сценариев (процесс въезда/выезда, уведомления);
  собственные хуки `useForm` и `useResourceList`.
- **Разные паттерны компонентов** — осознанный выбор под задачу:
  - `LicensePlateReader` — функциональный с `useRef`, drag-and-drop, вставкой из буфера;
  - `ParkingMonitor` — классовый с полным жизненным циклом и периодическим опросом;
  - `BillingManager` — стрелочная функция, таймеры броней и должники;
  - `AccessControl` — `useReducer` для конечного автомата въезда/выезда;
  - `ErrorBoundary` — классовый перехват ошибок рендера.
- **Асинхронность**:
  - `XMLHttpRequest` — для прогресса загрузки изображения и отмены, а также polling статуса камер;
  - `Promise`-цепочки для сценария «распознавание → проверка прав → шлагбаум»;
  - `Promise.all` для параллельной загрузки данных на страницах;
  - `async/await` в API-слое (`api/http.js`).
- **UX-детали**: debounce поиска, оптимистичные уведомления (toasts), сохранение таймеров
  в `localStorage`, клиентская валидация с сообщениями у полей и раскладкой серверных ошибок по полям,
  конвертация PNG/WEBP/BMP → JPEG перед отправкой в Intertraff (`utils/image.js`).
- **Стили без UI-фреймворков**: CSS-переменные, светлая/тёмная тема, Flexbox/Grid,
  transitions/animations (пульсирующие статусы, сканирование, шлагбаум), псевдоклассы
  `:hover/:focus/:focus-visible/:active/:disabled`, `@media`-адаптивность, BEM-нейминг.
  Интерактивная схема парковки с цветовыми статусами — `styles/parking.css`.

---

## Запуск

Требуется Node.js ≥ 22 и MongoDB 8. Если используется conda-окружение `myenv3.14`,
где уже стоят Node.js 24 и MongoDB 8.0:

```bash
conda activate myenv3.14
npm run install:all      # только при первом запуске / после клонирования
```

1. Поднять MongoDB (данные в `./data/db`):

   ```bash
   npm run db
   ```

2. Заполнить базу демо-данными (существующие данные удаляются):

   ```bash
   npm run seed
   ```

3. Запустить сервер (порт 5000) и клиент (порт 5173):

   ```bash
   npm run dev
   ```

   Или всё сразу (MongoDB + сервер + клиент): `npm run dev:all`.

4. Открыть <http://localhost:5173>.

Демо-аккаунты: **admin / admin123**, **operator / operator123** (или зарегистрируйте свой).

Продакшен-режим: `npm run build && npm start` — приложение доступно на <http://localhost:5000>.

## Настройки (`server/.env`, образец — `server/.env.example`)

| Переменная | Назначение |
|---|---|
| `MONGO_URI` | строка подключения к MongoDB |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | секрет и время жизни JWT |
| `RESERVATION_TTL_MINUTES` | через сколько минут снимается неоплаченная бронь (для демо можно поставить `1`) |
| `ANON_RATE_LIMIT`, `ANON_RATE_WINDOW_MINUTES` | лимит запросов для неавторизованных |
| `GOOGLE_CLIENT_ID` | вход через Google (OAuth Client ID типа *Web application*, Authorized JavaScript origins: `http://localhost:5173`, `http://localhost:5000`) |
| `INTERTRAFF_API_KEY`, `INTERTRAFF_REGION` | Intertraff VMM — распознавание номерных знаков |

Без `INTERTRAFF_API_KEY` распознавание вернёт понятную ошибку, но остальной функционал
(CRUD, авторизация, оплаты, мониторинг) полностью работоспособен.

---

## Модель данных (кратко)

- **ParkingSpace** — номер 1…999 (уникальный), цена, зона, уровень, тип, статус, клиент, `paidUntil`, текущий автомобиль.
- **Client** — ФИО, телефон, e-mail, паспорт, дата рождения, комментарий.
- **Car** — нормализованный госномер (уникальный), марка, модель, год, `owners[]`.
- **Payment** — оплата на 1–12 месяцев: период, сумма, способ, статус (в т.ч. сторно).
- **Reservation** — бронь места: `expiresAt`, статус `pending/paid/expired/cancelled`.
- **Camera**, **ParkingEvent** — камеры и журнал событий/нарушений.
- **User** — логин, bcrypt-хеш пароля или Google-профиль, роль.

---

## Страницы

Главная · Каталог мест · Карточка места · Мониторинг · КПП · Оплаты · Клиенты ·
Карточка клиента · Автомобили · Журнал · Вход/Регистрация · 404.
