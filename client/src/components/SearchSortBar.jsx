// Панель поиска и сортировки (стрелочная функция, значения по умолчанию в параметрах).
const SearchSortBar = ({
  q = '',
  onSearch,
  sort = '',
  order = 'asc',
  sortOptions = [],
  onSortChange,
  placeholder = 'Поиск…',
  total = null,
  children = null,
}) => {
  // onKeyDown: Escape очищает строку поиска.
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onSearch('');
  };

  return (
    <div className="toolbar" role="search">
      <div className="toolbar__search">
        <input
          type="search"
          className="input"
          value={q}
          placeholder={placeholder}
          aria-label="Поиск"
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={100}
        />
      </div>
      {sortOptions.length > 0 && (
        <div className="toolbar__sort">
          <select className="input" value={sort} aria-label="Сортировка" onChange={(e) => onSortChange(e.target.value, order)}>
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            title={order === 'asc' ? 'По возрастанию' : 'По убыванию'}
            aria-label="Сменить направление сортировки"
            onClick={() => onSortChange(sort, order === 'asc' ? 'desc' : 'asc')}
          >
            {order === 'asc' ? '↑' : '↓'}
          </button>
        </div>
      )}
      {children}
      {total !== null && <span className="toolbar__total">Найдено: {total}</span>}
    </div>
  );
};

export default SearchSortBar;
