import { Component } from 'react';
import { xhrRequest } from '../api/xhr.js';
import ParkingScheme from './ParkingScheme.jsx';
import { StatusBadge, StatCard, ErrorMessage, Loader } from './ui.jsx';
import { SPACE_STATUS, SPACE_TYPE, fullName } from '../utils/labels.js';
import { formatLocal, formatUtc, formatDate } from '../utils/time.js';


export default class ParkingMonitor extends Component {
  static defaultProps = {
    pollInterval: 5000, // мс между опросами
    refreshToken: 0, // изменение значения — внеочередное обновление
    isAuth: false,
    onSpaceReserve: () => {},
    onMaintenance: () => {},
    onViolation: () => {},
    onOpenSpace: () => {},
    onCameraRestart: () => {},
  };

  constructor(props) {
    super(props);
    this.state = {
      spaces: [],
      cameras: [],
      cameraSummary: null,
      zone: 'all',
      selectedId: null,
      paused: false,
      loading: true,
      error: null,
      lastUpdate: null,
      polls: 0,
      bytes: 0,
    };
    this.timer = null;
    this.requests = [];
    this.generation = 0; // защищает от «двойных» циклов опроса после перезапуска/размонтирования
    this.handleZoneChange = this.handleZoneChange.bind(this);
    this.handleTogglePause = this.handleTogglePause.bind(this);
    this.handleSelect = this.handleSelect.bind(this);
    this.handleRefresh = this.handleRefresh.bind(this);
  }

  componentDidMount() {
    this.poll();
  }

  componentDidUpdate(prevProps) {
    if (
      prevProps.isAuth !== this.props.isAuth ||
      prevProps.pollInterval !== this.props.pollInterval ||
      prevProps.refreshToken !== this.props.refreshToken
    ) {
      this.restart();
    }
  }

  componentWillUnmount() {
    this.stop();
  }

  stop() {
    this.generation += 1;
    clearTimeout(this.timer);
    this.timer = null;
    this.requests.forEach((r) => r.abort());
    this.requests = [];
  }

  restart() {
    this.stop();
    this.poll();
  }

  // Один цикл опроса: параллельные XHR-запросы (места + камеры), затем планирование следующего.
  poll = () => {
    const generation = this.generation;
    const spacesReq = xhrRequest({ url: '/api/spaces?limit=500&sort=number', timeout: 10000, onDownloadProgress: this.trackBytes() });
    const camerasReq = this.props.isAuth
      ? xhrRequest({ url: '/api/cameras/status', timeout: 10000, onDownloadProgress: this.trackBytes() })
      : null;
    this.requests = [spacesReq, camerasReq].filter(Boolean);

    Promise.all([spacesReq.promise, camerasReq ? camerasReq.promise : Promise.resolve(null)])
      .then(([spaces, cameras]) => {
        if (generation !== this.generation) return;
        this.setState((prev) => ({
          spaces: spaces.items,
          cameras: cameras?.items ?? [],
          cameraSummary: cameras?.summary ?? null,
          loading: false,
          error: null,
          lastUpdate: new Date(),
          polls: prev.polls + 1,
        }));
      })
      .catch((err) => {
        if (err.name === 'AbortError' || generation !== this.generation) return;
        this.setState({ error: err, loading: false });
      })
      .finally(() => {
        if (generation !== this.generation) return; // опрос был остановлен
        this.requests = [];
        if (!this.state.paused) this.timer = setTimeout(this.poll, this.props.pollInterval);
      });
  };

  // Обработчик прогресса скачивания для одного запроса: учитываем только прирост байт.
  trackBytes() {
    let last = 0;
    return ({ loaded }) => {
      const delta = loaded - last;
      last = loaded;
      if (delta > 0) this.setState((prev) => ({ bytes: prev.bytes + delta }));
    };
  }

  handleZoneChange(e) {
    this.setState({ zone: e.target.value });
  }

  handleTogglePause() {
    this.setState(
      (prev) => ({ paused: !prev.paused }),
      () => (this.state.paused ? this.stop() : this.poll()),
    );
  }

  handleRefresh() {
    this.restart();
  }

  handleSelect(space) {
    this.setState((prev) => ({ selectedId: prev.selectedId === space._id ? null : space._id }));
  }

  renderCameras() {
    const { cameras, cameraSummary } = this.state;
    if (!this.props.isAuth) {
      return <p className="muted">Статус камер видеонаблюдения доступен после входа в систему.</p>;
    }
    return (
      <>
        {cameraSummary && (
          <div className="camera-summary">
            {Object.entries(cameraSummary).map(([status, count]) => (
              <span key={status} className={`camera-summary__item camera-summary__item--${status}`}>
                <StatusBadge status={status} kind="camera" size="sm" /> {count}
              </span>
            ))}
          </div>
        )}
        <ul className="camera-list">
          {cameras.map((cam) => (
            <li key={cam._id} className={`camera camera--${cam.status}`}>
              <div className="camera__head">
                <span className="camera__code mono">{cam.code}</span>
                <StatusBadge status={cam.status} kind="camera" size="sm" />
              </div>
              <div className="camera__name">{cam.name}</div>
              <div className="camera__meta mono">
                {cam.fps} fps · пинг {cam.secondsSincePing}с назад
              </div>
              <button
                type="button"
                className="btn btn--xs btn--ghost"
                disabled={cam.status === 'maintenance'}
                onClick={() => this.props.onCameraRestart(cam)}
              >
                Перезапуск
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  renderSelected(space) {
    const { isAuth, onSpaceReserve, onMaintenance, onViolation, onOpenSpace } = this.props;
    return (
      <aside className="monitor-details panel">
        <header className="monitor-details__header">
          <h3>Место №{space.number}</h3>
          <StatusBadge status={space.status} />
        </header>
        <dl className="kv">
          <dt>Зона / уровень</dt>
          <dd>
            {space.zone} / {space.level}
          </dd>
          <dt>Тип</dt>
          <dd>{SPACE_TYPE[space.type]}</dd>
          <dt>Цена</dt>
          <dd>{space.price} BYN/мес</dd>
          <dt>Оплачено до</dt>
          <dd className={!space.isPaid && space.paidUntil ? 'text-danger' : ''}>{formatDate(space.paidUntil)}</dd>
          {isAuth && space.client && !space.client.hidden && (
            <>
              <dt>Клиент</dt>
              <dd>{fullName(space.client)}</dd>
            </>
          )}
          {isAuth && space.currentCar?.plate && (
            <>
              <dt>Автомобиль</dt>
              <dd className="plate-mini">{space.currentCar.plate}</dd>
            </>
          )}
        </dl>
        <div className="monitor-details__actions">
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => onOpenSpace(space)}>
            Открыть карточку
          </button>
          {isAuth && space.status === 'free' && (
            <button type="button" className="btn btn--sm btn--primary" onClick={() => onSpaceReserve(space)}>
              Забронировать
            </button>
          )}
          {isAuth && ['free', 'rented'].includes(space.status) && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => onMaintenance(space, true)}>
              На обслуживание
            </button>
          )}
          {isAuth && space.status === 'maintenance' && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => onMaintenance(space, false)}>
              Завершить обслуживание
            </button>
          )}
          {isAuth && (
            <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => onViolation(space)}>
              Нарушение
            </button>
          )}
        </div>
      </aside>
    );
  }

  render() {
    const { spaces, zone, selectedId, paused, loading, error, lastUpdate, polls, bytes } = this.state;
    const visible = zone === 'all' ? spaces : spaces.filter((s) => s.zone === zone);
    const counts = Object.fromEntries(Object.keys(SPACE_STATUS).map((k) => [k, visible.filter((s) => s.status === k).length]));
    const occupancy = visible.length ? Math.round(((counts.occupied || 0) / visible.length) * 100) : 0;
    const selected = spaces.find((s) => s._id === selectedId);

    return (
      <div className="parking-monitor">
        <div className="toolbar">
          <label className="toolbar__label">
            Зона:
            <select className="input" value={zone} onChange={this.handleZoneChange}>
              <option value="all">Все</option>
              {[...new Set(spaces.map((s) => s.zone))].sort().map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={`btn btn--sm ${paused ? 'btn--primary' : 'btn--ghost'}`} onClick={this.handleTogglePause}>
            {paused ? '▶ Возобновить опрос' : '⏸ Пауза'}
          </button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={this.handleRefresh}>
            ⟳ Обновить
          </button>
          <span className={`live-indicator${paused ? ' live-indicator--paused' : ''}`}>{paused ? 'ПАУЗА' : 'LIVE'}</span>
          <span className="toolbar__total mono">
            опросов: {polls} · каждые {this.props.pollInterval / 1000} с · {(bytes / 1024).toFixed(1)} КБ
            {lastUpdate && (
              <>
                {' '}
                · обновлено {formatLocal(lastUpdate, true)} (UTC {formatUtc(lastUpdate, true).slice(-8)})
              </>
            )}
          </span>
        </div>

        <ErrorMessage error={error} onRetry={this.handleRefresh} />
        {loading ? (
          <Loader text="Подключение к системе наблюдения…" />
        ) : (
          <>
            <div className="stats-row">
              <StatCard label="Всего мест" value={visible.length} />
              <StatCard label="Свободно" value={counts.free} tone="success" />
              <StatCard label="Занято авто" value={counts.occupied} tone="danger" hint={`загрузка ${occupancy}%`} />
              <StatCard label="Аренда без авто" value={counts.rented} tone="info" />
              <StatCard label="Бронь" value={counts.reserved} tone="warning" />
              <StatCard label="Обслуживание" value={counts.maintenance} />
            </div>
            <div className={`monitor-layout${selected ? ' monitor-layout--with-details' : ''}`}>
              <ParkingScheme spaces={visible} selectedId={selectedId} onSelect={this.handleSelect} onOpen={this.props.onOpenSpace} />
              {selected && this.renderSelected(selected)}
            </div>
          </>
        )}

        <section className="panel">
          <h2 className="panel__title">Камеры видеонаблюдения</h2>
          {this.renderCameras()}
        </section>
      </div>
    );
  }
}
