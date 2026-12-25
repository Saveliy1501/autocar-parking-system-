import { useMemo, useState } from 'react';
import { SPACE_STATUS, SPACE_TYPE } from '../utils/labels.js';
import { formatDate } from '../utils/time.js';

const TYPE_ICON = { electric: '⚡', disabled: '♿', large: 'L', standard: '' };


const ParkingScheme = ({ spaces = [], selectedId = null, onSelect = () => {}, onOpen = () => {}, showLegend = true }) => {
  const [hovered, setHovered] = useState(null);

  const zones = useMemo(() => {
    const map = new Map();
    [...spaces]
      .sort((a, b) => a.number - b.number)
      .forEach((s) => {
        if (!map.has(s.zone)) map.set(s.zone, []);
        map.get(s.zone).push(s);
      });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [spaces]);

  const handleKeyDown = (space) => (e) => {
    if (e.key === 'Enter') onOpen(space);
    if (e.key === ' ') {
      e.preventDefault();
      onSelect(space);
    }
  };

  return (
    <div className="parking-scheme">
      {showLegend && (
        <ul className="parking-scheme__legend">
          {Object.entries(SPACE_STATUS).map(([k, v]) => (
            <li key={k} className={`legend-item legend-item--${k}`}>
              <span className="legend-item__swatch" />
              {v}
            </li>
          ))}
          <li className="legend-item legend-item--debt">
            <span className="legend-item__swatch" />
            Долг по оплате
          </li>
        </ul>
      )}

      <div className="parking-scheme__zones">
        {zones.map(([zone, list]) => (
          <section key={zone} className="parking-zone" aria-label={`Зона ${zone}`}>
            <header className="parking-zone__header">
              <span className="parking-zone__name">ЗОНА {zone}</span>
              <span className="parking-zone__meta">
                ур. {list[0]?.level} · свободно {list.filter((s) => s.status === 'free').length}/{list.length}
              </span>
            </header>
            <div className="parking-zone__grid">
              {list.map((s) => {
                const debt = ['rented', 'occupied'].includes(s.status) && !s.isPaid;
                return (
                  <button
                    key={s._id}
                    type="button"
                    className={[
                      'parking-cell',
                      `parking-cell--${s.status}`,
                      selectedId === s._id && 'parking-cell--selected',
                      debt && 'parking-cell--debt',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => onSelect(s)}
                    onDoubleClick={() => onOpen(s)}
                    onMouseEnter={() => setHovered(s)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(s)}
                    onBlur={() => setHovered(null)}
                    onKeyDown={handleKeyDown(s)}
                    aria-pressed={selectedId === s._id}
                    aria-label={`Место ${s.number}: ${SPACE_STATUS[s.status]}`}
                  >
                    <span className="parking-cell__number">{s.number}</span>
                    {TYPE_ICON[s.type] && <span className="parking-cell__type">{TYPE_ICON[s.type]}</span>}
                    {s.status === 'occupied' && <span className="parking-cell__car" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <div className="parking-zone__lane">→ проезд →</div>
          </section>
        ))}
      </div>

      <div className={`parking-scheme__tooltip${hovered ? ' parking-scheme__tooltip--visible' : ''}`} aria-live="polite">
        {hovered ? (
          <>
            <strong>Место №{hovered.number}</strong> · {SPACE_STATUS[hovered.status]} · {SPACE_TYPE[hovered.type]} · {hovered.price} BYN/мес
            {hovered.paidUntil && <> · оплачено до {formatDate(hovered.paidUntil)}</>}
            {hovered.currentCar?.plate && <> · {hovered.currentCar.plate}</>}
          </>
        ) : (
          'Наведите на место для подробностей · двойной клик — карточка места'
        )}
      </div>
    </div>
  );
};

export default ParkingScheme;
