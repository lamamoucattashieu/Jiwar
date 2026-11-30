// In-memory adapter for the user store port: tests, and running without DATABASE_URL.
import { demoUserRows } from './demoUsers.js';

export function createMemoryUserStore({ users = demoUserRows() } = {}) {
  const state = { users: new Map(), refresh: new Map(), links: [], audit: [] };
  const now = () => new Date();
  const copy = (v) => (v ? { ...v } : null);
  let nextLinkId = 1;

  for (const u of users) {
    state.users.set(u.id, { failedLogins: 0, lockedUntil: null, lastLoginAt: null, createdAt: now(), ...u });
  }

  return {
    async findUserByEmail(email) {
      return copy([...state.users.values()].find((u) => u.email === email));
    },
    async findUserById(id) {
      return copy(state.users.get(id));
    },
    async insertUser(u) {
      const row = { failedLogins: 0, lockedUntil: null, lastLoginAt: null, createdAt: now(), ...u };
      state.users.set(u.id, row);
      return copy(row);
    },
    async updateUser(id, changes) {
      const row = { ...state.users.get(id), ...changes };
      state.users.set(id, row);
      return copy(row);
    },
    async listUsers({ role, status, demo }) {
      return [...state.users.values()]
        .filter((u) => !role || u.role === role)
        .filter((u) => !status || u.status === status)
        .filter((u) => demo === undefined || u.isDemo === demo)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(copy);
    },

    async insertRefreshToken(t) {
      state.refresh.set(t.tokenHash, { ...t, revokedAt: null });
    },
    async findRefreshToken(hash) {
      return copy(state.refresh.get(hash));
    },
    async revokeRefreshTokens({ tokenHash, userId }) {
      for (const t of state.refresh.values()) {
        if ((tokenHash && t.tokenHash === tokenHash) || (userId && t.userId === userId)) {
          t.revokedAt ??= now();
        }
      }
    },

    async insertUserToken(t) {
      state.links.push({ ...t, id: nextLinkId++, usedAt: null });
    },
    async findUserToken(hash) {
      return copy(state.links.find((t) => t.tokenHash === hash));
    },
    async markUserTokenUsed(id) {
      state.links.find((t) => t.id === id).usedAt = now();
    },

    async audit(entry) {
      state.audit.push({ ...entry, createdAt: now() });
    },
    /** For tests. */
    auditLog: () => state.audit.map(copy),
  };
}
