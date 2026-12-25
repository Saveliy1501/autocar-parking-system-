import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotificationContext.jsx';
import { useResourceList } from '../hooks/useResourceList.js';
import SearchSortBar from '../components/SearchSortBar.jsx';
import SpaceCard from '../components/SpaceCard.jsx';
import { Modal, Loader, EmptyState, ErrorMessage, StatusBadge, DateTimeCell } from '../components/ui.jsx';
import { SpaceForm, ReserveForm } from '../components/forms.jsx';
import { SPACE_STATUS, SPACE_TYPE } from '../utils/labels.js';
import { formatMoney, formatDate } from '../utils/time.js';

const SORT_OPTIONS = [
  { value: 'number', label: 'Номер' },
  { value: 'price', label: 'Цена' },
  { value: 'zone', label: 'Зона' },
  { value: 'level', label: 'Уровень' },
  { value: 'status', label: 'Статус' },
  { value: 'paidUntil', label: 'Оплачено до' },
  { value: 'createdAt', label: 'Дата добавления' },
  { value: 'updatedAt', label: 'Дата изменения' },
];

export default function SpacesPage() {
  const { isAuth, config } = useAuth();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem('autocar.catalogView') || 'cards';
    } catch {
      return 'cards';
    }
  });
  const [editing, setEditing] = useState(null); // null | {} (новое) | space
  const [reserving, setReserving] = useState(null);

  const filters = useMemo(
    () => ({ status: params.get('status') || '', zone: params.get('zone') || '', type: params.get('type') || '' }),
    [params],
  );
  const list = useResourceList('/spaces', { initialSort: 'number', filters });

  const handleFilter = (name) => (e) => {
    const next = new URLSearchParams(params);
    if (e.target.value) next.set(name, e.target.value);
    else next.delete(name);
    setParams(next, { replace: true });
  };

  const switchView = (v) => {
    setView(v);
    try {
      localStorage.setItem('autocar.catalogView', v);
    } catch {
      /* ignore */
    }
  };

  const saveSpace = async (values) => {
    const saved = editing?._id ? await api.put(`/spaces/${editing._id}`, values) : await api.post('/spaces', values);
    notify.success(editing?._id ? `Место №${saved.number} обновлено` : `Место №${saved.number} добавлено`);
    setEditing(null);
    list.reload();
  };

  const deleteSpace = async (space) => {
    if (!window.confirm(`Удалить место №${space.number}?`)) return;
    try {
      await api.del(`/spaces/${space._id}`);
      notify.success(`Место №${space.number} удалено`);
      list.reload();
    } catch (err) {
      notify.error(err.message);
    }
  };

  const onSpaceReserve = async (clientId) => {
    const { reservation, space } = await api.post(`/spaces/${reserving._id}/reserve`, { clientId });
    notify.success(`Место №${space.number} забронировано. Оплатите до ${new Date(reservation.expiresAt).toLocaleTimeString('ru-RU')}`, 6000);
    setReserving(null);
    list.reload();
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Каталог парковочных мест</h1>
        {isAuth && (
          <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>
            + Добавить место
          </button>
        )}
      </div>

      <SearchSortBar
        q={list.q}
        onSearch={list.setQ}
        sort={list.sort}
        order={list.order}
        sortOptions={SORT_OPTIONS}
        onSortChange={(s, o) => {
          list.setSort(s);
          list.setOrder(o);
        }}
        placeholder="Номер места, цена, описание…"
        total={list.total}
      >
        <select className="input" value={filters.status} onChange={handleFilter('status')} aria-label="Статус">
          <option value="">Все статусы</option>
          {Object.entries(SPACE_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className="input" value={filters.zone} onChange={handleFilter('zone')} aria-label="Зона">
          <option value="">Все зоны</option>
          {['A', 'B', 'C', 'D'].map((z) => (
            <option key={z} value={z}>
              Зона {z}
            </option>
          ))}
        </select>
        <select className="input" value={filters.type} onChange={handleFilter('type')} aria-label="Тип">
          <option value="">Все типы</option>
          {Object.entries(SPACE_TYPE).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <div className="segmented segmented--sm">
          <button type="button" className={`segmented__item${view === 'cards' ? ' segmented__item--active' : ''}`} onClick={() => switchView('cards')}>
            ▦ Карточки
          </button>
          <button type="button" className={`segmented__item${view === 'table' ? ' segmented__item--active' : ''}`} onClick={() => switchView('table')}>
            ☰ Таблица
          </button>
        </div>
      </SearchSortBar>

      <ErrorMessage error={list.error} onRetry={list.reload} />
      {list.loading && list.items.length === 0 && <Loader />}
      {!list.loading && list.items.length === 0 && <EmptyState title="Места не найдены" hint="Измените условия поиска или фильтры" />}

      {view === 'cards' ? (
        <div className={`card-grid${list.loading ? ' is-loading' : ''}`}>
          {list.items.map((s) => (
            <SpaceCard key={s._id} space={s} canEdit={isAuth} onEdit={setEditing} onDelete={deleteSpace} onReserve={setReserving} />
          ))}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>№</th>
                <th>Статус</th>
                <th>Зона/ур.</th>
                <th>Тип</th>
                <th className="num">Цена</th>
                <th>Оплачено до</th>
                <th>Добавлено</th>
                <th>Изменено</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((s) => (
                <tr key={s._id}>
                  <td>
                    <Link to={`/spaces/${s._id}`} className="mono">
                      №{s.number}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={s.status} size="sm" />
                  </td>
                  <td>
                    {s.zone}/{s.level}
                  </td>
                  <td>{SPACE_TYPE[s.type]}</td>
                  <td className="num mono">{formatMoney(s.price)}</td>
                  <td>{formatDate(s.paidUntil)}</td>
                  <td>
                    <DateTimeCell value={s.createdAt} compact />
                  </td>
                  <td>
                    <DateTimeCell value={s.updatedAt} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={editing._id ? `Место №${editing.number}` : 'Новое место'} onClose={() => setEditing(null)}>
          <SpaceForm initial={editing} onSubmit={saveSpace} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {reserving && (
        <Modal title="Бронирование места" onClose={() => setReserving(null)}>
          <ReserveForm space={reserving} ttlMinutes={config.reservationTtlMinutes} onSubmit={onSpaceReserve} onCancel={() => setReserving(null)} />
        </Modal>
      )}
    </div>
  );
}
