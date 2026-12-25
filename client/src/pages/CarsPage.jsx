import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/http.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { useResourceList } from '../hooks/useResourceList.js';
import SearchSortBar from '../components/SearchSortBar.jsx';
import { Modal, Loader, EmptyState, ErrorMessage, DateTimeCell } from '../components/ui.jsx';
import { CarForm } from '../components/forms.jsx';
import { shortName } from '../utils/labels.js';

const SORT_OPTIONS = [
  { value: 'plate', label: 'Госномер' },
  { value: 'brand', label: 'Марка' },
  { value: 'model', label: 'Модель' },
  { value: 'year', label: 'Год выпуска' },
  { value: 'createdAt', label: 'Дата добавления' },
  { value: 'updatedAt', label: 'Дата изменения' },
];

export default function CarsPage() {
  const notify = useNotify();
  const list = useResourceList('/cars', { initialSort: 'plate' });
  const [editing, setEditing] = useState(null);

  const save = async (values) => {
    const saved = editing._id ? await api.put(`/cars/${editing._id}`, values) : await api.post('/cars', values);
    notify.success(`Автомобиль ${saved.plate} ${editing._id ? 'обновлён' : 'добавлен'}`);
    setEditing(null);
    list.reload();
  };

  const remove = async (car) => {
    if (!window.confirm(`Удалить автомобиль ${car.plate}?`)) return;
    try {
      await api.del(`/cars/${car._id}`);
      notify.success(`Автомобиль ${car.plate} удалён`);
      list.reload();
    } catch (err) {
      notify.error(err.message);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Автомобили</h1>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>
          + Новый автомобиль
        </button>
      </div>
      <p className="muted">У одного автомобиля может быть несколько владельцев, у клиента — несколько автомобилей.</p>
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
        placeholder="Госномер (можно без пробелов), марка, модель, цвет…"
        total={list.total}
      />
      <ErrorMessage error={list.error} onRetry={list.reload} />
      {list.loading && list.items.length === 0 ? (
        <Loader />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Госномер</th>
                <th>Автомобиль</th>
                <th>Год</th>
                <th>Владельцы</th>
                <th>Добавлен</th>
                <th>Изменён</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.items.map((car) => (
                <tr key={car._id}>
                  <td>
                    <span className="plate-mini">{car.plate}</span>
                  </td>
                  <td>
                    {car.brand} {car.model}
                    {car.color && <div className="muted">{car.color}</div>}
                  </td>
                  <td>{car.year || '—'}</td>
                  <td>
                    {car.owners.map((o) => (
                      <div key={o._id}>
                        <Link to={`/clients/${o._id}`}>{shortName(o)}</Link>
                      </div>
                    ))}
                  </td>
                  <td>
                    <DateTimeCell value={car.createdAt} compact />
                  </td>
                  <td>
                    <DateTimeCell value={car.updatedAt} compact />
                  </td>
                  <td className="row-actions">
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setEditing(car)}>
                      Изменить
                    </button>
                    <button type="button" className="btn btn--xs btn--danger-ghost" onClick={() => remove(car)}>
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.loading && list.items.length === 0 && <EmptyState title="Автомобили не найдены" />}
        </div>
      )}
      {editing && (
        <Modal title={editing._id ? `Автомобиль ${editing.plate}` : 'Новый автомобиль'} onClose={() => setEditing(null)} wide>
          <CarForm initial={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
