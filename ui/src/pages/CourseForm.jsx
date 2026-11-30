import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { ErrorNote } from '../components.jsx';

const EMPTY = {
  title: '',
  description: '',
  type: 'module',
  credits: 5,
  passMark: 60,
  published: false,
  requiredForLevel: null,
  category: '',
  difficulty: '',
  hours: '',
  instructorId: '',
};

// Create a course (/courses/new) or edit one (/courses/:id/edit). Every field is
// sent back, so editing never clears what the form does not show. Admins can
// also hand the course to another instructor.
export default function CourseForm() {
  const { id } = useParams();
  const { t } = useLanguage();
  const { is, users } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const instructors = users.filter((u) => u.role === 'instructor');

  useEffect(() => {
    if (!id) return;
    api('learning', `/courses/${id}`)
      .then((c) =>
        setForm({
          title: c.title,
          description: c.description,
          type: c.type,
          credits: c.credits,
          passMark: c.passMark,
          published: c.published,
          requiredForLevel: c.requiredForLevel ?? null,
          category: c.category ?? '',
          difficulty: c.difficulty ?? '',
          hours: c.hours ?? '',
          instructorId: c.instructorId,
        }),
      )
      .catch(setError);
  }, [id]);

  const set = (field) => (e) => {
    const { type, value, checked } = e.target;
    setForm((f) => ({
      ...f,
      [field]: type === 'checkbox' ? checked : type === 'number' ? Number(value) : value,
    }));
  };

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      ...form,
      category: form.category.trim() || null,
      difficulty: form.difficulty || null,
      hours: form.hours === '' ? null : Number(form.hours),
    };
    if (!id || !is('admin') || !form.instructorId) delete body.instructorId;
    try {
      const saved = await api('learning', id ? `/courses/${id}` : '/courses', {
        method: id ? 'PUT' : 'POST',
        body,
      });
      navigate(`/courses/${saved.id}`);
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <section>
      <h1>{id ? t('edit') : t('newCourse')}</h1>
      <ErrorNote error={error} />
      <form className="form" onSubmit={submit}>
        <label>
          {t('title')}
          <input value={form.title} onChange={set('title')} required minLength={3} maxLength={200} />
        </label>
        <label>
          {t('description')}
          <textarea value={form.description} onChange={set('description')} rows={5} maxLength={4000} />
        </label>
        <div className="row">
          <label>
            {t('type')}
            <select value={form.type} onChange={set('type')}>
              <option value="module">{t('module')}</option>
              <option value="live_class">{t('live_class')}</option>
              <option value="workshop">{t('workshop')}</option>
            </select>
          </label>
          <label>
            {t('category')}
            <input value={form.category} onChange={set('category')} maxLength={40} />
          </label>
        </div>
        <div className="row">
          <label>
            {t('difficulty')}
            <select value={form.difficulty} onChange={set('difficulty')}>
              <option value="">–</option>
              {['beginner', 'intermediate', 'advanced'].map((d) => (
                <option key={d} value={d}>
                  {t(`difficulty_${d}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('hoursLabel')}
            <input type="number" min={1} max={500} value={form.hours} onChange={set('hours')} />
          </label>
        </div>
        <div className="row">
          <label>
            {t('credits')}
            <input type="number" min={0} max={50} value={form.credits} onChange={set('credits')} />
          </label>
          <label>
            {t('passMark')} (%)
            <input type="number" min={0} max={100} value={form.passMark} onChange={set('passMark')} />
          </label>
        </div>
        {id && is('admin') && instructors.length > 0 && (
          <label>
            {t('instructor')}
            <select value={form.instructorId} onChange={set('instructorId')}>
              {!instructors.some((u) => u.id === form.instructorId) && (
                <option value={form.instructorId}>{form.instructorId}</option>
              )}
              {instructors.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={form.published} onChange={set('published')} /> {t('published')}
        </label>
        <div className="actions">
          <button type="submit" className="button" disabled={saving}>
            {t('save')}
          </button>
          <button type="button" className="button secondary" onClick={() => navigate(-1)}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </section>
  );
}
