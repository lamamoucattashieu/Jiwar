import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { bearer } from './helpers.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { errorHandler, forbidden, HttpError } from '../src/http/errors.js';
import { hasRole } from '../src/http/auth.js';

const config = loadConfig({});
const quiet = { log: () => {} };

test('a token from the learning service is accepted; a missing, forged or expired one is not', async () => {
  const app = createApp(config, quiet);
  const ok = await request(app).get('/projects').set('Authorization', bearer('company-zaytoun'));
  assert.equal(ok.status, 200);
  const anon = await request(app).get('/projects');
  assert.equal(anon.status, 401);
  assert.equal(anon.body.code, 'not_signed_in');
  const forged = await request(app)
    .get('/projects')
    .set('Authorization', bearer('admin-rania', { secret: 'x' }));
  assert.equal(forged.body.code, 'invalid_token');
  const old = bearer('admin-rania', { now: () => Date.now() - 3600_000 });
  assert.equal((await request(app).get('/projects').set('Authorization', old)).body.code, 'token_expired');
});

test('production refuses to start without a token secret', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'mssql://x' }), /AUTH_TOKEN_SECRET/);
  assert.equal(loadConfig({ AUTH_TOKEN_SECRET: 's' }).tokenSecret, 's');
});

test('unknown routes return a JSON 404', async () => {
  const res = await request(createApp(config, quiet)).get('/nope');
  assert.equal(res.status, 404);
});

test('malformed JSON returns 400', async () => {
  const res = await request(createApp(config, quiet))
    .post('/projects')
    .set('Content-Type', 'application/json')
    .send('{bad');
  assert.equal(res.status, 400);
});

test('error handler: deliberate errors keep their status, others become a generic 500', () => {
  const sent = [];
  const res = {
    status(s) {
      sent.push(s);
      return this;
    },
    json(b) {
      sent.push(b);
    },
  };
  const lines = [];
  const handle = errorHandler((l) => lines.push(l));
  handle(forbidden(), { method: 'GET', path: '/x' }, res);
  handle(new HttpError(422, 'nope', [{ field: 'a' }]), { method: 'GET', path: '/x' }, res);
  handle(new Error('secret detail'), { method: 'GET', path: '/x' }, res);
  assert.deepEqual(sent.slice(0, 4), [
    403,
    { error: 'You do not have permission to do this' },
    422,
    { error: 'nope', details: [{ field: 'a' }] },
  ]);
  assert.equal(sent[4], 500);
  assert.doesNotMatch(sent[5].error, /secret/);
  assert.equal(lines.length, 1);
});

test('hasRole is false for anonymous visitors', () => {
  assert.equal(hasRole(null, 'admin'), false);
});

test('/health/db reports a missing, healthy or unreachable database', async () => {
  assert.equal((await request(createApp(config, quiet)).get('/health/db')).body.database, 'not configured');
  const ok = { ping: async () => {} };
  assert.equal((await request(createApp(config, { ...quiet, db: ok })).get('/health/db')).status, 200);
  const down = { ping: async () => Promise.reject(new Error('paused')) };
  assert.equal((await request(createApp(config, { ...quiet, db: down })).get('/health/db')).status, 503);
});

test('config reads DATABASE_URL', () => {
  assert.equal(loadConfig({ DATABASE_URL: 'mssql://x' }).databaseUrl, 'mssql://x');
});
