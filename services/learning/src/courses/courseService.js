// Course rules, independent of HTTP and of the database. The repository is
// passed in (a port), so the same rules run against SQL Server in production
// and an in-memory store in tests.
import { badRequest, forbidden, notFound } from '../http/errors.js';
import { hasRole } from '../http/auth.js';
import { parse } from '../http/validate.js';
import { courseInput, idParam, listQuery } from './courseSchema.js';

const canManage = (user, course) =>
  hasRole(user, 'admin') || (hasRole(user, 'instructor') && course.instructorId === user.id);

// Trainees, companies and visitors only ever see published courses.
const canSee = (user, course) => course.published || canManage(user, course);

// users (optional): the identity directory, so every course shows its instructor's
// name, whoever is looking. Names are public on course pages anyway.
export function createCourseService(repo, users) {
  async function load(user, rawId) {
    const course = await repo.findById(parse(idParam, rawId));
    if (!course || !canSee(user, course)) throw notFound('Course not found');
    return course;
  }

  const names = new Map();
  async function withInstructor(course) {
    if (!users) return course;
    if (!names.has(course.instructorId)) {
      names.set(course.instructorId, (await users.findById(course.instructorId))?.name ?? null);
    }
    return { ...course, instructorName: names.get(course.instructorId) };
  }

  return {
    async list(user, rawQuery) {
      const q = parse(listQuery, rawQuery);
      const filter = { type: q.type, limit: q.limit, offset: q.offset };
      if (q.mine) {
        if (!hasRole(user, 'instructor')) throw forbidden('Only instructors have their own courses');
        filter.instructorId = user.id;
      } else if (!hasRole(user, 'admin')) {
        filter.published = true;
      }
      const courses = await repo.list(filter);
      const out = [];
      for (const c of courses) out.push(await withInstructor(c));
      return out;
    },

    get: async (user, rawId) => withInstructor(await load(user, rawId)),

    async create(user, body) {
      const input = parse(courseInput, body);
      return repo.insert({ ...input, instructorId: user.id });
    },

    async update(user, rawId, body) {
      const course = await load(user, rawId);
      if (!canManage(user, course)) throw forbidden('Only the course instructor or an admin can edit it');
      const input = parse(courseInput, body);
      // An admin can hand a course to another instructor, for example a seeded
      // course to the real instructor who will teach it.
      const wanted = body?.instructorId;
      if (wanted !== undefined && wanted !== course.instructorId) {
        if (!hasRole(user, 'admin')) throw forbidden('Only an admin can change the instructor');
        const next = users && (await users.findById(String(wanted)));
        if (!next || next.role !== 'instructor') throw badRequest('Choose an instructor');
        names.delete(next.id);
        return withInstructor(await repo.update(course.id, { ...input, instructorId: next.id }));
      }
      return withInstructor(await repo.update(course.id, input));
    },

    async remove(user, rawId) {
      const course = await load(user, rawId);
      if (!canManage(user, course)) throw forbidden('Only the course instructor or an admin can delete it');
      await repo.remove(course.id);
    },
  };
}
