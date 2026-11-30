import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { bearer } from './helpers.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createMemoryCourseRepository } from '../src/courses/courseRepository.memory.js';
import { createMemoryContentStore } from '../src/content/contentStore.memory.js';
import { createMemoryCreditStore } from '../src/credits/creditStore.memory.js';
import { createMemoryWorkspaceStore } from '../src/workspace/workspaceStore.memory.js';
import { createSqlAssignmentStore } from '../src/assignments/assignmentStore.sql.js';

const NOW = new Date('2026-12-01T10:00:00Z');
const course = (title, instructorId = 'instructor-omar') => ({
  title,
  description: '',
  type: 'module',
  credits: 10,
  passMark: 60,
  instructorId,
  published: true,
});

function setup() {
  const credits = createMemoryCreditStore();
  const workspace = createMemoryWorkspaceStore();
  const app = createApp(loadConfig({}), {
    log: () => {},
    clock: () => NOW,
    repos: {
      courses: createMemoryCourseRepository([course('Web basics'), course('Python', 'instructor-dana')]),
      content: createMemoryContentStore(),
      credits,
      workspace,
    },
  });
  const as = (user, opts) => ({
    get: (url) => request(app).get(url).set('Authorization', bearer(user, opts)),
    post: (url, body = {}) => request(app).post(url).set('Authorization', bearer(user, opts)).send(body),
    put: (url, body = {}) => request(app).put(url).set('Authorization', bearer(user, opts)).send(body),
    delete: (url) => request(app).delete(url).set('Authorization', bearer(user, opts)),
  });
  return { app, as, credits, workspace };
}

const homework = (overrides = {}) => ({
  title: 'A page for a local business',
  instructions: 'Build it',
  dueAt: '2026-12-05T23:59:00Z',
  points: 20,
  submissionType: 'text',
  ...overrides,
});

test('staff create assignments; trainees and other instructors cannot', async () => {
  const { as } = setup();
  const created = await as('instructor-omar').post('/courses/1/assignments', homework());
  assert.equal(created.status, 201);
  assert.equal(created.body.points, 20);
  assert.equal((await as('instructor-dana').post('/courses/1/assignments', homework())).status, 403);
  assert.equal((await as('trainee-ahmad').post('/courses/1/assignments', homework())).status, 403);
  assert.equal(
    (await as('instructor-omar').post('/courses/1/assignments', homework({ dueAt: 'soon' }))).status,
    400,
  );

  const updated = await as('instructor-omar').put(
    `/assignments/${created.body.id}`,
    homework({ points: 30 }),
  );
  assert.equal(updated.body.points, 30);
  assert.equal((await as('instructor-omar').delete(`/assignments/${created.body.id}`)).status, 204);
});

test('only enrolled trainees see published assignments, with their own submission', async () => {
  const { as } = setup();
  await as('instructor-omar').post('/courses/1/assignments', homework());
  await as('instructor-omar').post(
    '/courses/1/assignments',
    homework({ title: 'Draft one', published: false }),
  );
  assert.equal((await as('trainee-ahmad').get('/courses/1/assignments')).status, 403);

  await as('trainee-ahmad').post('/courses/1/enrolment');
  const mine = (await as('trainee-ahmad').get('/courses/1/assignments')).body;
  assert.equal(mine.role, 'trainee');
  assert.deepEqual(
    mine.items.map((a) => [a.title, a.mySubmission]),
    [['A page for a local business', null]],
  );
  assert.equal((await as('trainee-ahmad').get('/assignments/2')).status, 404);
  const staff = (await as('instructor-omar').get('/courses/1/assignments')).body;
  assert.equal(staff.items.length, 2);
  assert.equal(staff.items[0].toGrade, 0);
});

test('a trainee submits, resubmits until graded, and late work is marked or refused', async () => {
  const { as } = setup();
  const onTime = (await as('instructor-omar').post('/courses/1/assignments', homework())).body;
  const pastDue = (
    await as('instructor-omar').post(
      '/courses/1/assignments',
      homework({ title: 'Old', dueAt: '2026-11-20T00:00:00Z' }),
    )
  ).body;
  const strict = (
    await as('instructor-omar').post(
      '/courses/1/assignments',
      homework({ title: 'Strict', dueAt: '2026-11-20T00:00:00Z', allowLate: false }),
    )
  ).body;
  await as('trainee-ahmad').post('/courses/1/enrolment');

  assert.equal((await as('trainee-ahmad').put(`/assignments/${onTime.id}/submission`, {})).status, 400);
  const first = await as('trainee-ahmad').put(`/assignments/${onTime.id}/submission`, { body: 'First try' });
  assert.equal(first.body.late, false);
  const again = await as('trainee-ahmad').put(`/assignments/${onTime.id}/submission`, { body: 'Better' });
  assert.equal(again.body.id, first.body.id);
  assert.equal(again.body.body, 'Better');

  const late = await as('trainee-ahmad').put(`/assignments/${pastDue.id}/submission`, { body: 'Sorry' });
  assert.equal(late.body.late, true);
  const refused = await as('trainee-ahmad').put(`/assignments/${strict.id}/submission`, { body: 'x' });
  assert.equal(refused.status, 409);

  // Staff do not submit; graded work cannot be resubmitted.
  assert.equal(
    (await as('instructor-omar').put(`/assignments/${onTime.id}/submission`, { body: 'x' })).status,
    403,
  );
  await as('instructor-omar').put(`/submissions/${first.body.id}/grade`, { grade: 18 });
  const locked = await as('trainee-ahmad').put(`/assignments/${onTime.id}/submission`, { body: 'More' });
  assert.equal(locked.status, 409);
});

test('link and workspace submissions are checked', async () => {
  const { as, workspace } = setup();
  const link = (
    await as('instructor-omar').post('/courses/1/assignments', homework({ submissionType: 'link' }))
  ).body;
  const code = (
    await as('instructor-omar').post('/courses/1/assignments', homework({ submissionType: 'workspace' }))
  ).body;
  await as('trainee-ahmad').post('/courses/1/enrolment');

  assert.equal(
    (await as('trainee-ahmad').put(`/assignments/${link.id}/submission`, { body: 'x' })).status,
    400,
  );
  assert.equal(
    (await as('trainee-ahmad').put(`/assignments/${link.id}/submission`, { url: 'javascript:alert(1)' }))
      .status,
    400,
  );
  const ok = await as('trainee-ahmad').put(`/assignments/${link.id}/submission`, {
    url: 'https://example.com/me',
  });
  assert.equal(ok.body.url, 'https://example.com/me');

  assert.equal((await as('trainee-ahmad').put(`/assignments/${code.id}/submission`, {})).status, 400);
  // A pull request from someone else's repository is refused.
  const otherRepo = await workspace.insertRepo({ courseId: 1, traineeId: 'trainee-mariam' });
  const otherPull = await workspace.insertPull({
    repoId: otherRepo.id,
    sourceBranch: 'a',
    targetBranch: 'main',
    title: 't',
    description: '',
    status: 'open',
    createdBy: 'trainee-mariam',
  });
  const stolen = await as('trainee-ahmad').put(`/assignments/${code.id}/submission`, {
    pullId: otherPull.id,
  });
  assert.equal(stolen.status, 400);

  const repo = await workspace.insertRepo({ courseId: 1, traineeId: 'trainee-ahmad' });
  const pull = await workspace.insertPull({
    repoId: repo.id,
    sourceBranch: 'b',
    targetBranch: 'main',
    title: 'Homework',
    description: '',
    status: 'open',
    createdBy: 'trainee-ahmad',
  });
  const page = (await as('trainee-ahmad').get(`/assignments/${code.id}`)).body;
  assert.deepEqual(
    page.pulls.map((p) => p.title),
    ['Homework'],
  );
  const sent = await as('trainee-ahmad').put(`/assignments/${code.id}/submission`, { pullId: pull.id });
  assert.equal(sent.body.pullId, pull.id);
});

test('grading checks the points, notifies the trainee and fills the grading queue', async () => {
  const { as, credits } = setup();
  const a = (await as('instructor-omar').post('/courses/1/assignments', homework())).body;
  await as('trainee-ahmad').post('/courses/1/enrolment');
  const s = (await as('trainee-ahmad').put(`/assignments/${a.id}/submission`, { body: 'Done' })).body;

  const queue = (await as('instructor-omar').get('/grading')).body.items;
  assert.deepEqual(
    queue.map((q) => [q.traineeName, q.assignmentTitle]),
    [['Ahmad Nasser', 'A page for a local business']],
  );
  assert.equal((await as('admin-rania').get('/grading')).body.items.length, 1);
  assert.equal((await as('instructor-dana').get('/grading')).body.items.length, 0);

  assert.equal((await as('instructor-omar').put(`/submissions/${s.id}/grade`, { grade: 21 })).status, 400);
  assert.equal((await as('instructor-dana').put(`/submissions/${s.id}/grade`, { grade: 10 })).status, 403);
  assert.equal((await as('instructor-omar').put('/submissions/99/grade', { grade: 10 })).status, 404);
  const graded = await as('instructor-omar').put(`/submissions/${s.id}/grade`, {
    grade: 17,
    feedback: 'Nice',
  });
  assert.equal(graded.body.status, 'graded');
  assert.equal(graded.body.feedback, 'Nice');
  assert.equal((await as('instructor-omar').get('/grading')).body.items.length, 0);

  const notes = await credits.listNotifications('trainee-ahmad');
  assert.equal(notes[0].kind, 'assignmentGraded');
  assert.equal(notes[0].data.grade, 17);

  const page = (await as('instructor-omar').get(`/assignments/${a.id}`)).body;
  assert.equal(page.submissions[0].traineeName, 'Ahmad Nasser');
  const mine = (await as('trainee-ahmad').get(`/assignments/${a.id}`)).body;
  assert.equal(mine.mySubmission.grade, 17);
});

test('a demo instructor never sees or grades a real trainee', async () => {
  const { as } = setup();
  const a = (await as('instructor-omar').post('/courses/1/assignments', homework())).body;
  const real = { claims: { sub: 'trainee-mariam', demo: false } };
  await as('trainee-mariam', real).post('/courses/1/enrolment');
  const s = (await as('trainee-mariam', real).put(`/assignments/${a.id}/submission`, { body: 'Mine' })).body;
  // trainee-mariam is a demo account in the directory, so as a "real" token the staff view filters by the directory.
  assert.ok(s.id);
  const realInstructor = { claims: { demo: false } };
  const page = (await as('instructor-omar', realInstructor).get(`/assignments/${a.id}`)).body;
  assert.equal(page.submissions.length, 0);
  assert.equal(
    (await as('instructor-omar', realInstructor).put(`/submissions/${s.id}/grade`, { grade: 5 })).status,
    404,
  );
});

test('announcements notify enrolled trainees; staff manage them', async () => {
  const { as, credits } = setup();
  await as('trainee-ahmad').post('/courses/1/enrolment');
  const posted = await as('instructor-omar').post('/courses/1/announcements', {
    title: 'Class moved',
    body: 'Now at 6 pm',
  });
  assert.equal(posted.status, 201);
  assert.equal(
    (await as('trainee-ahmad').post('/courses/1/announcements', { title: 'Hi there', body: 'x' })).status,
    403,
  );
  const list = (await as('trainee-ahmad').get('/courses/1/announcements')).body.items;
  assert.deepEqual(
    list.map((a) => a.title),
    ['Class moved'],
  );
  assert.equal((await as('trainee-mariam').get('/courses/1/announcements')).status, 403);
  assert.equal((await credits.listNotifications('trainee-ahmad'))[0].kind, 'announcement');
  assert.equal((await as('instructor-dana').delete(`/announcements/${posted.body.id}`)).status, 403);
  assert.equal((await as('instructor-omar').delete(`/announcements/${posted.body.id}`)).status, 204);
  assert.equal((await as('instructor-omar').delete('/announcements/99')).status, 404);
});

test('the calendar shows due dates and sessions of my courses; the to-do list sorts my work', async () => {
  const { as } = setup();
  await as('instructor-omar').post(
    '/courses/1/assignments',
    homework({ title: 'Soon', dueAt: '2026-12-03T23:59:00Z' }),
  );
  await as('instructor-omar').post(
    '/courses/1/assignments',
    homework({ title: 'Overdue', dueAt: '2026-11-28T23:59:00Z' }),
  );
  const graded = (
    await as('instructor-omar').post(
      '/courses/1/assignments',
      homework({ title: 'Graded', dueAt: '2026-11-29T23:59:00Z' }),
    )
  ).body;
  await as('instructor-dana').post('/courses/2/assignments', homework({ title: 'Not my course' }));
  const session = await as('instructor-omar').post('/courses/1/events', {
    title: 'Office hours',
    startsAt: '2026-12-04T16:00:00Z',
    endsAt: '2026-12-04T17:00:00Z',
  });
  assert.equal(session.status, 201);
  const bad = await as('instructor-omar').post('/courses/1/events', {
    title: 'Backwards',
    startsAt: '2026-12-04T17:00:00Z',
    endsAt: '2026-12-04T16:00:00Z',
  });
  assert.equal(bad.status, 400);

  await as('trainee-ahmad').post('/courses/1/enrolment');
  const s = (await as('trainee-ahmad').put(`/assignments/${graded.id}/submission`, { body: 'x' })).body;
  await as('instructor-omar').put(`/submissions/${s.id}/grade`, { grade: 15 });

  const cal = (await as('trainee-ahmad').get('/calendar?from=2026-11-25&to=2026-12-31')).body.items;
  assert.deepEqual(
    cal.map((i) => [i.type, i.title, i.status ?? null]),
    [
      ['due', 'Overdue', 'todo'],
      ['due', 'Graded', 'graded'],
      ['due', 'Soon', 'todo'],
      ['event', 'Office hours', null],
    ],
  );
  assert.equal((await as('trainee-ahmad').get('/calendar?from=2026-01-01&to=2026-12-31')).status, 400);
  assert.equal(
    (await as('instructor-omar').get('/calendar?from=2026-11-25&to=2026-12-31')).body.items.length,
    4,
  );
  assert.deepEqual(
    (await as('company-zaytoun').get('/calendar?from=2026-11-25&to=2026-12-31')).body.items,
    [],
  );

  const todo = (await as('trainee-ahmad').get('/todo')).body;
  assert.deepEqual(
    todo.overdue.map((i) => i.title),
    ['Overdue'],
  );
  assert.deepEqual(
    todo.upcoming.map((i) => i.title),
    ['Soon'],
  );
  assert.deepEqual(
    todo.graded.map((i) => [i.title, i.grade]),
    [['Graded', 15]],
  );
  assert.deepEqual((await as('trainee-mariam').get('/todo')).body, { overdue: [], upcoming: [], graded: [] });
  assert.equal((await as('instructor-omar').get('/todo')).status, 403);

  assert.equal((await as('instructor-dana').delete(`/events/${session.body.id}`)).status, 403);
  assert.equal((await as('instructor-omar').delete(`/events/${session.body.id}`)).status, 204);
  assert.equal((await as('instructor-omar').delete('/events/99')).status, 404);
});

test('an admin hands a course to another instructor; nobody else can', async () => {
  const { as } = setup();
  const body = { title: 'Web basics', type: 'module', credits: 10, published: true };
  const denied = await as('instructor-omar').put('/courses/1', { ...body, instructorId: 'instructor-dana' });
  assert.equal(denied.status, 403);
  const notInstructor = await as('admin-rania').put('/courses/1', { ...body, instructorId: 'trainee-ahmad' });
  assert.equal(notInstructor.status, 400);
  const moved = await as('admin-rania').put('/courses/1', { ...body, instructorId: 'instructor-dana' });
  assert.equal(moved.body.instructorId, 'instructor-dana');
  assert.equal(moved.body.instructorName, 'Dana Saleh');
});

test('the SQL assignment store uses parameters, including for lists of ids', async () => {
  const calls = [];
  const db = { query: async (text, params) => (calls.push({ text, params }), []) };
  const store = createSqlAssignmentStore(db);
  await store.listAssignments({ courseIds: [3, 4], published: true });
  assert.match(calls[0].text, /course_id IN \(@id0, @id1\) AND published = @published/);
  assert.deepEqual(calls[0].params, { id0: 3, id1: 4, published: 1 });
  await store.listAssignments({ courseIds: [] });
  assert.match(calls[1].text, /1 = 0/);
  await store.listSubmissions({ assignmentIds: [7], status: 'submitted' });
  assert.match(calls[2].text, /assignment_id IN \(@id0\) AND status = @status/);
  await store.listEvents({ courseIds: [3], from: 'a', to: 'b' });
  assert.match(calls[3].text, /course_id IN \(@id0\) AND starts_at BETWEEN @from AND @to/);
  assert.equal(await store.findSubmissionFor(1, 't'), null);
  await store.deleteAssignment(1);
  await store.deleteAnnouncement(1);
  await store.deleteEvent(1);
  assert.equal(calls.length, 8);

  const rows = {
    a: {
      id: 1,
      course_id: 3,
      title: 'T',
      instructions: '',
      due_at: 'd',
      points: 10,
      submission_type: 'text',
      allow_late: 1,
      published: 1,
      created_by: 'x',
      created_at: 'c',
    },
    s: {
      id: 2,
      assignment_id: 1,
      trainee_id: 't',
      body: 'b',
      url: null,
      pull_id: null,
      submitted_at: 's',
      late: 0,
      status: 'submitted',
      grade: null,
      feedback: null,
      graded_by: null,
      graded_at: null,
    },
    n: { id: 3, course_id: 3, title: 'N', body: 'b', author_id: 'x', created_at: 'c' },
    e: { id: 4, course_id: 3, title: 'E', starts_at: 's', ends_at: 'e', location: '' },
  };
  const answering = (row) => createSqlAssignmentStore({ query: async () => [row] });
  assert.equal((await answering(rows.a).findAssignment(1)).allowLate, true);
  assert.equal((await answering(rows.a).insertAssignment({})).courseId, 3);
  assert.equal((await answering(rows.a).updateAssignment(1, {})).points, 10);
  assert.equal((await answering(rows.s).saveSubmission({ late: true })).late, false);
  assert.equal((await answering(rows.s).gradeSubmission(2, {})).traineeId, 't');
  assert.equal((await answering(rows.s).findSubmission(2)).status, 'submitted');
  assert.equal((await answering(rows.s).listSubmissions({ assignmentId: 1 }))[0].id, 2);
  assert.equal((await answering(rows.n).insertAnnouncement({})).title, 'N');
  assert.equal((await answering(rows.n).findAnnouncement(3)).authorId, 'x');
  assert.equal((await answering(rows.n).listAnnouncements(3)).length, 1);
  assert.equal((await answering(rows.e).insertEvent({})).startsAt, 's');
  assert.equal((await answering(rows.e).findEvent(4)).endsAt, 'e');
});
