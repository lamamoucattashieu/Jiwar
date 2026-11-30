// Access tokens for the demo users, signed with the same secret the app under
// test uses (loadConfig's local development default).
import { signToken } from '../src/http/token.js';
import { loadConfig } from '../src/config.js';
import { DEMO_USERS } from '../src/identity/demoUsers.js';

export const TEST_SECRET = loadConfig({}).tokenSecret;

export function tokenFor(userId, { secret = TEST_SECRET, ttlSeconds = 900, now, claims = {} } = {}) {
  const u = DEMO_USERS.find((d) => d.id === userId) ?? { id: userId, name: userId, role: 'trainee' };
  return signToken(
    {
      typ: 'access',
      sub: u.id,
      role: u.role,
      name: u.name,
      company: u.company ?? null,
      demo: true,
      ...claims,
    },
    secret,
    { ttlSeconds, now },
  );
}

export const bearer = (userId, options) => `Bearer ${tokenFor(userId, options)}`;
