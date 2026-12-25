import { useEffect, useReducer, useRef, useState } from 'react';
import { api } from '../api/http.js';
import { wait, formatLocal, formatUtc } from '../utils/time.js';
import { formatPlate, isValidPlate } from '../utils/validation.js';
import { recognizePlateImage, loadSampleFile, SAMPLE_PLATES } from './LicensePlateReader.jsx';
import { toJpeg } from '../utils/image.js';

const STEPS = [
  { key: 'recognize', title: 'Распознавание номера' },
  { key: 'check', title: 'Проверка прав доступа' },
  { key: 'barrier', title: 'Открытие шлагбаума' },
];

const initialState = {
  running: false,
  steps: Object.fromEntries(STEPS.map((s) => [s.key, { status: 'pending', text: '' }])),
  barrier: 'closed', // closed | opening | open
  outcome: null, // { ok, message }
};

// Состояние процесса въезда управляется через useReducer.
function reducer(state, action) {
  switch (action.type) {
    case 'start':
      return { ...initialState, running: true };
    case 'step':
      return { ...state, steps: { ...state.steps, [action.key]: { status: action.status, text: action.text ?? '' } } };
    case 'barrier':
      return { ...state, barrier: action.value };
    case 'finish':
      return { ...state, running: false, outcome: action.outcome };
    case 'reset':
      return initialState;
    default:
      return state;
  }
}

class AccessDeniedError extends Error {
  constructor(check) {
    super(check.reason);
    this.check = check;
  }
}

/**
 * AccessControl — процесс въезда/выезда на основе цепочки Promise:
 * распознавание номера → проверка прав → открытие шлагбаума.
 * Через 5 секунд шлагбаум автоматически закрывается (setTimeout).
 */
export default function AccessControl({ detected = null, onAccessControl = () => {}, onViolation = () => {} }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [plate, setPlate] = useState('');
  const [direction, setDirection] = useState('in');
  const [plateError, setPlateError] = useState('');
  const closeTimer = useRef(null);

  // Новый номер от LicensePlateReader подставляется в поле.
  useEffect(() => {
    if (detected?.plate) {
      setPlate(detected.plate);
      setPlateError('');
    }
  }, [detected]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  /**
   * Запуск цепочки. recognizeStep — функция, возвращающая Promise с номером
   * (реальное распознавание фото через API либо уже известный номер).
   */
  const runChain = (recognizeStep, dir = direction) => {
    clearTimeout(closeTimer.current);
    dispatch({ type: 'start' });
    dispatch({ type: 'step', key: 'recognize', status: 'active', text: 'Получение номера с камеры КПП…' });

    let current = null;
    let stage = 'recognize'; // на каком шаге цепочки находимся (для отображения ошибки)
    return recognizeStep()
      .then((recognized) => {
        current = formatPlate(recognized);
        if (!isValidPlate(current)) throw new Error(`Номер «${recognized}» не распознан`);
        dispatch({ type: 'step', key: 'recognize', status: 'done', text: current });
        dispatch({ type: 'step', key: 'check', status: 'active', text: 'Запрос к базе клиентов…' });
        stage = 'check';
        return Promise.all([api.post('/access/check', { plate: current, direction: dir }), wait(600)]);
      })
      .then(([check]) => {
        if (!check.allowed) throw new AccessDeniedError(check);
        dispatch({ type: 'step', key: 'check', status: 'done', text: check.reason });
        dispatch({ type: 'step', key: 'barrier', status: 'active', text: 'Команда контроллеру шлагбаума…' });
        dispatch({ type: 'barrier', value: 'opening' });
        stage = 'barrier';
        return Promise.all([api.post('/access/barrier', { plate: current, direction: dir }), wait(800)]);
      })
      .then(([opened]) => {
        dispatch({ type: 'barrier', value: 'open' });
        dispatch({
          type: 'step',
          key: 'barrier',
          status: 'done',
          text: `Открыт в ${formatLocal(opened.openedAt, true)} (UTC ${formatUtc(opened.openedAt, true).slice(-8)})`,
        });
        const message = `${dir === 'in' ? 'Въезд' : 'Выезд'} ${opened.plate}: место №${opened.space.number}`;
        dispatch({ type: 'finish', outcome: { ok: true, message } });
        onAccessControl({ ok: true, plate: opened.plate, direction: dir, space: opened.space, message });
        // setTimeout: автоматическое закрытие шлагбаума.
        closeTimer.current = setTimeout(() => dispatch({ type: 'barrier', value: 'closed' }), 5000);
      })
      .catch((err) => {
        dispatch({ type: 'barrier', value: 'closed' });
        dispatch({ type: 'step', key: stage, status: 'error', text: err.message });
        dispatch({ type: 'finish', outcome: { ok: false, message: err.message, code: err.check?.code, plate: current } });
        onAccessControl({ ok: false, plate: current, direction: dir, message: err.message, code: err.check?.code });
      });
  };

  // onSubmit: пропуск по введённому/распознанному номеру.
  const handleSubmit = (e) => {
    e.preventDefault();
    const p = formatPlate(plate);
    if (!isValidPlate(p)) {
      setPlateError('Введите корректный номер, например 1234 AB-7');
      return;
    }
    setPlateError('');
    runChain(() => wait(400).then(() => p));
  };

  // Полная эмуляция подъезда: случайный демо-снимок → реальное распознавание через API → проверка → шлагбаум.
  const handleSimulate = () => {
    const name = SAMPLE_PLATES[Math.floor(Math.random() * SAMPLE_PLATES.length)];
    runChain(() =>
      loadSampleFile(name)
        .then((file) => toJpeg(file))
        .then((file) => recognizePlateImage(file).promise)
        .then((res) => {
          if (!res.plate) throw new Error('Камера не смогла распознать номер');
          setPlate(res.plate);
          return res.plate;
        }),
    );
  };

  const { steps, barrier, outcome, running } = state;

  return (
    <section className="access-control panel">
      <h2 className="panel__title">Контроль въезда / выезда</h2>

      <form className="access-control__form" onSubmit={handleSubmit} noValidate>
        <div className="segmented" role="radiogroup" aria-label="Направление">
          {[
            ['in', '⬇ Въезд'],
            ['out', '⬆ Выезд'],
          ].map(([value, label]) => (
            <label key={value} className={`segmented__item${direction === value ? ' segmented__item--active' : ''}`}>
              <input type="radio" name="direction" value={value} checked={direction === value} onChange={(e) => setDirection(e.target.value)} />
              {label}
            </label>
          ))}
        </div>
        <input
          className={`input input--plate input--lg${plateError ? ' input--invalid' : ''}`}
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          onBlur={() => setPlateError(plate && !isValidPlate(plate) ? 'Например: 1234 AB-7' : '')}
          placeholder="1234 AB-7"
          aria-label="Госномер"
          maxLength={14}
        />
        <button type="submit" className="btn btn--primary" disabled={running}>
          Пропустить
        </button>
        <button type="button" className="btn btn--ghost" onClick={handleSimulate} disabled={running}>
          Эмуляция подъезда авто
        </button>
      </form>
      {plateError && <div className="form-field__error">{plateError}</div>}

      <div className="access-control__body">
        <ol className="chain">
          {STEPS.map((s, i) => (
            <li key={s.key} className={`chain__step chain__step--${steps[s.key].status}`}>
              <span className="chain__index">{i + 1}</span>
              <div>
                <div className="chain__title">{s.title}</div>
                <div className="chain__text mono">{steps[s.key].text || '—'}</div>
              </div>
            </li>
          ))}
        </ol>

        <div className={`barrier barrier--${barrier}`} aria-label={`Шлагбаум: ${barrier}`}>
          <div className="barrier__post" />
          <div className="barrier__arm" />
          <div className={`barrier__light barrier__light--${barrier === 'open' ? 'green' : 'red'}`} />
          <div className="barrier__label">{barrier === 'open' ? 'ОТКРЫТ' : barrier === 'opening' ? 'ОТКРЫВАЕТСЯ' : 'ЗАКРЫТ'}</div>
        </div>
      </div>

      {outcome && (
        <div className={`alert ${outcome.ok ? 'alert--success' : 'alert--error'}`}>
          <span>{outcome.message}</span>
          {!outcome.ok && outcome.plate && (
            <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => onViolation({ plate: outcome.plate, message: outcome.message })}>
              Зафиксировать нарушение
            </button>
          )}
        </div>
      )}
    </section>
  );
}
