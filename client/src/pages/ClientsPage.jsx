import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/http.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { useResourceList } from '../hooks/useResourceList.js';
import SearchSortBar from '../components/SearchSortBar.jsx';
import { Modal, Loader, EmptyState, ErrorMessage, DateTimeCell } from '../components/ui.jsx';
import { ClientForm, NotifyForm } from '../components/forms.jsx';

const SORT_OPTIONS = [
  { value: 'lastName', label: 'Фамилия' },
  { value: 'firstName', label: 'Имя' },
  { value: 'phone', label: 'Телефон' },
  { value: 'createdAt', label: 'Дата добавления' },
  { value: 'updatedAt', label: 'Дата изменения' },
];

export default function ClientsPage() {
  const notify = useNotify();
  const list = useResourceList('/clients', { initialSort: 'lastName' });
  const [editing, setEditing] = useState(null);
  const [notifying, setNotifying] = useState(null);

  const save = async (values) => {
    const saved = editing._id ? await api.put(`/clients/${editing._id}`, values) : await api.post('/clients', values);
    notify.success(`${saved.fullName}: ${editing._id ? 'изменения сохранены' : 'клиент добавлен'}`);
    setEditing(null);
    list.reload();
  };

  const remove = async (client) => {
    if (!window.confirm(`Удалить клиента ${client.fullName}? Автомобили без других владельцев тоже будут удалены.`)) return;
    try {
      const res = await api.del(`/clients/${client._id}`);
      notify.success(`Клиент удалён${res.removedCars ? `, удалено автомобилей: ${res.removedCars}` : ''}`);
      list.reload();
    } catch (err) {
      notify.error(err.message);
    }
  };

  // onCustomerNotify
  const onCustomerNotify = async (values) => {
    await api.post(`/clients/${notifying._id}/notify`, values);
    notify.success(`Уведомление для ${notifying.fullName} отправлено`);
    setNotifying(null);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Клиенты</h1>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>
          + Новый клиент
        </button>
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
        placeholder="ФИО, телефон, e-mail, паспорт…"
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
                <th>ФИО</th>
                <th>Телефон / e-mail</th>
                <th>Автомобили</th>
                <th>Места</th>
                <th>Добавлен</th>
                <th>Изменён</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.items.map((c) => (
                <tr key={c._id}>
                  <td>
                    <Link to={`/clients/${c._id}`}>{c.fullName}</Link>
                    {c.comment && <div className="muted">{c.comment}</div>}
                  </td>
                  <td>
                    <div className="mono nowrap">{c.phone}</div>
                    <div className="muted">{c.email}</div>
                  </td>
                  <td>
                    {c.cars?.map((car) => (
                      <span key={car._id} className="plate-mini" title={`${car.brand} ${car.model || ''}`}>
                        {car.plate}
                      </span>
                    ))}
                  </td>
                  <td>
                    {c.spaces?.map((s) => (
                      <Link key={s._id} to={`/spaces/${s._id}`} className="tag">
                        №{s.number}
                      </Link>
                    ))}
                  </td>
                  <td>
                    <DateTimeCell value={c.createdAt} compact />
                  </td>
                  <td>
                    <DateTimeCell value={c.updatedAt} compact />
                  </td>
                  <td className="row-actions">
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setNotifying(c)}>
                      Уведомить
                    </button>
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setEditing(c)}>
                      Изменить
                    </button>
                    <button type="button" className="btn btn--xs btn--danger-ghost" onClick={() => remove(c)}>
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.loading && list.items.length === 0 && <EmptyState title="Клиенты не найдены" />}
        </div>
      )}

      {editing && (
        <Modal title={editing._id ? editing.fullName : 'Новый клиент'} onClose={() => setEditing(null)} wide>
          <ClientForm initial={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {notifying && (
        <Modal title="Уведомление клиенту" onClose={() => setNotifying(null)}>
          <NotifyForm client={notifying} onSubmit={onCustomerNotify} onCancel={() => setNotifying(null)} />
        </Modal>
      )}
    </div>
  );
}
