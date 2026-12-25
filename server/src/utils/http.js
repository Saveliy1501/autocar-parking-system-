import mongoose from 'mongoose';

export class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export const badRequest = (message, errors) => new HttpError(400, message, errors);
export const notFound = (what = 'Запись') => new HttpError(404, `${what} не найдена`);

export function assertObjectId(id, what = 'Запись') {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, `${what}: некорректный идентификатор`);
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Универсальный разбор параметров списка: поиск (q), сортировка (sort, order), пагинация (page, limit).
 * @param {object} query req.query
 * @param {object} opts { searchFields: string[], numberFields: string[], sortFields: string[], defaultSort }
 */
export function parseListQuery(query, { searchFields = [], numberFields = [], sortFields = [], defaultSort = '-createdAt' } = {}) {
  const filter = {};
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const or = searchFields.map((f) => ({ [f]: rx }));
    const n = Number(q);
    if (Number.isFinite(n)) numberFields.forEach((f) => or.push({ [f]: n }));
    if (or.length) filter.$or = or;
  }

  let sort = defaultSort;
  if (typeof query.sort === 'string' && sortFields.includes(query.sort)) {
    sort = (query.order === 'desc' ? '-' : '') + query.sort;
  }

  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 100, 1), 500);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  return { filter, sort, limit, skip: (page - 1) * limit, page, q };
}

// Белый список полей из тела запроса (защита от mass assignment).
export function pick(body = {}, fields) {
  const out = {};
  for (const f of fields) if (Object.prototype.hasOwnProperty.call(body, f)) out[f] = body[f];
  return out;
}
