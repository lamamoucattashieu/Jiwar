// Admin: approve businesses, invite instructors and admins, suspend people and
// create password-reset links. There is no email service, so links are shown
// here to copy and send through a channel the admin trusts.
import { useState } from 'react';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';

function LinkBox({ label, path }) {
  const { t } = useLanguage();
  const url = `${window.location.origin}${path}`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="note note-ok link-box">
      <p>{label}</p>
      <code dir="ltr">{url}</code>
      <button
        type="button"
        className="link-button"
        onClick={() =>
          navigator.clipboard
            ?.writeText(url)
            .then(() => setCopied(true))
            .catch(() => {})
        }
      >
        {copied ? t('copied') : t('copy')}
      </button>
    </div>
  );
}

export default function AdminUsers() {
  const { t } = useLanguage();
  const { user } = useSession();
  const [filter, setFilter] = useState('pending');
  const list = useLoad(() => api('learning', `/users${filter ? `?status=${filter}` : ''}`), [filter]);
  const [invite, setInvite] = useState({ email: '', role: 'instructor' });
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null);

  async function act(fn) {
    setError(null);
    try {
      await fn();
      list.reload();
    } catch (err) {
      setError(err);
    }
  }

  const setStatus = (id, status) =>
    act(() => api('learning', `/users/${id}/status`, { method: 'PUT', body: { status } }));
  const resetLink = (u) =>
    act(async () => {
      const r = await api('learning', `/users/${u.id}/reset-link`, { method: 'POST' });
      setLink({ label: `${t('resetLinkFor')} ${u.name}`, path: `/reset/${r.token}` });
    });
  const sendInvite = (e) => {
    e.preventDefault();
    act(async () => {
      const r = await api('learning', '/users/invitations', { method: 'POST', body: invite });
      setLink({ label: `${t('inviteLinkFor')} ${r.email}`, path: `/invite/${r.token}` });
      setInvite({ email: '', role: 'instructor' });
    });
  };

  return (
    <section>
      <p className="eyebrow">{t('admin')}</p>
      <h1>{t('navUsers')}</h1>
      {user.isDemo && <p className="note">{t('demoAdminNote')}</p>}
      <ErrorNote error={error} />
      {link && <LinkBox {...link} />}

      {!user.isDemo && (
        <form onSubmit={sendInvite} className="card form inline-form">
          <h2>{t('inviteStaff')}</h2>
          <p className="muted small">{t('inviteStaffHelp')}</p>
          <div className="row">
            <label>
              {t('email')}
              <input
                type="email"
                value={invite.email}
                onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                required
              />
            </label>
            <label>
              {t('role')}
              <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
                <option value="instructor">{t('roles').instructor}</option>
                <option value="admin">{t('roles').admin}</option>
              </select>
            </label>
          </div>
          <button type="submit" className="button">
            {t('createInvite')}
          </button>
        </form>
      )}

      <div className="tabs" role="tablist">
        {[
          ['pending', t('statusPending')],
          ['active', t('statusActive')],
          ['suspended', t('statusSuspended')],
          ['', t('all')],
        ].map(([value, label]) => (
          <button
            key={value || 'all'}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={`tab ${filter === value ? 'active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {list.loading && <Loading />}
      <ErrorNote error={list.error} />
      {list.data && list.data.items.length === 0 && <p className="muted">{t('noUsersHere')}</p>}
      {list.data && list.data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('fullName')}</th>
                <th>{t('role')}</th>
                <th>{t('email')}</th>
                <th>{t('status')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}
                    {u.company && <div className="muted small">{u.company}</div>}
                  </td>
                  <td>{t('roles')[u.role]}</td>
                  <td dir="ltr">{u.email ?? '–'}</td>
                  <td>
                    <span className={`badge badge-${u.status}`}>{t(`status_${u.status}`)}</span>
                  </td>
                  <td className="actions">
                    {u.id !== user.id && u.status === 'pending' && (
                      <button
                        type="button"
                        className="button small"
                        onClick={() => setStatus(u.id, 'active')}
                      >
                        {t('approve')}
                      </button>
                    )}
                    {u.id !== user.id && u.status === 'active' && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => setStatus(u.id, 'suspended')}
                      >
                        {t('suspend')}
                      </button>
                    )}
                    {u.id !== user.id && u.status === 'suspended' && (
                      <button type="button" className="link-button" onClick={() => setStatus(u.id, 'active')}>
                        {t('reactivate')}
                      </button>
                    )}
                    {!u.isDemo && (
                      <button type="button" className="link-button" onClick={() => resetLink(u)}>
                        {t('resetLink')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
