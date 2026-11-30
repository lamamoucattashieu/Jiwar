// Assignments, submissions and grading; announcements; live sessions; and the
// calendar and to-do list built from them. Rules only: the store is a port.
//
// - Staff of a course (its instructor, or an admin) create assignments with a
//   due date, points and a submission type: text, a link, or a pull request
//   from the trainee's coding workspace for this course.
// - Enrolled trainees submit once and may resubmit until it is graded. After
//   the deadline a submission is marked late, or refused if late work is off.
// - Grading notifies the trainee. Staff only ever see people of their own kind
//   (demo or real), like the roster.
import { badRequest, conflict, forbidden, notFound } from '../http/errors.js';
import { hasRole } from '../http/auth.js';
import { parse } from '../http/validate.js';
import {
  announcementInput,
  assignmentInput,
  calendarQuery,
  eventInput,
  gradeInput,
  idParam,
  submissionInput,
} from './assignmentSchema.js';

const DAY = 24 * 3600 * 1000;
const isStaffOf = (user, course) =>
  hasRole(user, 'admin') || (hasRole(user, 'instructor') && course.instructorId === user.id);

export function createAssignmentService({
  store,
  courses,
  content,
  users,
  workspace,
  notify,
  now = () => new Date(),
}) {
  async function loadCourse(user, rawId) {
    const course = await courses.findById(parse(idParam, rawId));
    if (!course || !(course.published || isStaffOf(user, course))) throw notFound('Course not found');
    return course;
  }

  const isEnrolled = async (user, courseId) =>
    hasRole(user, 'trainee') && (await content.getEnrolment(courseId, user.id))?.status === 'active';

  async function requireStaff(user, course) {
    if (!isStaffOf(user, course)) throw forbidden('Only the course instructor or an admin can do this');
  }

  async function requireMember(user, course) {
    if (isStaffOf(user, course)) return 'staff';
    if (await isEnrolled(user, course.id)) return 'trainee';
    throw forbidden('Enrol in the course first');
  }

  async function loadAssignment(user, rawId) {
    const a = await store.findAssignment(parse(idParam, rawId));
    if (!a) throw notFound('Assignment not found');
    const course = await courses.findById(a.courseId);
    const role = await requireMember(user, course);
    if (role === 'trainee' && !a.published) throw notFound('Assignment not found');
    return { assignment: a, course, role };
  }

  // Same kind only: the demo instructor never sees a real trainee's work.
  async function sameKind(user, traineeId) {
    const t = await users.findById(traineeId);
    return t && t.isDemo === Boolean(user.isDemo) ? t : null;
  }

  async function withNames(user, subs) {
    const out = [];
    for (const s of subs) {
      const t = await sameKind(user, s.traineeId);
      if (t) out.push({ ...s, traineeName: t.name });
    }
    return out;
  }

  /** The courses whose work shows on this person's calendar and to-do list. */
  async function myCourseIds(user) {
    if (hasRole(user, 'trainee')) {
      return (await content.listEnrolments({ traineeId: user.id, status: 'active' })).map((e) => e.courseId);
    }
    if (hasRole(user, 'instructor')) {
      return (await courses.list({ instructorId: user.id, limit: 100, offset: 0 })).map((c) => c.id);
    }
    return [];
  }

  async function validateSubmission(user, course, a, input) {
    if (a.submissionType === 'text') {
      if (!input.body) throw badRequest('Write your answer');
      return { body: input.body, url: null, pullId: null };
    }
    if (a.submissionType === 'link') {
      if (!input.url) throw badRequest('Add the link to your work');
      return { body: input.body ?? null, url: input.url, pullId: null };
    }
    if (!input.pullId) throw badRequest('Choose a pull request from your workspace');
    const pull = await workspace.findPull(input.pullId);
    const repo = pull && (await workspace.findRepo(pull.repoId));
    if (!repo || repo.traineeId !== user.id || repo.courseId !== course.id) {
      throw badRequest('Choose one of your pull requests in this course');
    }
    return { body: input.body ?? null, url: null, pullId: pull.id };
  }

  return {
    async list(user, rawCourseId) {
      const course = await loadCourse(user, rawCourseId);
      const role = await requireMember(user, course);
      const list = await store.listAssignments({
        courseIds: [course.id],
        published: role === 'staff' ? undefined : true,
      });
      const out = [];
      for (const a of list) {
        if (role === 'staff') {
          const subs = await withNames(user, await store.listSubmissions({ assignmentId: a.id }));
          out.push({
            ...a,
            submitted: subs.length,
            toGrade: subs.filter((s) => s.status === 'submitted').length,
          });
        } else {
          out.push({ ...a, mySubmission: await store.findSubmissionFor(a.id, user.id) });
        }
      }
      return { role, items: out };
    },

    async create(user, rawCourseId, body) {
      const course = await loadCourse(user, rawCourseId);
      await requireStaff(user, course);
      return store.insertAssignment({
        ...parse(assignmentInput, body),
        courseId: course.id,
        createdBy: user.id,
      });
    },

    async update(user, rawId, body) {
      const { assignment, course } = await loadAssignment(user, rawId);
      await requireStaff(user, course);
      return store.updateAssignment(assignment.id, parse(assignmentInput, body));
    },

    async remove(user, rawId) {
      const { assignment, course } = await loadAssignment(user, rawId);
      await requireStaff(user, course);
      await store.deleteAssignment(assignment.id);
    },

    /** The assignment page: the trainee's own submission, or every submission for staff. */
    async get(user, rawId) {
      const { assignment, course, role } = await loadAssignment(user, rawId);
      const base = { ...assignment, courseTitle: course.title, role };
      if (role === 'staff') {
        return {
          ...base,
          submissions: await withNames(user, await store.listSubmissions({ assignmentId: assignment.id })),
        };
      }
      return {
        ...base,
        mySubmission: await store.findSubmissionFor(assignment.id, user.id),
        pulls: assignment.submissionType === 'workspace' ? await this.myPulls(user, course.id) : [],
      };
    },

    /** The trainee's pull requests in this course, to choose from when submitting. */
    async myPulls(user, courseId) {
      const repo = await workspace.findRepoFor(courseId, user.id);
      if (!repo) return [];
      return workspace.listPulls({ repoId: repo.id });
    },

    async submit(user, rawId, body) {
      const { assignment, course, role } = await loadAssignment(user, rawId);
      if (role !== 'trainee') throw forbidden('Only enrolled trainees submit work');
      const existing = await store.findSubmissionFor(assignment.id, user.id);
      if (existing?.status === 'graded') throw conflict('This assignment is already graded');
      const at = now();
      const late = at > assignment.dueAt;
      if (late && !assignment.allowLate)
        throw conflict('The deadline has passed and late work is not accepted');
      const answer = await validateSubmission(user, course, assignment, parse(submissionInput, body));
      return store.saveSubmission({
        assignmentId: assignment.id,
        traineeId: user.id,
        ...answer,
        submittedAt: at,
        late,
      });
    },

    async grade(user, rawSubmissionId, body) {
      const submission = await store.findSubmission(parse(idParam, rawSubmissionId));
      if (!submission) throw notFound('Submission not found');
      const assignment = await store.findAssignment(submission.assignmentId);
      const course = await courses.findById(assignment.courseId);
      await requireStaff(user, course);
      if (!(await sameKind(user, submission.traineeId))) throw notFound('Submission not found');
      const { grade, feedback } = parse(gradeInput, body);
      if (grade > assignment.points) throw badRequest(`The grade can be at most ${assignment.points}`);
      const graded = await store.gradeSubmission(submission.id, {
        grade,
        feedback: feedback || null,
        gradedBy: user.id,
        gradedAt: now(),
      });
      await notify(submission.traineeId, 'assignmentGraded', {
        assignment: assignment.title,
        assignmentId: assignment.id,
        grade,
        points: assignment.points,
      });
      return graded;
    },

    /** Staff: every submission waiting for a grade in the courses they teach. */
    async gradingQueue(user) {
      const courseIds = hasRole(user, 'admin')
        ? (await courses.list({ limit: 100, offset: 0 })).map((c) => c.id)
        : await myCourseIds(user);
      if (courseIds.length === 0) return [];
      const assignments = await store.listAssignments({ courseIds });
      const subs = await store.listSubmissions({
        assignmentIds: assignments.map((a) => a.id),
        status: 'submitted',
      });
      const named = await withNames(user, subs);
      return named.map((s) => {
        const a = assignments.find((x) => x.id === s.assignmentId);
        return { ...s, assignmentTitle: a.title, courseId: a.courseId, points: a.points, dueAt: a.dueAt };
      });
    },

    async announcements(user, rawCourseId) {
      const course = await loadCourse(user, rawCourseId);
      await requireMember(user, course);
      return store.listAnnouncements(course.id);
    },

    async announce(user, rawCourseId, body) {
      const course = await loadCourse(user, rawCourseId);
      await requireStaff(user, course);
      const input = parse(announcementInput, body);
      const a = await store.insertAnnouncement({ ...input, courseId: course.id, authorId: user.id });
      const enrolled = await content.listEnrolments({ courseId: course.id, status: 'active' });
      for (const e of enrolled) {
        if (await sameKind(user, e.traineeId)) {
          await notify(e.traineeId, 'announcement', {
            course: course.title,
            courseId: course.id,
            title: a.title,
          });
        }
      }
      return a;
    },

    async removeAnnouncement(user, rawId) {
      const a = await store.findAnnouncement(parse(idParam, rawId));
      if (!a) throw notFound('Announcement not found');
      await requireStaff(user, await courses.findById(a.courseId));
      await store.deleteAnnouncement(a.id);
    },

    async addEvent(user, rawCourseId, body) {
      const course = await loadCourse(user, rawCourseId);
      await requireStaff(user, course);
      return store.insertEvent({ ...parse(eventInput, body), courseId: course.id });
    },

    async removeEvent(user, rawId) {
      const e = await store.findEvent(parse(idParam, rawId));
      if (!e) throw notFound('Event not found');
      await requireStaff(user, await courses.findById(e.courseId));
      await store.deleteEvent(e.id);
    },

    /** Due dates and live sessions between from and to, in the courses this person takes or teaches. */
    async calendar(user, rawQuery) {
      const { from, to } = parse(calendarQuery, rawQuery);
      if (to - from > 100 * DAY || to < from) throw badRequest('Ask for at most 100 days at a time');
      const courseIds = await myCourseIds(user);
      if (courseIds.length === 0) return [];
      const titles = new Map();
      for (const id of courseIds) titles.set(id, (await courses.findById(id))?.title ?? '');
      const trainee = hasRole(user, 'trainee');
      const assignments = (
        await store.listAssignments({ courseIds, published: trainee ? true : undefined })
      ).filter((a) => a.dueAt >= from && a.dueAt <= to);
      const items = [];
      for (const a of assignments) {
        const mine = trainee ? await store.findSubmissionFor(a.id, user.id) : null;
        items.push({
          type: 'due',
          id: `a${a.id}`,
          assignmentId: a.id,
          courseId: a.courseId,
          courseTitle: titles.get(a.courseId),
          title: a.title,
          start: a.dueAt,
          status: trainee ? (mine?.status ?? 'todo') : null,
        });
      }
      for (const e of await store.listEvents({ courseIds, from, to })) {
        items.push({
          type: 'event',
          id: `e${e.id}`,
          eventId: e.id,
          courseId: e.courseId,
          courseTitle: titles.get(e.courseId),
          title: e.title,
          start: e.startsAt,
          end: e.endsAt,
          location: e.location,
        });
      }
      return items.sort((x, y) => new Date(x.start) - new Date(y.start));
    },

    /** A trainee's to-do list: overdue, due soon, and recently graded. */
    async todo(user) {
      if (!hasRole(user, 'trainee')) throw forbidden('The to-do list is for trainees');
      const courseIds = await myCourseIds(user);
      if (courseIds.length === 0) return { overdue: [], upcoming: [], graded: [] };
      const at = now();
      const assignments = await store.listAssignments({ courseIds, published: true });
      const overdue = [];
      const upcoming = [];
      const graded = [];
      for (const a of assignments) {
        const s = await store.findSubmissionFor(a.id, user.id);
        const item = {
          assignmentId: a.id,
          courseId: a.courseId,
          title: a.title,
          dueAt: a.dueAt,
          points: a.points,
        };
        if (!s && a.dueAt < at && a.allowLate) overdue.push(item);
        else if (!s && a.dueAt >= at && a.dueAt - at <= 14 * DAY) upcoming.push(item);
        else if (s?.status === 'graded' && at - s.gradedAt <= 14 * DAY)
          graded.push({ ...item, grade: s.grade });
      }
      const byDue = (x, y) => x.dueAt - y.dueAt;
      return { overdue: overdue.sort(byDue), upcoming: upcoming.sort(byDue), graded };
    },
  };
}
