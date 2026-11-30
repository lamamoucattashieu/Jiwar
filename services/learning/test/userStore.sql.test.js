// Checks the SQL user store's queries and row mapping with a fake executor.
// The real SQL Server is exercised by docker compose and the deployed smoke test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSqlUserStore } from '../src/identity/userStore.sql.js';

const userRow = {
  id: 'u-1',
  email: 'lina@example.com',
  name: 'Lina',
  role: 'company',
  company: 'Lina Sweets',
  password_hash: 'scrypt$x',
  status: 'pending',
  is_demo: 0,
  failed_logins: 2,
  locked_until: null,
  last_login_at: null,
  created_at: 't',
};

function fakeDb(rows = []) {
  const calls = [];
  return { calls, query: async (text, params) => (calls.push({ text, params }), rows) };
}

test('maps user rows and finds them with parameters only', async () => {
  const db = fakeDb([userRow]);
  const store = createSqlUserStore(db);
  const u = await store.findUserByEmail('lina@example.com');
  assert.equal(u.passwordHash, 'scrypt$x');
  assert.equal(u.isDemo, false);
  assert.equal(u.failedLogins, 2);
  assert.match(db.calls[0].text, /WHERE email = @value/);
  assert.deepEqual(db.calls[0].params, { value: 'lina@example.com' });
  assert.equal(await createSqlUserStore(fakeDb()).findUserById('x'), undefined);
});

test('inserts, updates only known columns and lists with filters', async () => {
  const db = fakeDb([userRow]);
  const store = createSqlUserStore(db);
  await store.insertUser({
    id: 'u-1',
    email: 'e',
    name: 'n',
    role: 'trainee',
    company: null,
    passwordHash: 'h',
    status: 'active',
    isDemo: true,
  });
  assert.equal(db.calls[0].params.isDemo, 1);
  await store.updateUser('u-1', { status: 'active', failedLogins: 0 });
  assert.match(db.calls[2].text, /SET status = @status, failed_logins = @failedLogins WHERE id = @id/);
  await store.listUsers({ role: 'trainee', status: 'active', demo: false });
  const list = db.calls.at(-1);
  assert.match(list.text, /role = @role AND status = @status AND is_demo = @demo/);
  assert.equal(list.params.demo, 0);
  await store.listUsers({});
  assert.doesNotMatch(db.calls.at(-1).text, /WHERE/);
});

test('refresh tokens, one-time links and the audit log', async () => {
  const db = fakeDb([{ user_id: 'u-1', token_hash: 'h', expires_at: 'e', revoked_at: null }]);
  const store = createSqlUserStore(db);
  await store.insertRefreshToken({ userId: 'u-1', tokenHash: 'h', expiresAt: 'e' });
  assert.deepEqual(await store.findRefreshToken('h'), {
    userId: 'u-1',
    tokenHash: 'h',
    expiresAt: 'e',
    revokedAt: null,
  });
  await store.revokeRefreshTokens({ tokenHash: 'h' });
  assert.match(db.calls.at(-1).text, /WHERE token_hash = @value AND revoked_at IS NULL/);
  await store.revokeRefreshTokens({ userId: 'u-1' });
  assert.match(db.calls.at(-1).text, /WHERE user_id = @value/);

  const links = fakeDb([
    { id: 3, kind: 'invite', email: 'e', role: 'admin', user_id: null, expires_at: 'x', used_at: null },
  ]);
  const s2 = createSqlUserStore(links);
  await s2.insertUserToken({
    kind: 'invite',
    tokenHash: 'h',
    email: 'e',
    role: 'admin',
    userId: null,
    createdBy: 'a',
    expiresAt: 'x',
  });
  assert.equal((await s2.findUserToken('h')).kind, 'invite');
  await s2.markUserTokenUsed(3);
  assert.deepEqual(links.calls.at(-1).params, { id: 3 });
  await s2.audit({ actorId: 'a', action: 'login', targetId: 'a', ip: '1.2.3.4' });
  assert.match(links.calls.at(-1).text, /INSERT INTO audit_log/);
  assert.equal(await createSqlUserStore(fakeDb()).findRefreshToken('x'), undefined);
  assert.equal(await createSqlUserStore(fakeDb()).findUserToken('x'), undefined);
});
