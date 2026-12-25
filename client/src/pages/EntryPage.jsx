import { useCallback, useState } from 'react';
import { api } from '../api/http.js';
import { useNotify } from '../context/NotificationContext.jsx';
import LicensePlateReader from '../components/LicensePlateReader.jsx';
import AccessControl from '../components/AccessControl.jsx';
import { Modal, DateTimeCell } from '../components/ui.jsx';
import { ViolationForm } from '../components/forms.jsx';

// КПП: распознавание номера (Intertraff VMM) + процесс въезда/выезда.
export default function EntryPage() {
  const notify = useNotify();
  const [detected, setDetected] = useState(null);
  const [log, setLog] = useState([]);
  const [violation, setViolation] = useState(null);

  // onPlateDetect — номер распознан LicensePlateReader.
  const onPlateDetect = useCallback(
    (result) => {
      setDetected({ ...result, at: Date.now() });
      notify.notify(`Распознан номер ${result.plate}${result.registered ? '' : ' (не зарегистрирован)'}`, result.registered ? 'success' : 'warning');
    },
    [notify],
  );

  // onAccessControl — результат цепочки «распознавание → проверка → шлагбаум».
  const onAccessControl = useCallback(
    (result) => {
      setLog((prev) => [{ ...result, at: new Date().toISOString() }, ...prev].slice(0, 10));
      if (result.ok) notify.success(result.message);
      else notify.error(`Доступ запрещён: ${result.message}`);
    },
    [notify],
  );

  const onViolation = async (values) => {
    await api.post('/access/violation', values);
    notify.warning('Нарушение зафиксировано в журнале');
    setViolation(null);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>КПП — въезд и выезд</h1>
      </div>
      <div className="entry-grid">
        <LicensePlateReader onPlateDetect={onPlateDetect} />
        <div className="entry-grid__right">
          <AccessControl detected={detected} onAccessControl={onAccessControl} onViolation={setViolation} />
          <section className="panel">
            <h2 className="panel__title">Последние проезды (сессия)</h2>
            {log.length === 0 ? (
              <p className="muted">Пока нет событий</p>
            ) : (
              <ul className="timeline">
                {log.map((l, i) => (
                  <li key={i} className={`timeline__item timeline__item--${l.ok ? 'info' : 'critical'}`}>
                    <span className={`tag ${l.ok ? 'tag--success' : 'tag--danger'}`}>{l.direction === 'in' ? 'Въезд' : 'Выезд'}</span>
                    <span className="plate-mini">{l.plate || '???'}</span> {l.message}
                    <DateTimeCell value={l.at} compact />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {violation && (
        <Modal title="Фиксация нарушения" onClose={() => setViolation(null)}>
          <ViolationForm plate={violation.plate} message={`Попытка проезда: ${violation.message}`} onSubmit={onViolation} onCancel={() => setViolation(null)} />
        </Modal>
      )}
    </div>
  );
}
