// Access tokens for the demo users, signed with the same secret the app under
// test uses (loadConfig's local development default).
import { signToken } from '../src/http/token.js';
import { loadConfig } from '../src/config.js';
// The same demo people as the learning service's migration 008.
const DEMO_USERS = [
  { id: 'admin-rania', name: 'Rania Haddad', role: 'admin' },
  { id: 'instructor-omar', name: 'Omar Khalil', role: 'instructor' },
  { id: 'trainee-yousef', name: 'Yousef Hamdan', role: 'trainee' },
  { id: 'trainee-mariam', name: 'Mariam Odeh', role: 'trainee' },
  { id: 'trainee-ahmad', name: 'Ahmad Nasser', role: 'trainee' },
  { id: 'company-zaytoun', name: 'Hiba Mansour', role: 'company', company: 'Zaytoun Bakery' },
  { id: 'company-petra', name: 'Faris Tal', role: 'company', company: 'Petra Trails' },
];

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
