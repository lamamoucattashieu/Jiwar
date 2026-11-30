// "/" shows the public landing page to visitors and a dashboard to signed-in users.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, SERVICES } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, ProgressBar, useLoad } from '../components.jsx';

async function checkHealth(url) {
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(3000) });
    const body = await res.json();
    return res.ok ? { ok: true, version: body.version } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function ServiceStatus() {
  const { t } = useLanguage();
  const [status, setStatus] = useState({});
  useEffect(() => {
    Object.entries(SERVICES).forEach(async ([name, url]) => {
      const result = await checkHealth(url);
      setStatus((prev) => ({ ...prev, [name]: result }));
    });
  }, []);
  // Status is always a word as well as a colour.
  const badge = (name) => {
    const s = status[name];
    if (!s) return <span className="badge badge-wait">{t('checking')}</span>;
    return s.ok ? (
      <span className="badge badge-ok">
        {t('statusOk')} · {s.version.slice(0, 7)}
      </span>
    ) : (
      <span className="badge badge-bad">{t('statusDown')}</span>
    );
  };
  return (
    <ul className="status-grid">
      <li className="card">
        <span>{t('learningService')}</span>
        {badge('learning')}
      </li>
      <li className="card">
        <span>{t('projectsService')}</span>
        {badge('projects')}
      </li>
    </ul>
  );
}

const ROLE_ORDER = ['trainee', 'instructor', 'company', 'admin'];

function DemoCards() {
  const { t } = useLanguage();
  const { demoLogin } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const { data, error: loadError } = useLoad(() => api('learning', '/demo-users', { auth: false }), []);

  async function enter(id) {
    setBusy(id);
    setError(null);
    try {
      await demoLogin(id);
      navigate('/');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  const users = (data?.items ?? [])
    .slice()
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  if (data && users.length === 0) return null;
  return (
    <section id="demo" className="landing-section">
      <p className="eyebrow">{t('demoEyebrow')}</p>
      <h2>{t('demoTitle')}</h2>
      <p className="muted">{t('demoIntro')}</p>
      <ErrorNote error={error ?? loadError} />
      <ul className="demo-grid">
        {users.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              className={`demo-card demo-${u.role}`}
              onClick={() => enter(u.id)}
              disabled={!!busy}
            >
              <span className="demo-avatar" aria-hidden="true">
                {u.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')}
              </span>
              <span className="demo-name">{u.name}</span>
              <span className="demo-role">
                {t('roles')[u.role]}
                {u.company ? ` · ${u.company}` : ''}
              </span>
              <span className="demo-what muted small">{t(`demoWhat_${u.role}`)}</span>
              <span className="demo-go">{busy === u.id ? t('signingIn') : t('tryAs')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Landing() {
  const { t } = useLanguage();
  const { data } = useLoad(() => api('learning', '/courses?limit=6', { auth: false }), []);
  return (
    <div className="landing">
      <div className="hero">
        <img src="/brand/jiwar-logo.png" alt="Jiwar, جوار" className="hero-logo" />
        <div>
          <p className="eyebrow eyebrow-on-dark">{t('heroEyebrow')}</p>
          <h1>{t('heroTitle')}</h1>
          <p className="hero-text">{t('appTagline')}</p>
          <div className="actions">
            <Link className="button button-light" to="/signup">
              {t('getStarted')}
            </Link>
            <Link className="button button-ghost" to="/courses">
              {t('browseCourses')}
            </Link>
            <a className="button button-ghost" href="#demo">
              {t('tryDemo')}
            </a>
          </div>
        </div>
      </div>

      <section className="landing-section">
        <p className="eyebrow">{t('howEyebrow')}</p>
        <h2>{t('howTitle')}</h2>
        <ol className="steps">
          {[1, 2, 3].map((n) => (
            <li key={n} className="card step">
              <span className="step-number">{n}</span>
              <h3>{t(`step${n}Title`)}</h3>
              <p className="muted">{t(`step${n}Text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section split">
        <div className="card audience">
          <h3>{t('forTrainees')}</h3>
          <ul>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>{t(`forTrainees${n}`)}</li>
            ))}
          </ul>
          <Link className="button" to="/signup">
            {t('signupAsTrainee')}
          </Link>
        </div>
        <div className="card audience">
          <h3>{t('forBusinesses')}</h3>
          <ul>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>{t(`forBusinesses${n}`)}</li>
            ))}
          </ul>
          <Link className="button" to="/signup">
            {t('signupAsCompany')}
          </Link>
        </div>
      </section>

      {data?.items?.length > 0 && (
        <section className="landing-section">
          <p className="eyebrow">{t('catalogue')}</p>
          <div className="page-head">
            <h2>{t('coursesReady')}</h2>
            <Link to="/courses">{t('seeAll')} →</Link>
          </div>
          <ul className="cards">
            {data.items.slice(0, 6).map((c) => (
              <li key={c.id} className="card course-card">
                {c.category && <span className="tag">{c.category}</span>}
                <Link to={`/courses/${c.id}`} className="card-title">
                  {c.title}
                </Link>
                <p className="muted small">{c.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DemoCards />

      <footer className="landing-footer">
        <ServiceStatus />
        <p className="muted small">
          <Link to="/terms">{t('termsLink')}</Link> · {t('footerNote')}
        </p>
      </footer>
    </div>
  );
}

function TraineeDashboard() {
  const { t } = useLanguage();
  const { data, loading, error } = useLoad(() => api('learning', '/my/courses'), []);
  return (
    <>
      <div className="page-head">
        <h2>{t('myLearning')}</h2>
        <Link className="button" to="/courses">
          {t('findCourses')}
        </Link>
      </div>
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p>{t('noEnrolments')}</p>
          <Link className="button" to="/courses">
            {t('browseCourses')}
          </Link>
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className="cards">
          {data.items.map(({ course, progress }) => (
            <li key={course.id} className="card course-card">
              {course.category && <span className="tag">{course.category}</span>}
              <Link to={`/courses/${course.id}`} className="card-title">
                {course.title}
              </Link>
              <ProgressBar
                percent={progress.percent}
                label={`${progress.done}/${progress.total} · ${progress.percent}%`}
              />
              <Link to={`/courses/${course.id}`}>{progress.done === 0 ? t('start') : t('continue')} →</Link>
            </li>
          ))}
        </ul>
      )}
      <ToDo />
      <div className="quick-links">
        <Link to="/calendar">{t('navCalendar')}</Link>
        <Link to="/progress">{t('navProgress')}</Link>
        <Link to="/projects">{t('navProjects')}</Link>
        <Link to="/notifications">{t('navNotifications')}</Link>
      </div>
    </>
  );
}

// Overdue work first, then what is due in the next two weeks, then new grades.
function ToDo() {
  const { t, lang } = useLanguage();
  const { data, error } = useLoad(() => api('learning', '/todo'), []);
  if (error) return <ErrorNote error={error} />;
  if (!data) return null;
  const groups = [
    ['overdue', t('todoOverdue'), data.overdue],
    ['upcoming', t('todoUpcoming'), data.upcoming],
    ['graded', t('todoGraded'), data.graded],
  ].filter(([, , items]) => items.length > 0);
  return (
    <section className="todo">
      <h2>{t('todoTitle')}</h2>
      {groups.length === 0 && <p className="muted">{t('todoEmpty')}</p>}
      <div className="todo-groups">
        {groups.map(([key, label, items]) => (
          <div key={key} className={`card todo-${key}`}>
            <p className="eyebrow">{label}</p>
            <ul>
              {items.map((i) => (
                <li key={i.assignmentId}>
                  <Link to={`/assignments/${i.assignmentId}`}>{i.title}</Link>
                  <span className="muted small">
                    {key === 'graded'
                      ? ` ${i.grade}/${i.points}`
                      : ` ${t('due')} ${new Date(i.dueAt).toLocaleDateString(lang === 'ar' ? 'ar-JO' : 'en-GB', { day: 'numeric', month: 'short' })}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function InstructorDashboard() {
  const { t } = useLanguage();
  const { data, loading, error } = useLoad(() => api('learning', '/courses?mine=true'), []);
  return (
    <>
      <div className="page-head">
        <h2>{t('navTeach')}</h2>
        <Link className="button" to="/courses/new">
          {t('newCourse')}
        </Link>
      </div>
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && <p className="card empty">{t('noTeaching')}</p>}
      {data && (
        <ul className="cards">
          {data.items.map((c) => (
            <li key={c.id} className="card course-card">
              <Link to={`/courses/${c.id}`} className="card-title">
                {c.title}
              </Link>
              <p className="muted small">{c.published ? t('published') : t('draft')}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="quick-links">
        <Link to="/grading">{t('navGrading')}</Link>
        <Link to="/calendar">{t('navCalendar')}</Link>
        <Link to="/reviews">{t('navReviews')}</Link>
        <Link to="/notifications">{t('navNotifications')}</Link>
      </div>
    </>
  );
}

function CompanyDashboard() {
  const { t } = useLanguage();
  const { data, loading, error } = useLoad(() => api('projects', '/projects'), []);
  return (
    <>
      <div className="page-head">
        <h2>{t('navProjects')}</h2>
        <Link className="button" to="/projects/new">
          {t('requestProject')}
        </Link>
      </div>
      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p>{t('noProjectsYet')}</p>
          <Link className="button" to="/packs">
            {t('navPacks')}
          </Link>
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className="cards">
          {data.items.map((p) => (
            <li key={p.id} className="card">
              <Link to={`/projects/${p.id}`} className="card-title">
                {p.title}
              </Link>
              <span className="badge">{t(`status_${p.status}`)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AdminDashboard() {
  const { t } = useLanguage();
  const pending = useLoad(() => api('learning', '/users?status=pending'), []);
  return (
    <>
      <h2>{t('adminOverview')}</h2>
      <ErrorNote error={pending.error} />
      <ul className="cards">
        <li className="card">
          <span className="big-number">{pending.data?.items.length ?? '…'}</span>
          <Link to="/admin/users">{t('pendingApprovals')}</Link>
        </li>
        <li className="card">
          <Link to="/admin/verification" className="card-title">
            {t('navVerification')}
          </Link>
        </li>
        <li className="card">
          <Link to="/admin/permits" className="card-title">
            {t('navPermits')}
          </Link>
        </li>
        <li className="card">
          <Link to="/projects" className="card-title">
            {t('navProjects')}
          </Link>
        </li>
      </ul>
      <p className="eyebrow">{t('systemStatus')}</p>
      <ServiceStatus />
    </>
  );
}

function Dashboard() {
  const { t } = useLanguage();
  const { user, is } = useSession();
  return (
    <section>
      <p className="eyebrow">{t('roles')[user.role]}</p>
      <h1>
        {t('welcomeBack')}, {user.name.split(' ')[0]}
      </h1>
      {is('trainee') && <TraineeDashboard />}
      {is('instructor') && <InstructorDashboard />}
      {is('company') && <CompanyDashboard />}
      {is('admin') && <AdminDashboard />}
    </section>
  );
}

export default function Home() {
  const { status } = useSession();
  if (status === 'starting') return <Loading />;
  return status === 'in' ? <Dashboard /> : <Landing />;
}
