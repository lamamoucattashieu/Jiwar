import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote, Loading, useLoad } from '../components.jsx';

const TYPES = ['module', 'live_class', 'workshop'];

export function CourseCard({ course, enrolled }) {
  const { t } = useLanguage();
  return (
    <li className="card course-card">
      <div className="course-card-tags">
        {course.category && <span className="tag">{course.category}</span>}
        {enrolled && <span className="badge badge-ok">{t('enrolled')}</span>}
        {!course.published && <span className="badge">{t('draft')}</span>}
      </div>
      <Link to={`/courses/${course.id}`} className="card-title">
        {course.title}
      </Link>
      <p className="muted small clamp">{course.description}</p>
      <p className="course-meta small">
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
      </p>
    </li>
  );
}

// The catalogue (mine=false) and an instructor's own courses (mine=true).
export default function Courses({ mine = false }) {
  const { t } = useLanguage();
  const { user, is } = useSession();
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');

  const query = new URLSearchParams({ limit: '100', ...(type && { type }), ...(mine && { mine: 'true' }) });
  const { loading, data, error } = useLoad(
    () => api('learning', `/courses?${query}`),
    [type, mine, user?.id],
  );
  const mineList = useLoad(
    () => (is('trainee') ? api('learning', '/my/courses') : Promise.resolve({ items: [] })),
    [user?.id],
  );
  const enrolledIds = new Set((mineList.data?.items ?? []).map((e) => e.course.id));

  const categories = [...new Set((data?.items ?? []).map((c) => c.category).filter(Boolean))].sort();
  const words = search.trim().toLowerCase();
  const shown = (data?.items ?? [])
    .filter((c) => !category || c.category === category)
    .filter((c) => !words || `${c.title} ${c.description}`.toLowerCase().includes(words));

  return (
    <section>
      <p className="eyebrow">{t('learning')}</p>
      <div className="page-head">
        <h1>{mine ? t('navTeach') : t('catalogue')}</h1>
        {is('instructor', 'admin') && (
          <Link className="button" to="/courses/new">
            {t('newCourse')}
          </Link>
        )}
      </div>
      {mine ? <p className="muted">{t('myCoursesIntro')}</p> : <p className="muted">{t('catalogueIntro')}</p>}

      <div className="filters">
        <input
          type="search"
          placeholder={t('searchCourses')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={t('searchCourses')}
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('category')}>
          <option value="">{t('allCategories')}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t('type')}>
          <option value="">{t('allTypes')}</option>
          {TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {t(ty)}
            </option>
          ))}
        </select>
      </div>

      <ErrorNote error={error} />
      {loading && <Loading />}
      {data && shown.length === 0 && <p>{t('noCourses')}</p>}
      {data && (
        <ul className="cards">
          {shown.map((c) => (
            <CourseCard key={c.id} course={c} enrolled={enrolledIds.has(c.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}
