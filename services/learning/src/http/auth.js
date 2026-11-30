// Who is calling (ADR-4). The UI sends the access token from the login in the
// Authorization header; roles are checked here, on the server, for every
// protected route. The same file runs in both services.
import { HttpError } from './errors.js';
import { TokenError, verifyToken } from './token.js';

export const ROLES = Object.freeze(['trainee', 'instructor', 'company', 'admin']);

export const hasRole = (user, ...roles) => Boolean(user) && user.roles.some((r) => roles.includes(r));

const unauthorized = (message, code) => {
  const err = new HttpError(401, message);
  err.code = code;
  return err;
};

/** The user a token describes, in the shape every rule in the services uses. */
export const userFromClaims = (c) => ({
  id: c.sub,
  name: c.name,
  role: c.role,
  roles: [c.role],
  company: c.company ?? null,
  isDemo: Boolean(c.demo),
});

// Sets req.user (or null for an anonymous visitor). A bad or expired token is
// rejected rather than silently treated as anonymous, so the UI can refresh it.
export function identify(secret) {
  return (req, res, next) => {
    const header = req.get('Authorization');
    if (!header) {
      req.user = null;
      return next();
    }
    const match = /^Bearer (\S+)$/.exec(header);
    if (!match) return next(unauthorized('Sign in again', 'invalid_token'));
    try {
      const claims = verifyToken(match[1], secret);
      if (claims.typ !== 'access') throw new TokenError('invalid_token');
      req.user = userFromClaims(claims);
      return next();
    } catch (err) {
      if (!(err instanceof TokenError)) return next(err);
      const message = err.code === 'token_expired' ? 'Your session has expired' : 'Sign in again';
      return next(unauthorized(message, err.code));
    }
  };
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized('Please sign in first', 'not_signed_in'));
    if (!hasRole(req.user, ...roles)) {
      return next(new HttpError(403, `This needs one of these roles: ${roles.join(', ')}`));
    }
    return next();
  };
}

/** Any signed-in user. */
export const requireUser = requireRole(...ROLES);
