import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { bearer } from './helpers.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createMemoryCourseRepository } from '../src/courses/courseRepository.memory.js';
import { createMemoryContentStore } from '../src/content/contentStore.memory.js';
import { createSqlContentStore } from '../src/content/contentStore.sql.js';

const course = (title, published = true) => ({
  title,
  description: '',
  type: 'module',
  credits: 10,
  passMark: 60,
  instructorId: 'instructor-omar',
  published,
});

function setup() {
  const courses = createMemoryCourseRepository([course('Web basics'), course('Draft', false)]);
  const content = createMemoryContentStore([
    {
      courseId: 1,
      title: 'How the web works',
      items: [
        { kind: 'page', title: 'From address to page', body: '## DNS', minutes: 10 },
        { kind: 'link', title: 'MDN', body: 'Read it', url: 'https://developer.mozilla.org', minutes: 15 },
      ],
    },
    {
      courseId: 1,
      title: 'HTML',
      items: [{ kind: 'exercise', title: 'A page', body: 'Build it', minutes: 60 }],
    },
    { courseId: 2, title: 'Draft module', items: [{ kind: 'page', title: 'Secret', body: 'x' }] },
  ]);
  const app = createApp(loadConfig({}), { log: () => {}, repos: { courses, content } });
  const as = (user) => ({
    get: (url) => request(app).get(url).set('Authorization', bearer(user)),
    post: (url, body = {}) => request(app).post(url).set('Authorization', bearer(user)).send(body),
    put: (url, body) => request(app).put(url).set('Authorization', bearer(user)).send(body),
    delete: (url) => request(app).delete(url).set('Authorization', bearer(user)),
  });
  return { app, as };
}

test('visitors see the outline of a published course, without bodies or links', async () => {
  const { app } = setup();
  const res = await request(app).get('/courses/1/content');
  assert.equal(res.status, 200);
  assert.equal(res.body.modules.length, 2);
  assert.equal(res.body.minutes, 85);
  const first = res.body.modules[0].items[0];
  assert.equal(first.title, 'From address to page');
  assert.equal(first.body, null);
  assert.equal(res.body.modules[0].items[1].url, null);
  assert.equal(res.body.canEnrol, false);
  assert.equal((await request(app).get('/courses/2/content')).status, 404);
});

test('a trainee enrols, sees everything, ticks items off and can drop the course', async () => {
  const { as } = setup();
  const before = (await as('trainee-mariam').get('/courses/1/content')).body;
  assert.equal(before.canEnrol, true);

  const enrolled = await as('trainee-mariam').post('/courses/1/enrolment');
  assert.equal(enrolled.status, 201);
  assert.equal(enrolled.body.enrolled, true);
  assert.equal(enrolled.body.modules[0].items[0].body, '## DNS');
  assert.equal(enrolled.body.modules[0].items[1].url, 'https://developer.mozilla.org');
  assert.deepEqual(enrolled.body.progress, { done: 0, total: 3, percent: 0 });

  const ticked = await as('trainee-mariam').put('/courses/1/items/1/progress', { done: true });
  assert.deepEqual(ticked.body.progress, { done: 1, total: 3, percent: 33 });
  const mine = (await as('trainee-mariam').get('/my/courses')).body.items;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].course.title, 'Web basics');
  assert.equal(mine[0].progress.percent, 33);

  const unticked = await as('trainee-mariam').put('/courses/1/items/1/progress', { done: false });
  assert.equal(unticked.body.progress.done, 0);

  assert.equal((await as('trainee-mariam').delete('/courses/1/enrolment')).status, 204);
  assert.equal((await as('trainee-mariam').get('/my/courses')).body.items.length, 0);
  // Dropping a course you never took is harmless.
  assert.equal((await as('trainee-ahmad').delete('/courses/1/enrolment')).status, 204);
});

test('progress needs an enrolment and an item of the same course', async () => {
  const { as } = setup();
  assert.equal((await as('trainee-ahmad').put('/courses/1/items/1/progress', { done: true })).status, 403);
  await as('trainee-ahmad').post('/courses/1/enrolment');
  assert.equal((await as('trainee-ahmad').put('/courses/1/items/4/progress', { done: true })).status, 404);
  assert.equal((await as('trainee-ahmad').put('/courses/1/items/99/progress', { done: true })).status, 404);
  assert.equal((await as('trainee-ahmad').put('/courses/1/items/1/progress', { done: 'yes' })).status, 400);
});

test('only trainees enrol, and only in published courses', async () => {
  const { as } = setup();
  assert.equal((await as('instructor-dana').post('/courses/1/enrolment')).status, 403);
  assert.equal((await as('company-zaytoun').get('/my/courses')).status, 403);
  assert.equal((await as('trainee-ahmad').post('/courses/2/enrolment')).status, 404);
});

test('staff see the full content and the roster with progress; others do not', async () => {
  const { as } = setup();
  await as('trainee-ahmad').post('/courses/1/enrolment');
  await as('trainee-ahmad').put('/courses/1/items/1/progress', { done: true });
  await as('trainee-yousef').post('/courses/1/enrolment');

  const outline = (await as('instructor-omar').get('/courses/1/content')).body;
  assert.equal(outline.fullAccess, true);
  assert.equal(outline.progress, null);
  assert.equal((await as('instructor-omar').get('/courses/2/content')).status, 200);

  const roster = (await as('instructor-omar').get('/courses/1/roster')).body.items;
  assert.deepEqual(
    roster.map((r) => [r.name, r.progress.done]),
    [
      ['Ahmad Nasser', 1],
      ['Yousef Hamdan', 0],
    ],
  );
  assert.equal((await as('instructor-dana').get('/courses/1/roster')).status, 403);
  assert.equal((await as('admin-rania').get('/courses/1/roster')).status, 200);
  // A real instructor would not see demo trainees.
  const realAdmin = bearer('admin-rania', { claims: { sub: 'u-real', demo: false } });
  const { app } = setup();
  assert.equal(
    (await request(app).get('/courses/1/roster').set('Authorization', realAdmin)).body.items.length,
    0,
  );
});

test('the SQL content store builds the outline and upserts enrolments with parameters', async () => {
  const calls = [];
  const answers = [
    [{ id: 1, position: 1, title: 'M1', summary: '' }],
    [{ id: 5, module_id: 1, position: 1, kind: 'page', title: 'P', body: 'b', url: null, minutes: 10 }],
  ];
  const db = { query: async (text, params) => (calls.push({ text, params }), answers.shift() ?? []) };
  const store = createSqlContentStore(db);
  const modules = await store.listModules(3);
  assert.equal(modules[0].items[0].title, 'P');
  assert.deepEqual(calls[0].params, { courseId: 3 });

  await store.setEnrolment(3, 't', 'active');
  assert.match(calls.at(-1).text, /MERGE enrolments/);
  await store.listEnrolments({ traineeId: 't', status: 'active' });
  assert.match(calls.at(-1).text, /trainee_id = @traineeId AND status = @status/);
  await store.setCompleted(5, 't', true);
  assert.match(calls.at(-1).text, /INSERT INTO item_progress/);
  await store.setCompleted(5, 't', false);
  assert.match(calls.at(-1).text, /DELETE FROM item_progress/);
  assert.equal(await store.findItem(9), null);
  assert.equal(await store.getEnrolment(3, 't'), null);
  assert.deepEqual(await store.listCompleted(3, 't'), []);

  const counting = createSqlContentStore({ query: async () => [{ n: 7 }] });
  assert.equal(await counting.countItems(3), 7);
  const enrolment = createSqlContentStore({
    query: async () => [
      {
        course_id: 3,
        trainee_id: 't',
        status: 'active',
        enrolled_at: 'x',
        id: 5,
        module_id: 1,
        position: 1,
        kind: 'page',
        title: 'P',
        body: '',
        url: null,
        minutes: 5,
      },
    ],
  });
  assert.equal((await enrolment.getEnrolment(3, 't')).status, 'active');
  assert.equal((await enrolment.findItem(5)).courseId, 3);
});
