import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { errorHandler } from '../src/http/errors.js';
import { bearer } from './helpers.js';

const config = loadConfig({});
const quiet = { log: () => {} };

test('a forged, malformed or expired token is rejected with 401 and a code', async () => {
  const app = createApp(config, quiet);
  const forged = await request(app)
    .get('/courses')
    .set('Authorization', bearer('admin-rania', { secret: 'other' }));
  assert.equal(forged.status, 401);
  assert.equal(forged.body.code, 'invalid_token');
  const malformed = await request(app).get('/courses').set('Authorization', 'Basic abc');
  assert.equal(malformed.body.code, 'invalid_token');
  const old = bearer('admin-rania', { now: () => Date.now() - 3600_000 });
  const expired = await request(app).get('/courses').set('Authorization', old);
  assert.equal(expired.status, 401);
  assert.equal(expired.body.code, 'token_expired');
});

test('the request log shows the full path without the query string', async () => {
  const lines = [];
  await request(createApp(config, { log: (l) => lines.push(l) })).get('/courses/5?secret=1');
  assert.equal(JSON.parse(lines[0]).path, '/courses/5');
});

test('lists the demo users for the landing page', async () => {
  const res = await request(createApp(config, quiet)).get('/demo-users');
  assert.ok(res.body.items.some((u) => u.roles.includes('admin')));
});

test('/auth/me returns the signed-in user and needs a token', async () => {
  const app = createApp(config, quiet);
  const res = await request(app).get('/auth/me').set('Authorization', bearer('trainee-yousef'));
  assert.equal(res.body.name, 'Yousef Hamdan');
  const anon = await request(app).get('/auth/me');
  assert.equal(anon.status, 401);
  assert.equal(anon.body.code, 'not_signed_in');
});

test('unknown routes return a JSON 404', async () => {
  const res = await request(createApp(config, quiet)).get('/nope');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'Not found' });
});

test('malformed JSON returns 400, not a stack trace', async () => {
  const res = await request(createApp(config, quiet))
    .post('/courses')
    .set('Authorization', bearer('admin-rania'))
    .set('Content-Type', 'application/json')
    .send('{bad json');
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'The request body is not valid JSON');
});

test('unexpected errors return a generic 500 and are logged without the body', () => {
  const lines = [];
  let status;
  let body;
  const res = {
    status(s) {
      status = s;
      return this;
    },
    json(b) {
      body = b;
    },
  };
  errorHandler((l) => lines.push(l))(new Error('db exploded'), { method: 'GET', path: '/x' }, res);
  assert.equal(status, 500);
  assert.doesNotMatch(body.error, /exploded/);
  assert.match(lines[0], /db exploded/);
});

test('/health/db reports a missing, healthy or unreachable database', async () => {
  const none = await request(createApp(config, quiet)).get('/health/db');
  assert.deepEqual(none.body, { database: 'not configured' });

  const ok = await request(createApp(config, { ...quiet, db: { ping: async () => {} } })).get('/health/db');
  assert.equal(ok.status, 200);

  const down = { ping: async () => Promise.reject(new Error('paused')) };
  const bad = await request(createApp(config, { ...quiet, db: down })).get('/health/db');
  assert.equal(bad.status, 503);
  assert.deepEqual(bad.body, { database: 'unreachable' });
});

test('config reads DATABASE_URL and treats an empty one as unset', () => {
  assert.equal(loadConfig({ DATABASE_URL: 'mssql://x' }).databaseUrl, 'mssql://x');
  assert.equal(loadConfig({ DATABASE_URL: '' }).databaseUrl, undefined);
});

test('production refuses to start without a token secret', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'mssql://x' }), /AUTH_TOKEN_SECRET/);
  assert.equal(loadConfig({ AUTH_TOKEN_SECRET: 's3cret' }).tokenSecret, 's3cret');
  assert.equal(loadConfig({ DEMO_LOGINS: 'off' }).demoLogins, false);
});
