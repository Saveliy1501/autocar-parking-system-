import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotificationContext.jsx';
import { useForm } from '../hooks/useForm.js';
import { FormField } from '../components/ui.jsx';
import { validateLogin, validateRegister } from '../utils/validation.js';

const GSI_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${GSI_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('Не удалось загрузить Google Identity Services')));
  });
}

function GoogleButton({ clientId, onCredential }) {
  const ref = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !ref.current) return;
        window.google.accounts.id.initialize({ client_id: clientId, callback: (resp) => onCredential(resp.credential) });
        window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ru', width: 300 });
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [clientId, onCredential]);

  return (
    <div className="google-btn">
      <div ref={ref} />
      {error && <div className="form-field__error">{error}</div>}
    </div>
  );
}

export default function LoginPage() {
  const { isAuth, login, register, loginWithGoogle, config } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const from = location.state?.from || '/';

  const loginForm = useForm({ username: '', password: '' }, validateLogin);
  const registerForm = useForm({ username: '', email: '', displayName: '', password: '', password2: '' }, validateRegister);
  const [showPassword, setShowPassword] = useState(false);

  const googleCallbackRef = useRef(null);
  googleCallbackRef.current = async (credential) => {
    try {
      const u = await loginWithGoogle(credential);
      notify.success(`Добро пожаловать, ${u.displayName}!`);
      navigate(from, { replace: true });
    } catch (err) {
      notify.error(err.message);
    }
  };
  const [onGoogle] = useState(() => (c) => googleCallbackRef.current(c));

  if (isAuth) return <Navigate to={from} replace />;

  const submitLogin = loginForm.handleSubmit(
    async (v) => {
      const u = await login(v.username.trim(), v.password);
      notify.success(`Добро пожаловать, ${u.displayName}!`);
      navigate(from, { replace: true });
    },
    (err) => notify.error(err.message),
  );

  const submitRegister = registerForm.handleSubmit(
    async (v) => {
      const u = await register({ username: v.username.trim().toLowerCase(), email: v.email.trim() || undefined, displayName: v.displayName.trim() || undefined, password: v.password });
      notify.success(`Аккаунт ${u.username} создан`);
      navigate(from, { replace: true });
    },
    (err) => notify.error(err.message),
  );

  return (
    <div className="page auth-page">
      <section className="panel auth-card">
        <div className="segmented segmented--block">
          <button type="button" className={`segmented__item${mode === 'login' ? ' segmented__item--active' : ''}`} onClick={() => setMode('login')}>
            Вход
          </button>
          <button type="button" className={`segmented__item${mode === 'register' ? ' segmented__item--active' : ''}`} onClick={() => setMode('register')}>
            Регистрация
          </button>
        </div>

        {mode === 'login' ? (
          <form className="form" onSubmit={submitLogin} noValidate>
            <FormField label="Логин" htmlFor="f-username" error={loginForm.errors.username} required>
              <input className="input" autoComplete="username" autoFocus {...loginForm.fieldProps('username')} />
            </FormField>
            <FormField label="Пароль" htmlFor="f-password" error={loginForm.errors.password} required>
              <div className="input-group">
                <input className="input" type={showPassword ? 'text' : 'password'} autoComplete="current-password" {...loginForm.fieldProps('password')} />
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowPassword((v) => !v)} aria-label="Показать пароль">
                  {showPassword ? 'Скрыть' : 'Показать'}
                </button>
              </div>
            </FormField>
            <button type="submit" className="btn btn--primary btn--block" disabled={loginForm.submitting}>
              {loginForm.submitting ? 'Вход…' : 'Войти'}
            </button>
            <p className="form-field__hint">Демо-аккаунты: admin / admin123, operator / operator123</p>
          </form>
        ) : (
          <form className="form" onSubmit={submitRegister} noValidate>
            <FormField label="Логин" htmlFor="f-username" error={registerForm.errors.username} required hint="латиница, цифры, _ . -">
              <input className="input" autoComplete="username" {...registerForm.fieldProps('username')} />
            </FormField>
            <FormField label="Отображаемое имя" htmlFor="f-displayName">
              <input className="input" maxLength={80} {...registerForm.fieldProps('displayName')} />
            </FormField>
            <FormField label="E-mail" htmlFor="f-email" error={registerForm.errors.email}>
              <input className="input" type="email" autoComplete="email" {...registerForm.fieldProps('email')} />
            </FormField>
            <FormField label="Пароль" htmlFor="f-password" error={registerForm.errors.password} required hint="не менее 6 символов, буквы и цифры">
              <input className="input" type="password" autoComplete="new-password" {...registerForm.fieldProps('password')} />
            </FormField>
            <FormField label="Повтор пароля" htmlFor="f-password2" error={registerForm.errors.password2} required>
              <input className="input" type="password" autoComplete="new-password" {...registerForm.fieldProps('password2')} />
            </FormField>
            <button type="submit" className="btn btn--primary btn--block" disabled={registerForm.submitting}>
              {registerForm.submitting ? 'Создание…' : 'Зарегистрироваться'}
            </button>
          </form>
        )}

        <div className="divider">
          <span>или</span>
        </div>
        {config.googleClientId ? (
          <GoogleButton clientId={config.googleClientId} onCredential={onGoogle} />
        ) : (
          <p className="form-field__hint">
            Вход через Google станет доступен после указания <code>GOOGLE_CLIENT_ID</code> в <code>server/.env</code>.
          </p>
        )}
      </section>
    </div>
  );
}
