// Accounts and sessions (ADR-4). Rules only: the user store is a port, so the
// same rules run against SQL Server and in memory.
//
// - Trainees and businesses sign up themselves; a business waits for an admin's
//   approval. Instructors and admins only join through an admin's invitation,
//   so nobody can give themselves a higher role.
// - Passwords are hashed with scrypt. Five wrong passwords lock the account for
//   15 minutes, and sign-in and sign-up are rate limited per IP address.
// - A session is a short-lived access token (15 minutes) plus a refresh token
//   (30 days, stored only as a hash). Each refresh replaces the refresh token;
//   reusing an old one signs that user out everywhere, as it suggests theft.
// - Demo accounts (is_demo) sign in from the landing page without a password,
//   and demo and real users never see each other.
// - There is no email service in our Azure allowance, so invitations and
//   password resets are one-time links an admin creates and passes on.
import { randomBytes } from 'node:crypto';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../http/errors.js';
import { signToken } from '../http/token.js';
import { parse } from '../http/validate.js';
import { createRateLimiter } from './rateLimit.js';
import { hashPassword, newSecretToken, sha256, verifyPassword } from './passwords.js';
import {
  acceptInviteInput,
  changePasswordInput,
  demoLoginInput,
  inviteInput,
  listUsersQuery,
  loginInput,
  refreshInput,
  resetPasswordInput,
  signupInput,
  statusInput,
  tokenParam,
  userIdParam,
} from './identitySchema.js';

export const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;
const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;
const RESET_TTL_MS = 24 * 3600 * 1000;
export const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;

const unauthorized = (message) => new HttpError(401, message);
const WRONG_LOGIN = 'Email or password is wrong';

/** What the API ever returns about a user: never the hash or the lockout counters. */
export const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.isDemo ? null : u.email,
  role: u.role,
  roles: [u.role],
  company: u.company ?? null,
  status: u.status,
  isDemo: Boolean(u.isDemo),
  createdAt: u.createdAt ?? null,
  lastLoginAt: u.lastLoginAt ?? null,
});

export function createIdentityService({
  store,
  tokenSecret,
  demoLogins = true,
  now = Date.now,
  loginLimiter = createRateLimiter({ limit: 20, windowMs: 15 * 60 * 1000, now }),
  signupLimiter = createRateLimiter({ limit: 10, windowMs: 60 * 60 * 1000, now }),
}) {
  const date = (offsetMs = 0) => new Date(now() + offsetMs);

  async function session(user) {
    const accessToken = signToken(
      {
        typ: 'access',
        sub: user.id,
        role: user.role,
        name: user.name,
        company: user.company ?? null,
        demo: Boolean(user.isDemo),
      },
      tokenSecret,
      { ttlSeconds: ACCESS_TTL_SECONDS, now },
    );
    const refreshToken = newSecretToken();
    await store.insertRefreshToken({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: date(REFRESH_TTL_MS),
    });
    return { accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS, user: publicUser(user) };
  }

  function requireActive(user) {
    if (user.status === 'pending') {
      throw forbidden('Your business account is waiting for approval by the Jiwar team.');
    }
    if (user.status === 'suspended') throw forbidden('This account is suspended. Contact the Jiwar team.');
  }

  async function validLinkToken(rawToken, kind) {
    const token = await store.findUserToken(sha256(parse(tokenParam, rawToken)));
    if (!token || token.kind !== kind || token.usedAt || token.expiresAt <= date()) {
      throw badRequest('This link is not valid any more. Ask the Jiwar team for a new one.');
    }
    return token;
  }

  // An admin only manages users of their own kind: real admins real users, the demo admin demo users.
  async function loadManagedUser(admin, rawId) {
    const user = await store.findUserById(parse(userIdParam, rawId));
    if (!user || user.isDemo !== Boolean(admin.isDemo)) throw notFound('User not found');
    return user;
  }

  return {
    async signup(body, ip) {
      signupLimiter.hit(ip);
      const input = parse(signupInput, body);
      if (await store.findUserByEmail(input.email)) {
        throw conflict('An account with this email already exists. Sign in instead.');
      }
      const user = await store.insertUser({
        id: `u-${randomBytes(9).toString('base64url')}`,
        email: input.email,
        name: input.name,
        role: input.role,
        company: input.role === 'company' ? input.company : null,
        passwordHash: await hashPassword(input.password),
        status: input.role === 'company' ? 'pending' : 'active',
        isDemo: false,
      });
      await store.audit({ actorId: user.id, action: 'signup', targetId: user.id, ip });
      // Businesses wait for approval; trainees can start straight away.
      if (user.status === 'pending') return { pending: true, user: publicUser(user) };
      return session(user);
    },

    async login(body, ip) {
      loginLimiter.hit(ip);
      const { email, password } = parse(loginInput, body);
      const user = await store.findUserByEmail(email);
      if (!user || !user.passwordHash) throw unauthorized(WRONG_LOGIN);
      if (user.lockedUntil && user.lockedUntil > date()) {
        throw new HttpError(429, 'Too many wrong passwords. This account is locked for 15 minutes.');
      }
      if (!(await verifyPassword(password, user.passwordHash))) {
        const failedLogins = (user.failedLogins ?? 0) + 1;
        const locked = failedLogins >= MAX_FAILED_LOGINS;
        await store.updateUser(user.id, {
          failedLogins: locked ? 0 : failedLogins,
          lockedUntil: locked ? date(LOCK_MS) : null,
        });
        if (locked) await store.audit({ actorId: null, action: 'locked', targetId: user.id, ip });
        throw unauthorized(WRONG_LOGIN);
      }
      requireActive(user);
      const updated = await store.updateUser(user.id, {
        failedLogins: 0,
        lockedUntil: null,
        lastLoginAt: date(),
      });
      await store.audit({ actorId: user.id, action: 'login', targetId: user.id, ip });
      return session(updated);
    },

    /** The landing page's "Try a demo" cards. */
    async demoUsers() {
      if (!demoLogins) return [];
      return (await store.listUsers({ demo: true })).map(publicUser);
    },

    async demoLogin(body) {
      if (!demoLogins) throw notFound('Demo accounts are switched off');
      const { userId } = parse(demoLoginInput, body);
      const user = await store.findUserById(userId);
      if (!user || !user.isDemo) throw notFound('Demo account not found');
      return session(user);
    },

    async refresh(body) {
      const { refreshToken } = parse(refreshInput, body);
      const hash = sha256(refreshToken);
      const stored = await store.findRefreshToken(hash);
      if (!stored) throw unauthorized('Sign in again');
      if (stored.revokedAt) {
        // A refresh token that was already used: treat it as stolen.
        await store.revokeRefreshTokens({ userId: stored.userId });
        throw unauthorized('Sign in again');
      }
      if (stored.expiresAt <= date()) throw unauthorized('Your session has expired. Sign in again.');
      const user = await store.findUserById(stored.userId);
      if (!user) throw unauthorized('Sign in again');
      requireActive(user);
      await store.revokeRefreshTokens({ tokenHash: hash });
      return session(user);
    },

    async logout(body) {
      const { refreshToken } = parse(refreshInput, body);
      await store.revokeRefreshTokens({ tokenHash: sha256(refreshToken) });
    },

    async me(user) {
      const found = await store.findUserById(user.id);
      if (!found) throw unauthorized('Sign in again');
      return publicUser(found);
    },

    async changePassword(user, body, ip) {
      if (user.isDemo) throw forbidden('Demo accounts have no password');
      const input = parse(changePasswordInput, body);
      const found = await store.findUserById(user.id);
      if (!(await verifyPassword(input.currentPassword, found.passwordHash))) {
        throw badRequest('The current password is wrong');
      }
      await store.updateUser(user.id, { passwordHash: await hashPassword(input.newPassword) });
      // Every other device has to sign in again with the new password.
      await store.revokeRefreshTokens({ userId: user.id });
      await store.audit({ actorId: user.id, action: 'password_changed', targetId: user.id, ip });
    },

    async invite(admin, body) {
      if (admin.isDemo) throw forbidden('The demo admin cannot invite real people');
      const input = parse(inviteInput, body);
      if (await store.findUserByEmail(input.email))
        throw conflict('Someone already has an account with this email');
      const token = newSecretToken();
      const expiresAt = date(INVITE_TTL_MS);
      await store.insertUserToken({
        kind: 'invite',
        tokenHash: sha256(token),
        email: input.email,
        role: input.role,
        userId: null,
        createdBy: admin.id,
        expiresAt,
      });
      await store.audit({
        actorId: admin.id,
        action: `invited_${input.role}`,
        targetId: input.email,
        ip: null,
      });
      return { token, email: input.email, role: input.role, expiresAt };
    },

    /** What the invitation page shows before the person chooses a password. */
    async invitation(rawToken) {
      const token = await validLinkToken(rawToken, 'invite');
      return { email: token.email, role: token.role };
    },

    async acceptInvite(body, ip) {
      const input = parse(acceptInviteInput, body);
      const token = await validLinkToken(input.token, 'invite');
      if (await store.findUserByEmail(token.email)) throw conflict('This invitation was already used');
      const user = await store.insertUser({
        id: `u-${randomBytes(9).toString('base64url')}`,
        email: token.email,
        name: input.name,
        role: token.role,
        company: null,
        passwordHash: await hashPassword(input.password),
        status: 'active',
        isDemo: false,
      });
      await store.markUserTokenUsed(token.id);
      await store.audit({ actorId: user.id, action: 'invite_accepted', targetId: user.id, ip });
      return session(user);
    },

    async resetLink(admin, rawId) {
      const user = await loadManagedUser(admin, rawId);
      if (user.isDemo) throw forbidden('Demo accounts have no password');
      const token = newSecretToken();
      const expiresAt = date(RESET_TTL_MS);
      await store.insertUserToken({
        kind: 'reset',
        tokenHash: sha256(token),
        email: user.email,
        role: null,
        userId: user.id,
        createdBy: admin.id,
        expiresAt,
      });
      await store.audit({ actorId: admin.id, action: 'reset_link', targetId: user.id, ip: null });
      return { token, expiresAt };
    },

    async resetPassword(body, ip) {
      const input = parse(resetPasswordInput, body);
      const token = await validLinkToken(input.token, 'reset');
      await store.updateUser(token.userId, {
        passwordHash: await hashPassword(input.password),
        failedLogins: 0,
        lockedUntil: null,
      });
      await store.markUserTokenUsed(token.id);
      await store.revokeRefreshTokens({ userId: token.userId });
      await store.audit({ actorId: token.userId, action: 'password_reset', targetId: token.userId, ip });
    },

    async listUsers(admin, rawQuery) {
      const q = parse(listUsersQuery, rawQuery);
      return (await store.listUsers({ ...q, demo: Boolean(admin.isDemo) })).map(publicUser);
    },

    /** Approve a business, suspend someone, or lift a suspension. */
    async setStatus(admin, rawId, body) {
      const { status } = parse(statusInput, body);
      const user = await loadManagedUser(admin, rawId);
      if (user.id === admin.id) throw badRequest('You cannot change your own account status');
      const updated = await store.updateUser(user.id, { status });
      if (status === 'suspended') await store.revokeRefreshTokens({ userId: user.id });
      await store.audit({ actorId: admin.id, action: `status_${status}`, targetId: user.id, ip: null });
      return publicUser(updated);
    },

    /**
     * Names for the UI (who wrote a comment, who graded, which trainee). Only
     * id, name and role, and only active people of the caller's own kind.
     */
    async people(user) {
      const all = await store.listUsers({ status: 'active', demo: Boolean(user.isDemo) });
      return all.map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        roles: [u.role],
        company: u.company ?? null,
      }));
    },

    /** For the other modules: the people behind ids, without login details. */
    directory: {
      async findById(id) {
        const u = await store.findUserById(id);
        return u ? publicUser(u) : null;
      },
      async listTrainees({ demo }) {
        return (await store.listUsers({ role: 'trainee', status: 'active', demo })).map(publicUser);
      },
    },
  };
}
