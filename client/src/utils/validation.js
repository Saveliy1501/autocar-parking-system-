const NAME_RX = /^[A-Za-zА-Яа-яЁёІіЎў' -]*$/;
const PHONE_RX = /^\+?\d[\d\s()-]{6,18}\d$/;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSPORT_RX = /^[A-Z]{2}\d{7}$/;
const USERNAME_RX = /^[a-z0-9_.-]+$/;

const CYR_TO_LAT = { А: 'A', В: 'B', Е: 'E', І: 'I', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' };
export const formatPlate = (raw = '') =>
  String(raw)
    .toUpperCase()
    .replace(/[АВЕІКМНОРСТУХ]/g, (ch) => CYR_TO_LAT[ch] || ch)
    .replace(/\s+/g, ' ')
    .trim();

export function isValidPlate(raw) {
  const plate = formatPlate(raw);
  const key = plate.replace(/[^A-Z0-9]/g, '');
  return /^(?=.*\d)[A-Z0-9][A-Z0-9 -]{2,10}[A-Z0-9]$/.test(plate) && key.length >= 4 && key.length <= 10;
}

const clean = (errors) => Object.fromEntries(Object.entries(errors).filter(([, v]) => v));

const nameError = (value, label, required = true) => {
  const v = (value || '').trim();
  if (!v) return required ? `${label} обязательно` : '';
  if (v.length < 2) return `${label} — минимум 2 символа`;
  if (v.length > 50) return `${label} — максимум 50 символов`;
  if (!NAME_RX.test(v)) return `${label}: только буквы, пробел, дефис`;
  return '';
};

export function validateClient(v) {
  let birthDate = '';
  if (v.birthDate) {
    const age = (Date.now() - new Date(v.birthDate).getTime()) / (365.25 * 24 * 3600 * 1000);
    if (Number.isNaN(age)) birthDate = 'Некорректная дата';
    else if (age < 18 || age > 120) birthDate = 'Клиенту должно быть от 18 до 120 лет';
  }
  return clean({
    lastName: nameError(v.lastName, 'Фамилия'),
    firstName: nameError(v.firstName, 'Имя'),
    middleName: nameError(v.middleName, 'Отчество', false),
    phone: !v.phone?.trim() ? 'Телефон обязателен' : !PHONE_RX.test(v.phone.trim()) ? 'Формат: +375 (29) 123-45-67' : '',
    email: v.email && !EMAIL_RX.test(v.email.trim()) ? 'Некорректный e-mail' : '',
    passport: v.passport && !PASSPORT_RX.test(v.passport.trim().toUpperCase()) ? 'Формат: AB1234567' : '',
    birthDate,
    comment: v.comment && v.comment.length > 500 ? 'Максимум 500 символов' : '',
  });
}

export function validateCar(v) {
  const year = v.year === '' || v.year === undefined ? null : Number(v.year);
  return clean({
    plate: !v.plate?.trim() ? 'Госномер обязателен' : !isValidPlate(v.plate) ? 'Например: 1234 AB-7' : '',
    brand: !v.brand?.trim() ? 'Марка обязательна' : v.brand.trim().length < 2 ? 'Минимум 2 символа' : v.brand.length > 40 ? 'Максимум 40 символов' : '',
    model: v.model && v.model.length > 40 ? 'Максимум 40 символов' : '',
    color: v.color && v.color.length > 30 ? 'Максимум 30 символов' : '',
    year:
      year === null
        ? ''
        : !Number.isInteger(year)
          ? 'Целое число'
          : year < 1950 || year > new Date().getFullYear() + 1
            ? `От 1950 до ${new Date().getFullYear() + 1}`
            : '',
    owners: !v.owners?.length ? 'Выберите хотя бы одного владельца' : '',
  });
}

export function validateSpace(v) {
  const number = Number(v.number);
  const price = Number(v.price);
  const level = Number(v.level);
  return clean({
    number: v.number === '' || v.number === undefined ? 'Номер обязателен' : !Number.isInteger(number) || number < 1 || number > 999 ? 'Целое число от 1 до 999' : '',
    price: v.price === '' || v.price === undefined ? 'Цена обязательна' : !(price >= 1 && price <= 10000) ? 'От 1 до 10000 BYN' : '',
    level: v.level !== '' && (!Number.isInteger(level) || level < -3 || level > 10) ? 'Целое число от -3 до 10' : '',
    zone: !['A', 'B', 'C', 'D'].includes(v.zone) ? 'Выберите зону' : '',
    description: v.description && v.description.length > 300 ? 'Максимум 300 символов' : '',
  });
}

export function validatePayment(v) {
  const months = Number(v.months);
  return clean({
    clientId: !v.clientId ? 'Выберите клиента' : '',
    spaceId: !v.spaceId ? 'Выберите место' : '',
    months: !Number.isInteger(months) || months < 1 || months > 12 ? 'От 1 до 12 месяцев' : '',
    method: !['cash', 'card', 'online'].includes(v.method) ? 'Выберите способ оплаты' : '',
    note: v.note && v.note.length > 300 ? 'Максимум 300 символов' : '',
  });
}

export function validateLogin(v) {
  return clean({
    username: !v.username?.trim() ? 'Введите логин' : '',
    password: !v.password ? 'Введите пароль' : '',
  });
}

export function validateRegister(v) {
  const username = (v.username || '').trim().toLowerCase();
  return clean({
    username: !username
      ? 'Введите логин'
      : username.length < 3 || username.length > 32
        ? 'От 3 до 32 символов'
        : !USERNAME_RX.test(username)
          ? 'Латиница, цифры, _ . -'
          : '',
    email: v.email && !EMAIL_RX.test(v.email.trim()) ? 'Некорректный e-mail' : '',
    password: !v.password
      ? 'Введите пароль'
      : v.password.length < 6
        ? 'Минимум 6 символов'
        : !/[A-Za-zА-Яа-я]/.test(v.password) || !/\d/.test(v.password)
          ? 'Нужны буквы и цифры'
          : '',
    password2: v.password !== v.password2 ? 'Пароли не совпадают' : '',
  });
}

export function validateNotify(v) {
  const text = (v.message || '').trim();
  return clean({ message: text.length < 3 ? 'Минимум 3 символа' : text.length > 300 ? 'Максимум 300 символов' : '' });
}
