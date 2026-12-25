import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/http.js';
import { useNotify } from '../context/NotificationContext.jsx';
import { useResourceList } from '../hooks/useResourceList.js';
import SearchSortBar from '../components/SearchSortBar.jsx';
import { Loader, EmptyState, ErrorMessage, DateTimeCell, Modal } from '../components/ui.jsx';
import { ViolationForm } from '../components/forms.jsx';
import { EVENT_TYPE, SEVERITY, shortName } from '../utils/labels.js';

const SORT_OPTIONS = [
  { value: 'createdAt', label: 'Время' },
  { value: 'type', label: 'Тип' },
  { value: 'severity', label: 'Важность' },
  { value: 'plate', label: 'Госномер' },
];

export default function EventsPage() {
  const notify = useNotify();
  const [type, setType] = useState('');
  const filters = useMemo(() => ({ type }), [type]);
  const list = useResourceList('/access/events', { initialSort: 'createdAt', initialOrder: 'desc', filters });
  const [creating, setCreating] = useState(false);

  const remove = async (e) => {
    if (!window.confirm('Удалить запись журнала?')) return;
    try {
      await api.del(`/access/events/${e._id}`);
      list.reload();
    } catch (err) {
      notify.error(err.message);
    }
  };

  const createViolation = async (values) => {
    await api.post('/access/violation', values);
    notify.warning('Нарушение зафиксировано');
    setCreating(false);
    list.reload();
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Журнал событий</h1>
        <button type="button" className="btn btn--danger-ghost" onClick={() => setCreating(true)}>
          + Нарушение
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
        placeholder="Госномер, текст события…"
        total={list.total}
      >
        <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Тип события">
          <option value="">Все типы</option>
          {Object.entries(EVENT_TYPE).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </SearchSortBar>
      <ErrorMessage error={list.error} onRetry={list.reload} />
      {list.loading && list.items.length === 0 ? (
        <Loader />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Время (местное / UTC)</th>
                <th>Тип</th>
                <th>Событие</th>
                <th>Номер</th>
                <th>Место</th>
                <th>Клиент</th>
                <th>Оператор</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.items.map((e) => (
                <tr key={e._id} className={`row--${e.severity}`}>
                  <td>
                    <DateTimeCell value={e.createdAt} />
                  </td>
                  <td>
                    <span className={`tag tag--${e.type}`}>{EVENT_TYPE[e.type]}</span>
                    {e.severity !== 'info' && <div className={`severity severity--${e.severity}`}>{SEVERITY[e.severity]}</div>}
                  </td>
                  <td>{e.message}</td>
                  <td>{e.plate ? <span className="plate-mini">{e.plate}</span> : '—'}</td>
                  <td>{e.space ? <Link to={`/spaces/${e.space._id}`}>№{e.space.number}</Link> : '—'}</td>
                  <td>{e.client ? <Link to={`/clients/${e.client._id}`}>{shortName(e.client)}</Link> : '—'}</td>
                  <td className="muted">{e.createdBy?.username || 'система'}</td>
                  <td>
                    <button type="button" className="btn btn--xs btn--danger-ghost" onClick={() => remove(e)} aria-label="Удалить">
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.loading && list.items.length === 0 && <EmptyState title="Событий нет" />}
        </div>
      )}
      {creating && (
        <Modal title="Фиксация нарушения" onClose={() => setCreating(false)}>
          <ViolationForm onSubmit={createViolation} onCancel={() => setCreating(false)} />
        </Modal>
      )}
    </div>
  );
}
