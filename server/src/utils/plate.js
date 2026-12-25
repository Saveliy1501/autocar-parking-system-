// Работа с номерными знаками: нормализация и проверка формата.
// Кириллические буквы, совпадающие по написанию с латинскими, приводятся к латинице
// (на белорусских/российских номерах используются именно такие буквы).
const CYR_TO_LAT = {
  А: 'A', В: 'B', Е: 'E', І: 'I', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X',
};

// Номер для отображения: верхний регистр, латиница, одиночные пробелы.
export function formatPlate(raw = '') {
  return String(raw)
    .toUpperCase()
    .replace(/[АВЕІКМНОРСТУХ]/g, (ch) => CYR_TO_LAT[ch] || ch)
    .replace(/\s+/g, ' ')
    .trim();
}

// Ключ для поиска/сравнения: только буквы и цифры.
export function plateKey(raw = '') {
  return formatPlate(raw).replace(/[^A-Z0-9]/g, '');
}

// 4–10 символов (буквы/цифры), допускаются пробелы и дефисы, обязательно хотя бы одна цифра.
export const PLATE_REGEX = /^(?=.*\d)[A-Z0-9][A-Z0-9 -]{2,10}[A-Z0-9]$/;

export function isValidPlate(raw) {
  const plate = formatPlate(raw);
  const key = plateKey(plate);
  return PLATE_REGEX.test(plate) && key.length >= 4 && key.length <= 10;
}
