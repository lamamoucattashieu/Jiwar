// A month calendar of due dates and live sessions in the courses I take or
// teach, with a list of what is coming next. Instructors can add live sessions.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';
import { formatDate } from './Assignments.jsx';

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function SessionForm({ onSaved }) {
  const { t } = useLanguage();
  const courses = useLoad(() => api('learning', '/courses?mine=true'), []);
  const [form, setForm] = useState({
    courseId: '',
    title: '',
    date: '',
    from: '17:00',
    to: '18:00',
    location: '',
  });
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      await api('learning', `/courses/${form.courseId}/events`, {
        method: 'POST',
        body: {
          title: form.title,
          startsAt: new Date(`${form.date}T${form.from}`).toISOString(),
          endsAt: new Date(`${form.date}T${form.to}`).toISOString(),
          location: form.location,
        },
      });
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  if (!open) {
    return (
      <button type="button" className="button" onClick={() => setOpen(true)}>
        {t('addSession')}
      </button>
    );
  }
  return (
    <form className="form" onSubmit={submit}>
      <h3>{t('addSession')}</h3>
      <ErrorNote error={error ?? courses.error} />
      <label>
        {t('course')}
        <select value={form.courseId} onChange={set('courseId')} required>
          <option value="">{t('choose')}</option>
          {courses.data?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('title')}
        <input value={form.title} onChange={set('title')} required minLength={3} />
      </label>
      <div className="row">
        <label>
          {t('date')}
          <input type="date" value={form.date} onChange={set('date')} required />
        </label>
        <label>
          {t('from')}
          <input type="time" value={form.from} onChange={set('from')} required />
        </label>
        <label>
          {t('to')}
          <input type="time" value={form.to} onChange={set('to')} required />
        </label>
      </div>
      <label>
        {t('location')}
        <input value={form.location} onChange={set('location')} placeholder={t('locationHelp')} />
      </label>
      <div className="actions">
        <button type="submit" className="button">
          {t('save')}
        </button>
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}

export default function Calendar() {
  const { t, lang } = useLanguage();
  const { is } = useSession();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  // The grid starts on the Monday before the 1st and shows six weeks.
  const start = new Date(month);
  start.setDate(1 - ((month.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 42);
  const { data, loading, error, reload } = useLoad(
    () => api('learning', `/calendar?from=${start.toISOString()}&to=${end.toISOString()}`),
    [month.getTime()],
  );
  const items = (data?.items ?? []).map((i) => ({ ...i, date: new Date(i.start) }));
  const today = new Date();
  const days = Array.from({ length: 42 }, (_, n) => {
    const d = new Date(start);
    d.setDate(start.getDate() + n);
    return d;
  });
  const locale = lang === 'ar' ? 'ar-JO' : 'en-GB';
  const weekdays = days.slice(0, 7).map((d) => d.toLocaleDateString(locale, { weekday: 'short' }));
  const upcoming = items.filter((i) => i.date >= today).slice(0, 8);
  const link = (i) => (i.type === 'due' ? `/assignments/${i.assignmentId}` : `/courses/${i.courseId}`);
  const move = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <section>
      <p className="eyebrow">{t('learning')}</p>
      <div className="page-head">
        <h1>{t('navCalendar')}</h1>
        {is('instructor') && <SessionForm onSaved={reload} />}
      </div>
      <ErrorNote error={error} />

      <div className="calendar-head">
        <button
          type="button"
          className="link-button"
          onClick={() => move(-1)}
          aria-label={t('previousMonth')}
        >
          ‹
        </button>
        <h2>{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" className="link-button" onClick={() => move(1)} aria-label={t('nextMonth')}>
          ›
        </button>
        <button
          type="button"
          className="link-button"
          onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
        >
          {t('today')}
        </button>
      </div>
      {loading && <Loading />}
      <div className="calendar" role="grid">
        {weekdays.map((w) => (
          <div key={w} className="calendar-weekday" role="columnheader">
            {w}
          </div>
        ))}
        {days.map((d) => (
          <div
            key={d.toISOString()}
            role="gridcell"
            className={`calendar-day ${d.getMonth() !== month.getMonth() ? 'other' : ''} ${sameDay(d, today) ? 'today' : ''}`}
          >
            <span className="calendar-date">{d.getDate()}</span>
            {items
              .filter((i) => sameDay(i.date, d))
              .map((i) => (
                <Link
                  key={i.id}
                  to={link(i)}
                  className={`calendar-item ${i.type} ${i.status ?? ''}`}
                  title={i.courseTitle}
                >
                  {i.type === 'due' ? '⏰ ' : '🎥 '}
                  {i.title}
                </Link>
              ))}
          </div>
        ))}
      </div>

      <h2>{t('comingUp')}</h2>
      {data && upcoming.length === 0 && <p className="muted">{t('nothingComingUp')}</p>}
      <ul className="agenda">
        {upcoming.map((i) => (
          <li key={i.id} className="card">
            <span className="muted small">{formatDate(i.start, lang)}</span>
            <Link to={link(i)} className="card-title">
              {i.type === 'due' ? `${t('due')}: ` : ''}
              {i.title}
            </Link>
            <span className="muted small">
              {i.courseTitle}
              {i.location ? ` · ${i.location}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
