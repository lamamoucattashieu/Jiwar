// A small fixed-window limiter kept in memory. Enough here because each service
// runs at most one replica (Container Apps, max 1); several replicas would need
// a shared store. Used for sign-in and sign-up, keyed by IP address.
import { HttpError } from '../http/errors.js';

export function createRateLimiter({ limit, windowMs, now = Date.now }) {
  const hits = new Map();
  return {
    /** Counts one attempt for key; throws 429 once the window's limit is passed. */
    hit(key) {
      const t = now();
      const entry = hits.get(key);
      if (!entry || t >= entry.resetAt) {
        if (hits.size > 10_000) hits.clear(); // never grow without bound
        hits.set(key, { count: 1, resetAt: t + windowMs });
        return;
      }
      entry.count += 1;
      if (entry.count > limit) {
        const minutes = Math.ceil((entry.resetAt - t) / 60_000);
        throw new HttpError(
          429,
          `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        );
      }
    },
  };
}
