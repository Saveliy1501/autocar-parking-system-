import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotificationContext.jsx';
import ParkingMonitor from '../components/ParkingMonitor.jsx';
import { Modal } from '../components/ui.jsx';
import { ReserveForm, ViolationForm } from '../components/forms.jsx';

// Обёртка-функция передаёт классовому ParkingMonitor данные из контекстов и обработчики.
export default function MonitorPage() {
  const { isAuth, config } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [interval, setIntervalMs] = useState(5000);
  const [reserving, setReserving] = useState(null);
  const [violation, setViolation] = useState(null);
  const [monitorKey, setMonitorKey] = useState(0); // для принудительного обновления после действий

  // onMaintenance — обслуживание места (enable = true/false).
  const onMaintenance = async (space, enable) => {
    try {
      await api.post(`/spaces/${space._id}/maintenance`, { enable });
      notify.success(enable ? `Место №${space.number} на обслуживании` : `Обслуживание места №${space.number} завершено`);
      setMonitorKey((k) => k + 1);
    } catch (err) {
      notify.error(err.message);
    }
  };

  // onMaintenance для камеры — перезапуск.
  const onCameraRestart = async (camera) => {
    try {
      await api.post(`/cameras/${camera._id}/restart`);
      notify.notify(`Камера ${camera.code} перезапускается (~5 с)`, 'info');
    } catch (err) {
      notify.error(err.message);
    }
  };

  const onSpaceReserve = async (clientId) => {
    await api.post(`/spaces/${reserving._id}/reserve`, { clientId });
    notify.success(`Место №${reserving.number} забронировано на ${config.reservationTtlMinutes} мин`);
    setReserving(null);
    setMonitorKey((k) => k + 1);
  };

  const onViolation = async (values) => {
    await api.post('/access/violation', values);
    notify.warning('Нарушение зафиксировано');
    setViolation(null);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Мониторинг стоянки</h1>
        <label className="toolbar__label">
          Период опроса:
          <select className="input" value={interval} onChange={(e) => setIntervalMs(Number(e.target.value))}>
            <option value={3000}>3 с</option>
            <option value={5000}>5 с</option>
            <option value={10000}>10 с</option>
            <option value={30000}>30 с</option>
          </select>
        </label>
      </div>

      <ParkingMonitor
        refreshToken={monitorKey}
        isAuth={isAuth}
        pollInterval={isAuth ? interval : Math.max(interval, 20000)}
        onOpenSpace={(s) => navigate(`/spaces/${s._id}`)}
        onSpaceReserve={setReserving}
        onMaintenance={onMaintenance}
        onViolation={setViolation}
        onCameraRestart={onCameraRestart}
      />
      {!isAuth && <p className="muted">Для гостей опрос выполняется не чаще одного раза в 20 секунд (ограничение API для неавторизованных запросов).</p>}

      {reserving && (
        <Modal title="Бронирование места" onClose={() => setReserving(null)}>
          <ReserveForm space={reserving} ttlMinutes={config.reservationTtlMinutes} onSubmit={onSpaceReserve} onCancel={() => setReserving(null)} />
        </Modal>
      )}
      {violation && (
        <Modal title="Фиксация нарушения" onClose={() => setViolation(null)}>
          <ViolationForm space={violation} plate={violation.currentCar?.plate || ''} onSubmit={onViolation} onCancel={() => setViolation(null)} />
        </Modal>
      )}
    </div>
  );
}
