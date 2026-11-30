// SQL Server adapter for the user store port. Every query is parameterised.
const USER_COLUMNS = `id, email, name, role, company, password_hash, status, is_demo,
  failed_logins, locked_until, last_login_at, created_at`;

const UPDATABLE = {
  name: 'name',
  passwordHash: 'password_hash',
  status: 'status',
  failedLogins: 'failed_logins',
  lockedUntil: 'locked_until',
  lastLoginAt: 'last_login_at',
};

const toUser = (r) =>
  r && {
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    company: r.company,
    passwordHash: r.password_hash,
    status: r.status,
    isDemo: Boolean(r.is_demo),
    failedLogins: r.failed_logins,
    lockedUntil: r.locked_until,
    lastLoginAt: r.last_login_at,
    createdAt: r.created_at,
  };

export function createSqlUserStore(db) {
  const findBy = async (column, value) =>
    toUser((await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE ${column} = @value`, { value }))[0]);

  return {
    findUserByEmail: (email) => findBy('email', email),
    findUserById: (id) => findBy('id', id),

    async insertUser(u) {
      await db.query(
        `INSERT INTO users (id, email, name, role, company, password_hash, status, is_demo)
         VALUES (@id, @email, @name, @role, @company, @passwordHash, @status, @isDemo)`,
        { ...u, isDemo: u.isDemo ? 1 : 0 },
      );
      return findBy('id', u.id);
    },

    async updateUser(id, changes) {
      const sets = [];
      const params = { id };
      for (const [key, value] of Object.entries(changes)) {
        sets.push(`${UPDATABLE[key]} = @${key}`);
        params[key] = value;
      }
      await db.query(`UPDATE users SET ${sets.join(', ')} WHERE id = @id`, params);
      return findBy('id', id);
    },

    async listUsers({ role, status, demo }) {
      const where = [];
      const params = {};
      if (role) {
        where.push('role = @role');
        params.role = role;
      }
      if (status) {
        where.push('status = @status');
        params.status = status;
      }
      if (demo !== undefined) {
        where.push('is_demo = @demo');
        params.demo = demo ? 1 : 0;
      }
      const rows = await db.query(
        `SELECT ${USER_COLUMNS} FROM users ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY name`,
        params,
      );
      return rows.map(toUser);
    },

    async insertRefreshToken(t) {
      await db.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (@userId, @tokenHash, @expiresAt)`,
        t,
      );
    },
    async findRefreshToken(hash) {
      const r = (
        await db.query(
          'SELECT user_id, token_hash, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = @hash',
          { hash },
        )
      )[0];
      return (
        r && { userId: r.user_id, tokenHash: r.token_hash, expiresAt: r.expires_at, revokedAt: r.revoked_at }
      );
    },
    async revokeRefreshTokens({ tokenHash, userId }) {
      const [column, value] = tokenHash ? ['token_hash', tokenHash] : ['user_id', userId];
      await db.query(
        `UPDATE refresh_tokens SET revoked_at = SYSUTCDATETIME() WHERE ${column} = @value AND revoked_at IS NULL`,
        { value },
      );
    },

    async insertUserToken(t) {
      await db.query(
        `INSERT INTO user_tokens (kind, token_hash, email, role, user_id, created_by, expires_at)
         VALUES (@kind, @tokenHash, @email, @role, @userId, @createdBy, @expiresAt)`,
        t,
      );
    },
    async findUserToken(hash) {
      const r = (
        await db.query(
          `SELECT id, kind, email, role, user_id, expires_at, used_at FROM user_tokens WHERE token_hash = @hash`,
          { hash },
        )
      )[0];
      return (
        r && {
          id: r.id,
          kind: r.kind,
          email: r.email,
          role: r.role,
          userId: r.user_id,
          expiresAt: r.expires_at,
          usedAt: r.used_at,
        }
      );
    },
    async markUserTokenUsed(id) {
      await db.query('UPDATE user_tokens SET used_at = SYSUTCDATETIME() WHERE id = @id', { id });
    },

    async audit({ actorId, action, targetId, ip }) {
      await db.query(
        `INSERT INTO audit_log (actor_id, action, target_id, ip) VALUES (@actorId, @action, @targetId, @ip)`,
        { actorId, action, targetId, ip },
      );
    },
  };
}
