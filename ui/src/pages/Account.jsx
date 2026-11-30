import { useState } from 'react';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';

export default function Account() {
  const { t } = useLanguage();
  const { user, signOut } = useSession();
  const me = useLoad(() => api('learning', '/auth/me'), [user.id]);
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  async function changePassword(e) {
    e.preventDefault();
    setError(null);
    setDone(false);
    try {
      await api('learning', '/auth/password', { method: 'PUT', body: form });
      setForm({ currentPassword: '', newPassword: '' });
      setDone(true);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <section className="narrow">
      <p className="eyebrow">{t('account')}</p>
      <h1>{user.name}</h1>
      {me.loading && <Loading />}
      {me.data && (
        <dl className="facts">
          <dt>{t('role')}</dt>
          <dd>{t('roles')[me.data.role]}</dd>
          {me.data.company && (
            <>
              <dt>{t('businessName')}</dt>
              <dd>{me.data.company}</dd>
            </>
          )}
          {me.data.email && (
            <>
              <dt>{t('email')}</dt>
              <dd>{me.data.email}</dd>
            </>
          )}
        </dl>
      )}

      {user.isDemo ? (
        <p className="note">{t('demoAccountNote')}</p>
      ) : (
        <form onSubmit={changePassword} className="form card">
          <h2>{t('changePassword')}</h2>
          <ErrorNote error={error} />
          {done && <p className="note note-ok">{t('passwordChanged')}</p>}
          <label>
            {t('currentPassword')}
            <input
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              required
            />
          </label>
          <label>
            {t('newPassword')}
            <input
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              required
              minLength={10}
            />
            <span className="muted small">{t('passwordRules')}</span>
          </label>
          <button type="submit" className="button">
            {t('changePassword')}
          </button>
        </form>
      )}
      <button type="button" className="button button-secondary" onClick={signOut}>
        {t('signOut')}
      </button>
    </section>
  );
}
