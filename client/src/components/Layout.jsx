import { useState } from 'react';
import { NavLink, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import TimeInfo from './TimeInfo.jsx';
import Toasts from './Toasts.jsx';
import { Loader } from './ui.jsx';

const LINKS = [
  { to: '/', label: 'Главная', end: true },
  { to: '/spaces', label: 'Каталог мест' },
  { to: '/monitor', label: 'Мониторинг' },
  { to: '/entry', label: 'КПП', auth: true },
  { to: '/billing', label: 'Оплаты', auth: true },
  { to: '/clients', label: 'Клиенты', auth: true },
  { to: '/cars', label: 'Автомобили', auth: true },
  { to: '/events', label: 'Журнал', auth: true },
];

// Панель навигации: переключение между страницами только средствами React Router.
export function NavBar() {
  const { user, isAuth, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="app-header">
      <div className="app-header__inner container">
        <NavLink to="/" className="brand" onClick={() => setOpen(false)}>
          <span className="brand__logo">P</span>
          <span className="brand__name">
            AutoCar<span className="brand__sub">автостоянка 24/7</span>
          </span>
        </NavLink>

        <button type="button" className="nav-toggle" aria-expanded={open} aria-label="Меню" onClick={() => setOpen((v) => !v)}>
          <span />
          <span />
          <span />
        </button>

        <nav className={`main-nav${open ? ' main-nav--open' : ''}`} aria-label="Основная навигация">
          {LINKS.filter((l) => !l.auth || isAuth).map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="main-nav__link" onClick={() => setOpen(false)}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="app-header__tools">
          <TimeInfo compact />
          <button type="button" className="icon-btn" onClick={toggleTheme} title="Сменить тему" aria-label="Сменить тему">
            {theme === 'light' ? '☾' : '☀'}
          </button>
          {isAuth ? (
            <div className="user-chip">
              {user.avatar ? <img className="user-chip__avatar" src={user.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="user-chip__avatar user-chip__avatar--letter">{user.displayName[0]}</span>}
              <span className="user-chip__name" title={`${user.username} (${user.role})`}>
                {user.displayName}
              </span>
              <button type="button" className="btn btn--sm btn--ghost" onClick={handleLogout}>
                Выйти
              </button>
            </div>
          ) : (
            <NavLink to="/login" className="btn btn--sm btn--primary">
              Войти
            </NavLink>
          )}
        </div>
      </div>
    </header>
  );
}

export function Layout() {
  return (
    <div className="app">
      <NavBar />
      <main className="app-main container">
        <Outlet />
      </main>
      <footer className="app-footer">
        <div className="container app-footer__inner">
          <span>© {new Date().getFullYear()} AutoCar · круглосуточная отапливаемая автостоянка</span>
          <TimeInfo />
        </div>
      </footer>
      <Toasts />
    </div>
  );
}

// Маршрут только для авторизованных пользователей.
export function ProtectedRoute({ children }) {
  const { isAuth, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader text="Проверка сессии…" />;
  if (!isAuth) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
