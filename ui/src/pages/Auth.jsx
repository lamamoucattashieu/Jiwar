// Sign in, sign up, accept an invitation and reset a password.
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';

function AuthCard({ title, intro, children }) {
  return (
    <section className="auth">
      <div className="auth-card card">
        <img src="/brand/jiwar-key.svg" alt="" className="auth-mark" />
        <h1>{title}</h1>
        {intro && <p className="muted">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function Login() {
  const { t } = useLanguage();
  const { login } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title={t('signInTitle')} intro={t('signInIntro')}>
      <form onSubmit={submit} className="form">
        <ErrorNote error={error} />
        <label>
          {t('email')}
          <input
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </label>
        <label>
          {t('password')}
          <input
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </label>
        <button type="submit" className="button" disabled={busy}>
          {busy ? t('signingIn') : t('signIn')}
        </button>
      </form>
      <p className="muted small">{t('forgotPassword')}</p>
      <p>
        {t('noAccount')} <Link to="/signup">{t('signUp')}</Link>
      </p>
      <p>
        <Link to="/#demo">{t('orTryDemo')}</Link>
      </p>
    </AuthCard>
  );
}

export function Signup() {
  const { t } = useLanguage();
  const { signup } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState({ role: 'trainee', name: '', email: '', password: '', company: '' });
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body = { ...form, acceptTerms: accept };
      if (form.role !== 'company') delete body.company;
      const result = await signup(body);
      if (result.pending) setPending(true);
      else navigate('/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <AuthCard title={t('signupPendingTitle')} intro={t('signupPendingText')}>
        <Link className="button" to="/">
          {t('backHome')}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t('signUpTitle')} intro={t('signUpIntro')}>
      <form onSubmit={submit} className="form">
        <ErrorNote error={error} />
        <fieldset className="role-choice">
          <legend>{t('iAm')}</legend>
          {['trainee', 'company'].map((role) => (
            <label key={role} className={`role-option ${form.role === role ? 'selected' : ''}`}>
              <input
                type="radio"
                name="role"
                value={role}
                checked={form.role === role}
                onChange={set('role')}
              />
              <strong>{t(role === 'trainee' ? 'signupAsTrainee' : 'signupAsCompany')}</strong>
              <span className="muted small">
                {t(role === 'trainee' ? 'signupTraineeHelp' : 'signupCompanyHelp')}
              </span>
            </label>
          ))}
        </fieldset>
        <label>
          {t('fullName')}
          <input value={form.name} onChange={set('name')} autoComplete="name" required minLength={2} />
        </label>
        {form.role === 'company' && (
          <label>
            {t('businessName')}
            <input value={form.company} onChange={set('company')} autoComplete="organization" required />
          </label>
        )}
        <label>
          {t('email')}
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        </label>
        <label>
          {t('password')}
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            required
            minLength={10}
          />
          <span className="muted small">{t('passwordRules')}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} required />
          <span>
            {t('acceptTermsBefore')} <Link to="/terms">{t('termsLink')}</Link>
          </span>
        </label>
        <button type="submit" className="button" disabled={busy}>
          {busy ? t('creatingAccount') : t('createAccount')}
        </button>
      </form>
      <p>
        {t('haveAccount')} <Link to="/login">{t('signIn')}</Link>
      </p>
    </AuthCard>
  );
}

export function AcceptInvite() {
  const { token } = useParams();
  const { t } = useLanguage();
  const { acceptInvite } = useSession();
  const navigate = useNavigate();
  const invite = useLoad(() => api('learning', `/auth/invitations/${token}`, { auth: false }), [token]);
  const [form, setForm] = useState({ name: '', password: '' });
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      await acceptInvite({ token, ...form });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
    }
  }

  return (
    <AuthCard title={t('inviteTitle')}>
      {invite.loading && <Loading />}
      <ErrorNote error={invite.error} />
      {invite.data && (
        <form onSubmit={submit} className="form">
          <p>
            {t('inviteFor')} <strong>{invite.data.email}</strong> · {t('roles')[invite.data.role]}
          </p>
          <ErrorNote error={error} />
          <label>
            {t('fullName')}
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label>
            {t('password')}
            <input
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={10}
            />
            <span className="muted small">{t('passwordRules')}</span>
          </label>
          <button type="submit" className="button">
            {t('createAccount')}
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPassword() {
  const { token } = useParams();
  const { t } = useLanguage();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      await api('learning', '/auth/reset-password', {
        method: 'POST',
        body: { token, password },
        auth: false,
      });
      setDone(true);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <AuthCard title={t('resetTitle')}>
      {done ? (
        <>
          <p className="note note-ok">{t('resetDone')}</p>
          <Link className="button" to="/login">
            {t('signIn')}
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="form">
          <ErrorNote error={error} />
          <label>
            {t('newPassword')}
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={10}
            />
            <span className="muted small">{t('passwordRules')}</span>
          </label>
          <button type="submit" className="button">
            {t('setPassword')}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
