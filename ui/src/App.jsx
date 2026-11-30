import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './i18n.jsx';
import { SessionProvider, useSession } from './session.jsx';
import { RequireAuth } from './components.jsx';
import Home from './pages/Home.jsx';
import Courses from './pages/Courses.jsx';
import CourseDetail from './pages/CourseDetail.jsx';
import CourseForm from './pages/CourseForm.jsx';
import Progress from './pages/Progress.jsx';
import VerificationQueue from './pages/VerificationQueue.jsx';
import Permits from './pages/Permits.jsx';
import Notifications from './pages/Notifications.jsx';
import Packs from './pages/Packs.jsx';
import ProjectRequest from './pages/ProjectRequest.jsx';
import ProjectsList from './pages/ProjectsList.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Showcase, { Portfolio } from './pages/Showcase.jsx';
import PullRequest, { Reviews } from './pages/PullRequest.jsx';
import { AcceptInvite, Login, ResetPassword, Signup } from './pages/Auth.jsx';
import Account from './pages/Account.jsx';
import AdminUsers from './pages/AdminUsers.jsx';
import Terms from './pages/Terms.jsx';
import AssignmentPage, { GradingQueue } from './pages/Assignments.jsx';
import Calendar from './pages/Calendar.jsx';

// The workspace loads the Monaco editor (several MB), so it is fetched only when opened.
const Workspace = lazy(() => import('./pages/Workspace.jsx'));

// Navigation per role. Each feature adds its links here with the roles that see them.
const NAV = [
  { to: '/', key: 'navHome', end: true },
  { to: '/courses', key: 'navCourses' },
  { to: '/showcase', key: 'navShowcase' },
  { to: '/packs', key: 'navPacks', roles: ['company'] },
  { to: '/projects', key: 'navProjects', roles: ['company', 'trainee', 'admin'] },
  { to: '/teach', key: 'navTeach', roles: ['instructor'] },
  { to: '/calendar', key: 'navCalendar', roles: ['trainee', 'instructor'] },
  { to: '/grading', key: 'navGrading', roles: ['instructor', 'admin'] },
  { to: '/reviews', key: 'navReviews', roles: ['instructor', 'admin'] },
  { to: '/progress', key: 'navProgress', roles: ['trainee'] },
  { to: '/admin/users', key: 'navUsers', roles: ['admin'] },
  { to: '/admin/verification', key: 'navVerification', roles: ['admin'] },
  { to: '/admin/permits', key: 'navPermits', roles: ['admin'] },
];

function UserMenu() {
  const { t } = useLanguage();
  const { user, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="user-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">
          {user.name
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)}
        </span>
        <span className="user-name">{user.name.split(' ')[0]}</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <p className="menu-head">
            <strong>{user.name}</strong>
            <span className="muted small">{t('roles')[user.role]}</span>
          </p>
          <Link to="/account" role="menuitem">
            {t('account')}
          </Link>
          <Link to="/notifications" role="menuitem">
            {t('navNotifications')}
          </Link>
          <button type="button" role="menuitem" className="link-button" onClick={signOut}>
            {t('signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

function Layout() {
  const { t, toggle } = useLanguage();
  const { is, user, status, signOut } = useSession();
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setNavOpen(false), [location.pathname]);
  const guard = (element, roles) => <RequireAuth roles={roles}>{element}</RequireAuth>;
  const staff = ['instructor', 'admin'];

  return (
    <>
      {user?.isDemo && (
        <div className="demo-banner" role="status">
          {t('demoBanner')}{' '}
          <button type="button" className="link-button" onClick={signOut}>
            {t('leaveDemo')}
          </button>
        </div>
      )}
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand" aria-label="Jiwar">
            <img src="/brand/jiwar-key.svg" alt="" className="brand-mark" />
            <span className="brand-word">Jiwar</span>
            <span className="brand-word-ar" lang="ar">
              جوار
            </span>
          </NavLink>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={navOpen}
            aria-label={t('menu')}
            onClick={() => setNavOpen(!navOpen)}
          >
            ☰
          </button>
          <nav className={navOpen ? 'open' : ''}>
            {NAV.filter((n) => !n.roles || is(...n.roles)).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}>
                {t(n.key)}
              </NavLink>
            ))}
          </nav>
          <div className="topbar-tools">
            <button type="button" className="link-button" onClick={toggle}>
              {t('language')}
            </button>
            {status === 'in' && <UserMenu />}
            {status === 'out' && (
              <>
                <Link to="/login" className="link-button">
                  {t('signIn')}
                </Link>
                <Link to="/signup" className="button button-small">
                  {t('signUp')}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/invite/:token" element={<AcceptInvite />} />
          <Route path="/reset/:token" element={<ResetPassword />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/account" element={guard(<Account />)} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/teach" element={guard(<Courses mine />, ['instructor'])} />
          <Route path="/courses/new" element={guard(<CourseForm />, staff)} />
          <Route path="/courses/:id" element={<CourseDetail />} />
          <Route path="/courses/:id/edit" element={guard(<CourseForm />, staff)} />
          <Route path="/progress" element={guard(<Progress />, ['trainee'])} />
          <Route path="/trainees/:id" element={guard(<Progress />)} />
          <Route path="/admin/users" element={guard(<AdminUsers />, ['admin'])} />
          <Route path="/admin/verification" element={guard(<VerificationQueue />, ['admin'])} />
          <Route path="/admin/permits" element={guard(<Permits />, ['admin'])} />
          <Route path="/notifications" element={guard(<Notifications />)} />
          <Route path="/packs" element={<Packs />} />
          <Route path="/showcase" element={<Showcase />} />
          <Route path="/portfolio/:traineeId" element={<Portfolio />} />
          <Route path="/projects" element={guard(<ProjectsList />)} />
          <Route path="/projects/new" element={guard(<ProjectRequest />, ['company'])} />
          <Route path="/projects/:id" element={guard(<ProjectDetail />)} />
          <Route
            path="/workspace/:repoId"
            element={guard(
              <Suspense fallback={<p className="muted">…</p>}>
                <Workspace />
              </Suspense>,
            )}
          />
          <Route path="/pulls/:id" element={guard(<PullRequest />)} />
          <Route path="/reviews" element={guard(<Reviews />, staff)} />
          <Route path="/assignments/:id" element={guard(<AssignmentPage />)} />
          <Route path="/grading" element={guard(<GradingQueue />, staff)} />
          <Route path="/calendar" element={guard(<Calendar />, ['trainee', 'instructor'])} />
          <Route path="*" element={<p className="note">{t('pageNotFound')}</p>} />
        </Routes>
      </main>
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <SessionProvider>
        <BrowserRouter>
          <Layout />
        </BrowserRouter>
      </SessionProvider>
    </LanguageProvider>
  );
}
