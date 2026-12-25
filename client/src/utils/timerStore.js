// Хранение состояния таймеров брони в localStorage: после перезагрузки страницы
// обратный отсчёт продолжается с того же места.
const KEY = 'autocar.reservationTimers';

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};
const write = (data) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
};

export const timerStore = {
  all: () => read(),
  get: (id) => read()[id] || null,
  save(id, data) {
    const all = read();
    all[id] = { ...all[id], ...data, savedAt: new Date().toISOString() };
    write(all);
  },
  remove(id) {
    const all = read();
    delete all[id];
    write(all);
  },
  // Убираем записи о бронях, которых больше нет на сервере.
  retain(ids) {
    const keep = new Set(ids.map(String));
    const all = read();
    Object.keys(all).forEach((id) => !keep.has(id) && delete all[id]);
    write(all);
  },
};
