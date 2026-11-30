// Course content and enrolment. A course has modules, a module has items (a
// reading page, an exercise or a link). Trainees enrol themselves in published
// courses and tick items off; staff see who is enrolled and how far they are.
// Rules only: the store is a port (SQL Server or memory).
import { badRequest, forbidden, notFound } from '../http/errors.js';
import { hasRole } from '../http/auth.js';
import { parse } from '../http/validate.js';
import { idParam, progressInput } from './contentSchema.js';

const isStaffOf = (user, course) =>
  hasRole(user, 'admin') || (hasRole(user, 'instructor') && course.instructorId === user.id);

const percent = (done, total) => (total === 0 ? 0 : Math.round((100 * done) / total));

export function createContentService({ store, courses, users }) {
  // Published courses for everyone; drafts only for their staff (same rule as the course pages).
  async function loadCourse(user, rawId) {
    const course = await courses.findById(parse(idParam, rawId));
    if (!course || !(course.published || isStaffOf(user, course))) throw notFound('Course not found');
    return course;
  }

  const isEnrolled = async (user, courseId) =>
    hasRole(user, 'trainee') && (await store.getEnrolment(courseId, user.id))?.status === 'active';

  return {
    /**
     * The course outline. Everyone sees module and item titles (a preview);
     * enrolled trainees and the course's staff also get the bodies and links.
     */
    async outline(user, rawId) {
      const course = await loadCourse(user, rawId);
      const modules = await store.listModules(course.id);
      const enrolled = await isEnrolled(user, course.id);
      const full = enrolled || isStaffOf(user, course);
      const done = enrolled ? new Set(await store.listCompleted(course.id, user.id)) : new Set();
      const items = modules.flatMap((m) => m.items);
      return {
        courseId: course.id,
        enrolled,
        canEnrol: hasRole(user, 'trainee') && !enrolled && course.published,
        fullAccess: full,
        progress: enrolled
          ? { done: done.size, total: items.length, percent: percent(done.size, items.length) }
          : null,
        minutes: items.reduce((sum, i) => sum + i.minutes, 0),
        modules: modules.map((m) => ({
          ...m,
          items: m.items.map((i) => ({
            ...i,
            body: full ? i.body : null,
            url: full ? i.url : null,
            completed: done.has(i.id),
          })),
        })),
      };
    },

    async enrol(user, rawId) {
      if (!hasRole(user, 'trainee')) throw forbidden('Only trainees enrol in courses');
      const course = await loadCourse(user, rawId);
      if (!course.published) throw badRequest('This course is not open yet');
      await store.setEnrolment(course.id, user.id, 'active');
      return this.outline(user, course.id);
    },

    async drop(user, rawId) {
      if (!hasRole(user, 'trainee')) throw forbidden('Only trainees enrol in courses');
      const course = await loadCourse(user, rawId);
      // Progress is kept, so enrolling again later picks up where they left off.
      if (await store.getEnrolment(course.id, user.id))
        await store.setEnrolment(course.id, user.id, 'dropped');
    },

    /** A trainee's dashboard: the courses they are taking, with progress. */
    async myCourses(user) {
      if (!hasRole(user, 'trainee')) throw forbidden('Only trainees enrol in courses');
      const enrolments = await store.listEnrolments({ traineeId: user.id, status: 'active' });
      const out = [];
      for (const e of enrolments) {
        const course = await courses.findById(e.courseId);
        if (!course) continue;
        const total = await store.countItems(course.id);
        const done = (await store.listCompleted(course.id, user.id)).length;
        out.push({
          course,
          enrolledAt: e.enrolledAt,
          progress: { done, total, percent: percent(done, total) },
        });
      }
      return out;
    },

    async setProgress(user, rawCourseId, rawItemId, body) {
      const course = await loadCourse(user, rawCourseId);
      if (!(await isEnrolled(user, course.id))) throw forbidden('Enrol in the course first');
      const item = await store.findItem(parse(idParam, rawItemId));
      if (!item || item.courseId !== course.id) throw notFound('Item not found');
      const { done } = parse(progressInput, body);
      await store.setCompleted(item.id, user.id, done);
      const total = await store.countItems(course.id);
      const count = (await store.listCompleted(course.id, user.id)).length;
      return {
        itemId: item.id,
        completed: done,
        progress: { done: count, total, percent: percent(count, total) },
      };
    },

    /** Staff: who is enrolled and how far they are. Also the trainee picker for grading. */
    async roster(user, rawId) {
      const course = await loadCourse(user, rawId);
      if (!isStaffOf(user, course)) throw forbidden('Only the course instructor or an admin sees the roster');
      const total = await store.countItems(course.id);
      const enrolments = await store.listEnrolments({ courseId: course.id, status: 'active' });
      const out = [];
      for (const e of enrolments) {
        const trainee = await users.findById(e.traineeId);
        // Demo and real people stay apart here too.
        if (!trainee || trainee.isDemo !== Boolean(user.isDemo)) continue;
        const done = (await store.listCompleted(course.id, e.traineeId)).length;
        out.push({
          traineeId: e.traineeId,
          name: trainee.name,
          enrolledAt: e.enrolledAt,
          progress: { done, total, percent: percent(done, total) },
        });
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    },
  };
}
