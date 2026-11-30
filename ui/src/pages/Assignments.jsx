// Assignments, announcements and grading: the course tabs, the assignment page
// (submit for trainees, grade for staff) and the staff grading queue.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';
import { Markdown } from '../markdown.jsx';

export const formatDate = (d, lang) =>
  new Date(d).toLocaleString(lang === 'ar' ? 'ar-JO' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

// A datetime-local value (local time) for a date.
const toLocalInput = (d) => {
  const date = new Date(d);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function StatusTag({ submission, dueAt }) {
  const { t } = useLanguage();
  if (submission?.status === 'graded') return <span className="badge badge-ok">{t('graded')}</span>;
  if (submission) {
    return <span className="badge badge-wait">{submission.late ? t('submittedLate') : t('submitted')}</span>;
  }
  if (new Date(dueAt) < new Date()) return <span className="badge badge-bad">{t('missing')}</span>;
  return <span className="badge">{t('notSubmitted')}</span>;
}

function AssignmentForm({ courseId, onSaved }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const inAWeek = new Date(Date.now() + 7 * 86400000);
  inAWeek.setHours(23, 59, 0, 0);
  const [form, setForm] = useState({
    title: '',
    instructions: '',
    dueAt: toLocalInput(inAWeek),
    points: 100,
    submissionType: 'workspace',
    allowLate: true,
    published: true,
  });
  const [error, setError] = useState(null);
  const set = (k) => (e) =>
    setForm({
      ...form,
      [k]:
        e.target.type === 'checkbox'
          ? e.target.checked
          : e.target.type === 'number'
            ? Number(e.target.value)
            : e.target.value,
    });

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      await api('learning', `/courses/${courseId}/assignments`, {
        method: 'POST',
        body: { ...form, dueAt: new Date(form.dueAt).toISOString() },
      });
      setOpen(false);
      setForm({ ...form, title: '', instructions: '' });
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  if (!open) {
    return (
      <button type="button" className="button" onClick={() => setOpen(true)}>
        {t('newAssignment')}
      </button>
    );
  }
  return (
    <form className="form" onSubmit={submit}>
      <h3>{t('newAssignment')}</h3>
      <ErrorNote error={error} />
      <label>
        {t('title')}
        <input value={form.title} onChange={set('title')} required minLength={3} />
      </label>
      <label>
        {t('instructions')}
        <textarea value={form.instructions} onChange={set('instructions')} rows={5} />
        <span className="muted small">{t('markdownHelp')}</span>
      </label>
      <div className="row">
        <label>
          {t('dueDate')}
          <input type="datetime-local" value={form.dueAt} onChange={set('dueAt')} required />
        </label>
        <label>
          {t('points')}
          <input type="number" min={1} max={1000} value={form.points} onChange={set('points')} />
        </label>
      </div>
      <label>
        {t('submissionType')}
        <select value={form.submissionType} onChange={set('submissionType')}>
          {['workspace', 'text', 'link'].map((k) => (
            <option key={k} value={k}>
              {t(`submit_${k}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={form.allowLate} onChange={set('allowLate')} /> {t('allowLate')}
      </label>
      <label className="check">
        <input type="checkbox" checked={form.published} onChange={set('published')} /> {t('publishNow')}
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

/** The Assignments tab of a course. */
export function CourseAssignments({ courseId }) {
  const { t, lang } = useLanguage();
  const { data, loading, error, reload } = useLoad(
    () => api('learning', `/courses/${courseId}/assignments`),
    [courseId],
  );
  return (
    <div className="stack">
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data?.role === 'staff' && <AssignmentForm courseId={courseId} onSaved={reload} />}
      {data && data.items.length === 0 && <p className="muted">{t('noAssignments')}</p>}
      {data && data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('assignment')}</th>
                <th>{t('dueDate')}</th>
                <th>{t('points')}</th>
                <th>{data.role === 'staff' ? t('submissions') : t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link to={`/assignments/${a.id}`}>{a.title}</Link>
                    {!a.published && <span className="badge">{t('draft')}</span>}
                  </td>
                  <td>{formatDate(a.dueAt, lang)}</td>
                  <td>
                    {a.mySubmission?.status === 'graded' ? `${a.mySubmission.grade}/${a.points}` : a.points}
                  </td>
                  <td>
                    {data.role === 'staff' ? (
                      <>
                        {a.submitted} {t('submittedCount')}
                        {a.toGrade > 0 && (
                          <span className="badge badge-wait">
                            {a.toGrade} {t('toGrade')}
                          </span>
                        )}
                      </>
                    ) : (
                      <StatusTag submission={a.mySubmission} dueAt={a.dueAt} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The Announcements tab of a course. */
export function CourseAnnouncements({ courseId, canPost }) {
  const { t, lang } = useLanguage();
  const { data, loading, error, reload } = useLoad(
    () => api('learning', `/courses/${courseId}/announcements`),
    [courseId],
  );
  const [form, setForm] = useState({ title: '', body: '' });
  const [postError, setPostError] = useState(null);

  async function post(e) {
    e.preventDefault();
    setPostError(null);
    try {
      await api('learning', `/courses/${courseId}/announcements`, { method: 'POST', body: form });
      setForm({ title: '', body: '' });
      reload();
    } catch (err) {
      setPostError(err);
    }
  }

  async function remove(id) {
    if (!window.confirm(t('confirmDeleteAnnouncement'))) return;
    await api('learning', `/announcements/${id}`, { method: 'DELETE' }).catch(setPostError);
    reload();
  }

  return (
    <div className="stack">
      {canPost && (
        <form className="form" onSubmit={post}>
          <h3>{t('newAnnouncement')}</h3>
          <ErrorNote error={postError} />
          <label>
            {t('title')}
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              minLength={3}
            />
          </label>
          <label>
            {t('message')}
            <textarea
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              rows={4}
              required
            />
          </label>
          <p className="muted small">{t('announcementHelp')}</p>
          <button type="submit" className="button">
            {t('post')}
          </button>
        </form>
      )}
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && <p className="muted">{t('noAnnouncements')}</p>}
      {data?.items.map((a) => (
        <article key={a.id} className="card announcement">
          <p className="muted small">{formatDate(a.createdAt, lang)}</p>
          <h3>{a.title}</h3>
          <p className="prose">{a.body}</p>
          {canPost && (
            <button type="button" className="link-button" onClick={() => remove(a.id)}>
              {t('delete')}
            </button>
          )}
        </article>
      ))}
    </div>
  );
}

function SubmitForm({ assignment, onSaved }) {
  const { t } = useLanguage();
  const mine = assignment.mySubmission;
  const [body, setBody] = useState(mine?.body ?? '');
  const [url, setUrl] = useState(mine?.url ?? '');
  const [pullId, setPullId] = useState(mine?.pullId ? String(mine.pullId) : '');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const type = assignment.submissionType;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const payload = {};
    if (body.trim()) payload.body = body;
    if (type === 'link') payload.url = url;
    if (type === 'workspace' && pullId) payload.pullId = Number(pullId);
    try {
      await api('learning', `/assignments/${assignment.id}/submission`, { method: 'PUT', body: payload });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <h2>{mine ? t('updateSubmission') : t('yourSubmission')}</h2>
      <ErrorNote error={error} />
      {saved && <p className="note note-ok">{t('submissionSaved')}</p>}
      {type === 'workspace' && (
        <label>
          {t('choosePull')}
          {assignment.pulls.length === 0 ? (
            <span className="note">
              {t('noPullsYet')} <Link to={`/courses/${assignment.courseId}`}>{t('openWorkspace')}</Link>
            </span>
          ) : (
            <select value={pullId} onChange={(e) => setPullId(e.target.value)} required>
              <option value="">{t('choose')}</option>
              {assignment.pulls.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} {p.title} ({p.status})
                </option>
              ))}
            </select>
          )}
        </label>
      )}
      {type === 'link' && (
        <label>
          {t('linkToWork')}
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
            required
          />
        </label>
      )}
      <label>
        {type === 'text' ? t('yourAnswer') : t('noteToInstructor')}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={type === 'text' ? 10 : 3}
          required={type === 'text'}
        />
      </label>
      <button type="submit" className="button">
        {mine ? t('resubmit') : t('submitWork')}
      </button>
    </form>
  );
}

function GradeRow({ submission, points, onSaved }) {
  const { t, lang } = useLanguage();
  const [grade, setGrade] = useState(submission.grade ?? '');
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [error, setError] = useState(null);

  async function save(e) {
    e.preventDefault();
    setError(null);
    try {
      await api('learning', `/submissions/${submission.id}/grade`, {
        method: 'PUT',
        body: { grade: Number(grade), feedback },
      });
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <article className="card submission">
      <header className="page-head">
        <h3>{submission.traineeName}</h3>
        <span className="muted small">
          {formatDate(submission.submittedAt, lang)}{' '}
          {submission.late && <span className="badge badge-bad">{t('late')}</span>}
        </span>
      </header>
      {submission.pullId && (
        <p>
          <Link to={`/pulls/${submission.pullId}`}>
            {t('openPull')} #{submission.pullId} →
          </Link>
        </p>
      )}
      {submission.url && (
        <p>
          <a href={submission.url} target="_blank" rel="noreferrer">
            {submission.url}
          </a>
        </p>
      )}
      {submission.body && <p className="prose submission-body">{submission.body}</p>}
      <form className="grade-form" onSubmit={save}>
        <ErrorNote error={error} />
        <label>
          {t('grade')} / {points}
          <input
            type="number"
            min={0}
            max={points}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            required
          />
        </label>
        <label className="grow">
          {t('feedback')}
          <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={2} />
        </label>
        <button type="submit" className="button">
          {submission.status === 'graded' ? t('updateGrade') : t('saveGrade')}
        </button>
      </form>
    </article>
  );
}

export default function AssignmentPage() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const { data: a, loading, error, reload } = useLoad(() => api('learning', `/assignments/${id}`), [id]);
  const mine = a?.mySubmission;

  return (
    <section>
      {a && <Link to={`/courses/${a.courseId}?tab=assignments`}>← {a.courseTitle}</Link>}
      <ErrorNote error={error} />
      {loading && <Loading />}
      {a && (
        <>
          <p className="eyebrow">{t('assignment')}</p>
          <h1>{a.title}</h1>
          <p className="course-meta">
            <span>
              {t('dueDate')}: {formatDate(a.dueAt, lang)}
            </span>
            <span>
              {a.points} {t('points')}
            </span>
            <span>{t(`submit_${a.submissionType}`)}</span>
            {!a.allowLate && <span>{t('noLateWork')}</span>}
          </p>
          {a.instructions && (
            <div className="card">
              <Markdown text={a.instructions} />
            </div>
          )}

          {a.role === 'trainee' && (
            <>
              {mine?.status === 'graded' ? (
                <div className="card result">
                  <p className="eyebrow">{t('yourGrade')}</p>
                  <p className="big-number">
                    {mine.grade}
                    <span className="muted">/{a.points}</span>
                  </p>
                  {mine.feedback && <p className="prose">{mine.feedback}</p>}
                </div>
              ) : (
                <>
                  {mine && (
                    <p className="note">
                      {t('submittedOn')} {formatDate(mine.submittedAt, lang)}
                      {mine.late && ` · ${t('late')}`}
                    </p>
                  )}
                  <SubmitForm assignment={a} onSaved={reload} />
                </>
              )}
            </>
          )}

          {a.role === 'staff' && (
            <div className="stack">
              <h2>
                {t('submissions')} ({a.submissions.length})
              </h2>
              {a.submissions.length === 0 && <p className="muted">{t('noSubmissions')}</p>}
              {a.submissions.map((s) => (
                <GradeRow key={s.id} submission={s} points={a.points} onSaved={reload} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Staff: every submission waiting for a grade. */
export function GradingQueue() {
  const { t, lang } = useLanguage();
  const { data, loading, error } = useLoad(() => api('learning', '/grading'), []);
  return (
    <section>
      <p className="eyebrow">{t('learning')}</p>
      <h1>{t('navGrading')}</h1>
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && <p className="muted">{t('nothingToGrade')}</p>}
      {data && data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('trainee')}</th>
                <th>{t('assignment')}</th>
                <th>{t('submittedOnShort')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id}>
                  <td>{s.traineeName}</td>
                  <td>
                    <Link to={`/assignments/${s.assignmentId}`}>{s.assignmentTitle}</Link>
                  </td>
                  <td>
                    {formatDate(s.submittedAt, lang)}{' '}
                    {s.late && <span className="badge badge-bad">{t('late')}</span>}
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
