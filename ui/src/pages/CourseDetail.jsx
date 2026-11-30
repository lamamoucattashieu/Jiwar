// A course page in the style of a learning platform: the outline with modules
// and items, enrolment and progress for trainees, and for staff the roster,
// grading, editing and the tutor. The coding workspace opens from here.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, ProgressBar, useLoad } from '../components.jsx';
import { Markdown } from '../markdown.jsx';
import GradeForm from './GradeForm.jsx';
import { CourseAnnouncements, CourseAssignments } from './Assignments.jsx';
import Tutor from './Tutor.jsx';

const KIND_ICON = { page: '📄', exercise: '✍️', link: '🔗' };

function ItemView({ item, canTick, onTick, busy }) {
  const { t } = useLanguage();
  return (
    <article className="item-view card">
      <p className="eyebrow">
        {KIND_ICON[item.kind]} {t(`kind_${item.kind}`)} · {item.minutes} {t('minutesShort')}
      </p>
      <h2>{item.title}</h2>
      {item.body === null ? (
        <p className="note">{t('enrolToRead')}</p>
      ) : (
        <>
          <Markdown text={item.body} />
          {item.url && (
            <p>
              <a className="button button-secondary" href={item.url} target="_blank" rel="noreferrer">
                {t('openResource')} ↗
              </a>
            </p>
          )}
        </>
      )}
      {canTick && (
        <label className="check tick">
          <input
            type="checkbox"
            checked={item.completed}
            disabled={busy}
            onChange={(e) => onTick(e.target.checked)}
          />
          <span>{t('markDone')}</span>
        </label>
      )}
    </article>
  );
}

function Roster({ courseId }) {
  const { t } = useLanguage();
  const { data, loading, error } = useLoad(() => api('learning', `/courses/${courseId}/roster`), [courseId]);
  return (
    <div>
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && <p className="muted">{t('noStudentsYet')}</p>}
      {data && data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('trainee')}</th>
                <th>{t('progress')}</th>
                <th>{t('enrolledOn')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.traineeId}>
                  <td>
                    <Link to={`/trainees/${r.traineeId}`}>{r.name}</Link>
                  </td>
                  <td>
                    <ProgressBar percent={r.progress.percent} label={`${r.progress.percent}%`} />
                  </td>
                  <td>{new Date(r.enrolledAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function CourseDetail() {
  const { id } = useParams();
  const { t } = useLanguage();
  const { user, is, nameOf } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const courseLoad = useLoad(() => api('learning', `/courses/${id}`), [id, user?.id]);
  const contentLoad = useLoad(() => api('learning', `/courses/${id}/content`), [id, user?.id]);
  const [outline, setOutline] = useState(null);
  useEffect(() => setOutline(contentLoad.data), [contentLoad.data]);

  const course = courseLoad.data;
  const canManage = course && (is('admin') || (is('instructor') && course.instructorId === user.id));
  const tab = params.get('tab') ?? 'content';
  const items = outline?.modules.flatMap((m) => m.items) ?? [];
  const selectedId = Number(params.get('item')) || null;
  const selected = items.find((i) => i.id === selectedId) ?? null;

  async function run(fn) {
    setActionError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  const enrol = () =>
    run(async () => {
      const next = await api('learning', `/courses/${id}/enrolment`, { method: 'POST' });
      setOutline(next);
      const first = next.modules[0]?.items[0];
      if (first) setParams({ item: String(first.id) });
    });
  const drop = () =>
    run(async () => {
      if (!window.confirm(t('confirmDrop'))) return;
      await api('learning', `/courses/${id}/enrolment`, { method: 'DELETE' });
      contentLoad.reload();
    });
  const tick = (item, done) =>
    run(async () => {
      const r = await api('learning', `/courses/${id}/items/${item.id}/progress`, {
        method: 'PUT',
        body: { done },
      });
      setOutline((o) => ({
        ...o,
        progress: r.progress,
        modules: o.modules.map((m) => ({
          ...m,
          items: m.items.map((i) => (i.id === item.id ? { ...i, completed: done } : i)),
        })),
      }));
      // Move on to the next item after finishing one.
      if (done) {
        const index = items.findIndex((i) => i.id === item.id);
        if (items[index + 1]) setParams({ item: String(items[index + 1].id) });
      }
    });
  const openWorkspace = () =>
    run(async () => {
      const repo = await api('learning', `/courses/${id}/workspace`, { method: 'POST' });
      navigate(`/workspace/${repo.id}`);
    });
  const remove = () =>
    run(async () => {
      if (!window.confirm(t('confirmDelete'))) return;
      await api('learning', `/courses/${id}`, { method: 'DELETE' });
      navigate('/courses');
    });

  const member = Boolean(outline?.enrolled || canManage);
  const tabs = [
    ['content', t('tabContent')],
    ...(member
      ? [
          ['assignments', t('tabAssignments')],
          ['announcements', t('tabAnnouncements')],
          ['tutor', t('aiTutor')],
        ]
      : []),
    ...(canManage
      ? [
          ['students', t('tabStudents')],
          ['grades', t('tabGrades')],
        ]
      : []),
  ];

  return (
    <section>
      <Link to="/courses">← {t('catalogue')}</Link>
      <ErrorNote error={courseLoad.error ?? actionError} />
      {courseLoad.loading && <Loading />}
      {course && (
        <>
          <header className="course-head">
            <div>
              <div className="course-card-tags">
                {course.category && <span className="tag">{course.category}</span>}
                {!course.published && <span className="badge">{t('draft')}</span>}
              </div>
              <h1>{course.title}</h1>
              <p className="course-meta">
                <span>{t(course.type)}</span>
                {course.difficulty && <span>{t(`difficulty_${course.difficulty}`)}</span>}
                {course.hours && (
                  <span>
                    {course.hours} {t('hoursShort')}
                  </span>
                )}
                <span>
                  {course.credits} {t('credits')}
                </span>
                <span>
                  {t('instructor')}: {course.instructorName ?? nameOf(course.instructorId)}
                </span>
              </p>
              <p className="prose">{course.description}</p>
            </div>
            <aside className="course-side card">
              {outline?.enrolled && (
                <>
                  <p className="eyebrow">{t('yourProgress')}</p>
                  <ProgressBar
                    percent={outline.progress.percent}
                    label={`${outline.progress.done}/${outline.progress.total} · ${outline.progress.percent}%`}
                  />
                  <button type="button" className="button" onClick={openWorkspace} disabled={busy}>
                    {t('openWorkspace')}
                  </button>
                  <button type="button" className="link-button" onClick={drop} disabled={busy}>
                    {t('dropCourse')}
                  </button>
                </>
              )}
              {outline?.canEnrol && (
                <>
                  <p>
                    {outline.modules.length} {t('modulesWord')} · {Math.round(outline.minutes / 60)}{' '}
                    {t('hoursShort')}
                  </p>
                  <button type="button" className="button" onClick={enrol} disabled={busy}>
                    {t('enrolFree')}
                  </button>
                </>
              )}
              {!user && course.published && (
                <>
                  <p className="muted">{t('signInToEnrol')}</p>
                  <Link className="button" to="/signup">
                    {t('signUp')}
                  </Link>
                  <Link to="/login" state={{ from: `/courses/${id}` }}>
                    {t('signIn')}
                  </Link>
                </>
              )}
              {canManage && (
                <div className="actions">
                  <Link className="button" to={`/courses/${course.id}/edit`}>
                    {t('edit')}
                  </Link>
                  <button type="button" className="button danger" onClick={remove} disabled={busy}>
                    {t('delete')}
                  </button>
                </div>
              )}
            </aside>
          </header>

          <div className="tabs" role="tablist">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`tab ${tab === key ? 'active' : ''}`}
                onClick={() => setParams({ tab: key })}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'content' && (
            <div className="course-body">
              <nav className="outline" aria-label={t('tabContent')}>
                <ErrorNote error={contentLoad.error} />
                {outline?.modules.length === 0 && <p className="muted">{t('noContentYet')}</p>}
                {outline?.modules.map((m, n) => (
                  <div key={m.id} className="outline-module">
                    <p className="outline-title">
                      {t('moduleWord')} {n + 1}: {m.title}
                    </p>
                    <ul>
                      {m.items.map((i) => (
                        <li key={i.id}>
                          <button
                            type="button"
                            className={`outline-item ${selected?.id === i.id ? 'active' : ''} ${i.completed ? 'done' : ''}`}
                            onClick={() => setParams({ item: String(i.id) })}
                          >
                            <span aria-hidden="true">{i.completed ? '✓' : KIND_ICON[i.kind]}</span>
                            <span>{i.title}</span>
                            <span className="muted small">{i.minutes}′</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
              <div className="reader">
                {selected ? (
                  <ItemView
                    item={selected}
                    canTick={Boolean(outline?.enrolled)}
                    busy={busy}
                    onTick={(done) => tick(selected, done)}
                  />
                ) : (
                  outline && (
                    <div className="card empty">
                      <p>{outline.fullAccess ? t('pickAnItem') : t('previewNote')}</p>
                      {outline.fullAccess && items[0] && (
                        <button
                          type="button"
                          className="button"
                          onClick={() =>
                            setParams({ item: String((items.find((i) => !i.completed) ?? items[0]).id) })
                          }
                        >
                          {outline.progress?.done ? t('continue') : t('start')}
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          )}
          {tab === 'assignments' && member && <CourseAssignments courseId={course.id} />}
          {tab === 'announcements' && member && (
            <CourseAnnouncements courseId={course.id} canPost={Boolean(canManage)} />
          )}
          {tab === 'tutor' && <Tutor course={course} />}
          {tab === 'students' && canManage && <Roster courseId={course.id} />}
          {tab === 'grades' && canManage && <GradeForm course={course} />}
        </>
      )}
    </section>
  );
}
