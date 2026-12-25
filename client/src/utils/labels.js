// Человекочитаемые подписи для значений перечислений.
export const SPACE_STATUS = {
  free: 'Свободно',
  reserved: 'Забронировано',
  rented: 'Арендовано',
  occupied: 'Занято',
  maintenance: 'Обслуживание',
};
export const SPACE_TYPE = { standard: 'Стандарт', large: 'Большое', electric: 'Электрозарядка', disabled: 'Для инвалидов' };
export const CAMERA_STATUS = { online: 'В сети', degraded: 'Помехи', offline: 'Нет связи', maintenance: 'Перезапуск' };
export const PAYMENT_METHOD = { cash: 'Наличные', card: 'Карта', online: 'Онлайн' };
export const EVENT_TYPE = {
  entry: 'Въезд',
  exit: 'Выезд',
  denied: 'Отказ',
  violation: 'Нарушение',
  maintenance: 'Обслуживание',
  notify: 'Уведомление',
  reservation: 'Бронь',
  payment: 'Оплата',
};
export const SEVERITY = { info: 'Инфо', warning: 'Внимание', critical: 'Критично' };
export const AI_MODE = {
  intertraff: 'Intertraff VMM',
  'not-configured': 'Не настроено',
};

export const fullName = (c) => (c ? [c.lastName, c.firstName, c.middleName].filter(Boolean).join(' ') : '—');
export const shortName = (c) =>
  c ? `${c.lastName} ${c.firstName ? c.firstName[0] + '.' : ''}${c.middleName ? c.middleName[0] + '.' : ''}` : '—';
