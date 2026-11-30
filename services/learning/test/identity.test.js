import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createMemoryUserStore } from '../src/identity/userStore.memory.js';
import { createIdentityService, MAX_FAILED_LOGINS } from '../src/identity/identityService.js';
import { hashPassword, verifyPassword } from '../src/identity/passwords.js';
import { createRateLimiter } from '../src/identity/rateLimit.js';
import { verifyToken } from '../src/http/token.js';
import { bearer, TEST_SECRET } from './helpers.js';

const config = loadConfig({});
const PASSWORD = 'olive-tree-42';

function setup() {
  const users = createMemoryUserStore();
  const app = createApp(config, { log: () => {}, repos: { users } });
  return { app, users };
}

const signup = (app, body = {}) =>
  request(app)
    .post('/auth/signup')
    .send({
      role: 'trainee',
      name: 'Lina Saleh',
      email: 'Lina@Example.com',
      password: PASSWORD,
      acceptTerms: true,
      ...body,
    });

test('a trainee signs up and is signed in at once, with a working access token', async () => {
  const { app } = setup();
  const res = await signup(app);
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'lina@example.com');
  assert.equal(res.body.user.role, 'trainee');
  assert.equal(res.body.user.passwordHash, undefined);
  const claims = verifyToken(res.body.accessToken, TEST_SECRET);
  assert.equal(claims.role, 'trainee');
  assert.equal(claims.demo, false);
  const me = await request(app).get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`);
  assert.equal(me.body.name, 'Lina Saleh');
});

test('nobody can sign up as an instructor or admin', async () => {
  const { app } = setup();
  for (const role of ['instructor', 'admin']) {
    assert.equal((await signup(app, { role })).status, 400);
  }
});

test('sign-up checks the password, the terms and duplicate emails', async () => {
  const { app } = setup();
  assert.equal((await signup(app, { password: 'short1' })).status, 400);
  assert.equal((await signup(app, { password: 'onlyletterslong' })).status, 400);
  assert.equal((await signup(app, { acceptTerms: false })).status, 400);
  assert.equal((await signup(app)).status, 201);
  const again = await signup(app, { email: 'lina@example.com' });
  assert.equal(again.status, 409);
});

test('a business signs up as pending, cannot sign in until an admin approves it', async () => {
  const { app } = setup();
  assert.equal((await signup(app, { role: 'company' })).status, 400); // needs the business name
  const res = await signup(app, { role: 'company', company: 'Lina Sweets' });
  assert.equal(res.status, 202);
  assert.equal(res.body.pending, true);
  assert.equal(res.body.accessToken, undefined);

  const login = () =>
    request(app).post('/auth/login').send({ email: 'lina@example.com', password: PASSWORD });
  const blocked = await login();
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error, /waiting for approval/);

  // The demo admin cannot see or approve real accounts.
  const demoList = await request(app)
    .get('/users?status=pending')
    .set('Authorization', bearer('admin-rania'));
  assert.equal(demoList.body.items.length, 0);
  const demoApprove = await request(app)
    .put(`/users/${res.body.user.id}/status`)
    .set('Authorization', bearer('admin-rania'))
    .send({ status: 'active' });
  assert.equal(demoApprove.status, 404);
});

test('a wrong password and an unknown email give the same answer; five wrong ones lock the account', async () => {
  const { app } = setup();
  await signup(app);
  const login = (password, email = 'lina@example.com') =>
    request(app).post('/auth/login').send({ email, password });
  const unknown = await login(PASSWORD, 'nobody@example.com');
  const wrong = await login('wrong-password-1');
  assert.equal(unknown.status, 401);
  assert.deepEqual(unknown.body, wrong.body);
  for (let i = 1; i < MAX_FAILED_LOGINS; i += 1) await login('wrong-password-1');
  const locked = await login(PASSWORD);
  assert.equal(locked.status, 429);
  assert.match(locked.body.error, /locked/);
});

test('a successful login resets the failure count', async () => {
  const { app, users } = setup();
  await signup(app);
  const login = (password) => request(app).post('/auth/login').send({ email: 'lina@example.com', password });
  await login('wrong-password-1');
  const ok = await login(PASSWORD);
  assert.equal(ok.status, 200);
  const stored = await users.findUserByEmail('lina@example.com');
  assert.equal(stored.failedLogins, 0);
  assert.ok(stored.lastLoginAt);
  assert.ok(users.auditLog().some((e) => e.action === 'login'));
});

test('the sign-in rate limit stops guessing from one address', async () => {
  let t = 0;
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => t });
  limiter.hit('1.2.3.4');
  limiter.hit('1.2.3.4');
  assert.throws(() => limiter.hit('1.2.3.4'), /Too many attempts/);
  limiter.hit('5.6.7.8'); // another address is not affected
  t = 61_000;
  limiter.hit('1.2.3.4'); // a new window
});

test('demo accounts sign in without a password; real accounts cannot', async () => {
  const { app } = setup();
  const list = await request(app).get('/demo-users');
  assert.equal(list.body.items.length, 8);
  assert.ok(list.body.items.every((u) => u.isDemo && u.email === null));
  const demo = await request(app).post('/auth/demo').send({ userId: 'instructor-omar' });
  assert.equal(demo.status, 200);
  assert.equal(verifyToken(demo.body.accessToken, TEST_SECRET).demo, true);

  const real = await signup(app);
  const asDemo = await request(app).post('/auth/demo').send({ userId: real.body.user.id });
  assert.equal(asDemo.status, 404);
  // Demo accounts have no password to sign in with.
  const pw = await request(app)
    .post('/auth/login')
    .send({ email: 'admin-rania@demo.jiwar.app', password: 'x' });
  assert.equal(pw.status, 401);
});

test('demo logins can be switched off', async () => {
  const off = createApp(loadConfig({ DEMO_LOGINS: 'off' }), { log: () => {} });
  assert.deepEqual((await request(off).get('/demo-users')).body.items, []);
  assert.equal((await request(off).post('/auth/demo').send({ userId: 'admin-rania' })).status, 404);
});

test('refresh tokens rotate, and reusing an old one signs the user out everywhere', async () => {
  const { app } = setup();
  const first = (await signup(app)).body;
  const second = await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken });
  assert.equal(second.status, 200);
  assert.notEqual(second.body.refreshToken, first.refreshToken);

  const reused = await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken });
  assert.equal(reused.status, 401);
  // The newer token was revoked as well.
  const after = await request(app).post('/auth/refresh').send({ refreshToken: second.body.refreshToken });
  assert.equal(after.status, 401);
  const unknown = await request(app)
    .post('/auth/refresh')
    .send({ refreshToken: 'x'.repeat(43) });
  assert.equal(unknown.status, 401);
});

test('refresh tokens expire, and logout revokes one', async () => {
  let t = Date.now();
  const store = createMemoryUserStore();
  const svc = createIdentityService({ store, tokenSecret: TEST_SECRET, now: () => t });
  const s = await svc.demoLogin({ userId: 'trainee-ahmad' });
  t += 31 * 24 * 3600 * 1000;
  await assert.rejects(svc.refresh({ refreshToken: s.refreshToken }), /expired/);

  const s2 = await svc.demoLogin({ userId: 'trainee-ahmad' });
  await svc.logout({ refreshToken: s2.refreshToken });
  await assert.rejects(svc.refresh({ refreshToken: s2.refreshToken }), /Sign in again/);
});

test('changing the password needs the current one and signs out other sessions', async () => {
  const { app } = setup();
  const s = (await signup(app)).body;
  const auth = { Authorization: `Bearer ${s.accessToken}` };
  const wrong = await request(app)
    .put('/auth/password')
    .set(auth)
    .send({ currentPassword: 'nope', newPassword: 'new-olive-77' });
  assert.equal(wrong.status, 400);
  const ok = await request(app)
    .put('/auth/password')
    .set(auth)
    .send({ currentPassword: PASSWORD, newPassword: 'new-olive-77' });
  assert.equal(ok.status, 204);
  assert.equal((await request(app).post('/auth/refresh').send({ refreshToken: s.refreshToken })).status, 401);
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'lina@example.com', password: 'new-olive-77' });
  assert.equal(login.status, 200);
  const demo = await request(app)
    .put('/auth/password')
    .set('Authorization', bearer('trainee-ahmad'))
    .send({ currentPassword: 'x', newPassword: 'new-olive-77' });
  assert.equal(demo.status, 403);
});

// The first real admin is created with the invitation script; here we add one directly.
async function realAdmin(users) {
  await users.insertUser({
    id: 'u-admin',
    email: 'admin@jiwar.app',
    name: 'Real Admin',
    role: 'admin',
    passwordHash: await hashPassword(PASSWORD),
    status: 'active',
    isDemo: false,
  });
}

async function signInAs(app, email) {
  const res = await request(app).post('/auth/login').send({ email, password: PASSWORD });
  return { Authorization: `Bearer ${res.body.accessToken}` };
}

test('an admin approves a business, which can then sign in', async () => {
  const { app, users } = setup();
  await realAdmin(users);
  const company = (await signup(app, { role: 'company', company: 'Lina Sweets' })).body.user;
  const admin = await signInAs(app, 'admin@jiwar.app');

  const pending = await request(app).get('/users?status=pending').set(admin);
  assert.deepEqual(
    pending.body.items.map((u) => u.company),
    ['Lina Sweets'],
  );
  const approved = await request(app)
    .put(`/users/${company.id}/status`)
    .set(admin)
    .send({ status: 'active' });
  assert.equal(approved.body.status, 'active');
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'lina@example.com', password: PASSWORD });
  assert.equal(login.status, 200);
  assert.equal(verifyToken(login.body.accessToken, TEST_SECRET).company, 'Lina Sweets');

  // Non-admins cannot manage users, and an admin cannot suspend themselves.
  assert.equal((await request(app).get('/users').set('Authorization', bearer('trainee-ahmad'))).status, 403);
  const self = await request(app).put('/users/u-admin/status').set(admin).send({ status: 'suspended' });
  assert.equal(self.status, 400);
});

test('a suspended user is signed out and cannot sign in', async () => {
  const { app, users } = setup();
  await realAdmin(users);
  const s = (await signup(app)).body;
  const admin = await signInAs(app, 'admin@jiwar.app');
  await request(app).put(`/users/${s.user.id}/status`).set(admin).send({ status: 'suspended' });
  assert.equal((await request(app).post('/auth/refresh').send({ refreshToken: s.refreshToken })).status, 401);
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'lina@example.com', password: PASSWORD });
  assert.equal(login.status, 403);
  assert.match(login.body.error, /suspended/);
});

test('instructors join through a single-use invitation from a real admin', async () => {
  const { app, users } = setup();
  await realAdmin(users);
  const admin = await signInAs(app, 'admin@jiwar.app');
  const demoInvite = await request(app)
    .post('/users/invitations')
    .set('Authorization', bearer('admin-rania'))
    .send({ email: 'sami@example.com', role: 'instructor' });
  assert.equal(demoInvite.status, 403);

  const invite = await request(app)
    .post('/users/invitations')
    .set(admin)
    .send({ email: 'Sami@Example.com', role: 'instructor' });
  assert.equal(invite.status, 201);
  const info = await request(app).get(`/auth/invitations/${invite.body.token}`);
  assert.deepEqual(info.body, { email: 'sami@example.com', role: 'instructor' });

  const accepted = await request(app)
    .post('/auth/accept-invite')
    .send({ token: invite.body.token, name: 'Sami Haddad', password: PASSWORD });
  assert.equal(accepted.status, 201);
  assert.equal(accepted.body.user.role, 'instructor');
  const again = await request(app)
    .post('/auth/accept-invite')
    .send({ token: invite.body.token, name: 'Sami Haddad', password: PASSWORD });
  assert.equal(again.status, 400);
  const taken = await request(app)
    .post('/users/invitations')
    .set(admin)
    .send({ email: 'sami@example.com', role: 'admin' });
  assert.equal(taken.status, 409);
});

test('invitations expire after a week', async () => {
  let t = Date.now();
  const store = createMemoryUserStore();
  await realAdmin(store);
  const svc = createIdentityService({ store, tokenSecret: TEST_SECRET, now: () => t });
  const admin = { id: 'u-admin', roles: ['admin'], isDemo: false };
  const { token } = await svc.invite(admin, { email: 'late@example.com', role: 'instructor' });
  t += 8 * 24 * 3600 * 1000;
  await assert.rejects(svc.invitation(token), /not valid any more/);
});

test('an admin reset link sets a new password once and unlocks the account', async () => {
  const { app, users } = setup();
  await realAdmin(users);
  const s = (await signup(app)).body;
  const admin = await signInAs(app, 'admin@jiwar.app');
  await users.updateUser(s.user.id, { lockedUntil: new Date(Date.now() + 600_000) });

  const link = await request(app).post(`/users/${s.user.id}/reset-link`).set(admin);
  assert.equal(link.status, 201);
  const reset = () =>
    request(app).post('/auth/reset-password').send({ token: link.body.token, password: 'fresh-olive-99' });
  assert.equal((await reset()).status, 204);
  assert.equal((await reset()).status, 400);
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'lina@example.com', password: 'fresh-olive-99' });
  assert.equal(login.status, 200);
  // An invitation token cannot be used as a reset token, and demo accounts get no reset links.
  const invite = await request(app)
    .post('/users/invitations')
    .set(admin)
    .send({ email: 'x@example.com', role: 'admin' });
  const wrongKind = await request(app)
    .post('/auth/reset-password')
    .send({ token: invite.body.token, password: 'fresh-olive-99' });
  assert.equal(wrongKind.status, 400);
});

test('passwords are hashed with a salt and verified in constant time', async () => {
  const a = await hashPassword(PASSWORD);
  const b = await hashPassword(PASSWORD);
  assert.notEqual(a, b);
  assert.match(a, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword(PASSWORD, a), true);
  assert.equal(await verifyPassword('olive-tree-43', a), false);
  assert.equal(await verifyPassword(PASSWORD, null), false);
});

test('the directory lists active trainees of one kind for the other modules', async () => {
  const store = createMemoryUserStore();
  const svc = createIdentityService({ store, tokenSecret: TEST_SECRET });
  const demo = await svc.directory.listTrainees({ demo: true });
  assert.deepEqual(
    demo.map((u) => u.id),
    ['trainee-ahmad', 'trainee-mariam', 'trainee-yousef'],
  );
  assert.deepEqual(await svc.directory.listTrainees({ demo: false }), []);
  assert.equal((await svc.directory.findById('trainee-ahmad')).name, 'Ahmad Nasser');
  assert.equal(await svc.directory.findById('nobody'), null);
});

test('/people lists names and roles of the same kind only, never emails', async () => {
  const { app } = setup();
  const s = (await signup(app)).body;
  const demo = (await request(app).get('/people').set('Authorization', bearer('trainee-ahmad'))).body.items;
  assert.equal(demo.length, 8);
  assert.ok(demo.every((p) => p.email === undefined));
  const real = (await request(app).get('/people').set('Authorization', `Bearer ${s.accessToken}`)).body.items;
  assert.deepEqual(
    real.map((p) => p.name),
    ['Lina Saleh'],
  );
  assert.equal((await request(app).get('/people')).status, 401);
});
