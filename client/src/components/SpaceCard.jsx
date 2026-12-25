import { Link } from 'react-router-dom';
import { StatusBadge } from './ui.jsx';
import { SPACE_TYPE } from '../utils/labels.js';
import { formatMoney, formatDate } from '../utils/time.js';

const SpaceCard = ({ space, canEdit = false, onEdit, onDelete, onReserve }) => {
  const debt = ['rented', 'occupied'].includes(space.status) && !space.isPaid;
  return (
    <article className={`space-card space-card--${space.status}${debt ? ' space-card--debt' : ''}`}>
      <header className="space-card__header">
        <Link to={`/spaces/${space._id}`} className="space-card__number">
          №{String(space.number).padStart(3, '0')}
        </Link>
        <StatusBadge status={space.status} size="sm" />
      </header>
      <dl className="space-card__props">
        <div>
          <dt>Зона / уровень</dt>
          <dd>
            {space.zone} / {space.level}
          </dd>
        </div>
        <div>
          <dt>Тип</dt>
          <dd>{SPACE_TYPE[space.type]}</dd>
        </div>
        <div>
          <dt>Цена</dt>
          <dd className="mono">{formatMoney(space.price)}/мес</dd>
        </div>
        {space.paidUntil && (
          <div>
            <dt>Оплачено до</dt>
            <dd className={debt ? 'text-danger' : ''}>{formatDate(space.paidUntil)}</dd>
          </div>
        )}
      </dl>
      {space.description && <p className="space-card__desc">{space.description}</p>}
      <footer className="space-card__actions">
        <Link to={`/spaces/${space._id}`} className="btn btn--sm btn--ghost">
          Подробнее
        </Link>
        {canEdit && space.status === 'free' && (
          <button type="button" className="btn btn--sm btn--primary" onClick={() => onReserve(space)}>
            Забронировать
          </button>
        )}
        {canEdit && (
          <>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => onEdit(space)}>
              Изменить
            </button>
            <button
              type="button"
              className="btn btn--sm btn--danger-ghost"
              onClick={() => onDelete(space)}
              disabled={['reserved', 'rented', 'occupied'].includes(space.status)}
              title={['reserved', 'rented', 'occupied'].includes(space.status) ? 'Нельзя удалить арендованное/занятое место' : 'Удалить место'}
            >
              Удалить
            </button>
          </>
        )}
      </footer>
    </article>
  );
};

export default SpaceCard;
