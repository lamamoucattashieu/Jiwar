// One place where the UI talks to the two services. Every call has a timeout
// and turns failures into a sentence a person can act on.
//
// Sessions (ADR-4): the short-lived access token stays in memory and goes in
// the Authorization header; the refresh token is kept in localStorage so a
// reload keeps you signed in. When the access token expires, the first call
// that notices refreshes it once and retries.
import { readSetting, saveSetting } from './storage.js';

const { LEARNING_URL, PROJECTS_URL } = window.JIWAR_CONFIG;

export const SERVICES = { learning: LEARNING_URL, projects: PROJECTS_URL };

const TIMEOUT_MS = 8000;

export class ApiError extends Error {
  constructor(message, { status, details, code } = {}) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

const wakingUp = (service) =>
  `The ${service} service is starting up after being idle. Please try again in a minute.`;

let accessToken = null;
let refreshing = null;
let onSignedOut = () => {};

export const hasStoredSession = () => Boolean(readSetting('refresh', null));

/** Called by the session when it starts, so a failed refresh signs the UI out. */
export function setSignedOutHandler(fn) {
  onSignedOut = fn;
}

export function storeSession(session) {
  accessToken = session?.accessToken ?? null;
  saveSetting('refresh', session?.refreshToken ?? null);
}

async function send(service, path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(`${SERVICES[service]}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new ApiError(wakingUp(service));
    throw new ApiError(
      `The ${service} service cannot be reached. The rest of Jiwar still works; try again shortly.`,
    );
  }
}

async function read(service, res) {
  // On Azure, the first request after an idle period starts the container and
  // wakes the paused database; until then Azure answers 503.
  if (res.status === 503) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error ?? wakingUp(service), { status: 503 });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error ?? `Request failed (HTTP ${res.status})`, {
      status: res.status,
      details: data.details,
      code: data.code,
    });
  }
  return data;
}

/** Swaps the stored refresh token for a new session. Shared, so parallel calls refresh once. */
export function refreshSession() {
  const refreshToken = readSetting('refresh', null);
  if (!refreshToken) return Promise.resolve(null);
  refreshing ??= send('learning', '/auth/refresh', { method: 'POST', body: { refreshToken }, auth: false })
    .then((res) => read('learning', res))
    .then((session) => {
      storeSession(session);
      return session;
    })
    .catch((err) => {
      // Only a real "no" from the server ends the session; a network blip does not.
      if (err.status === 401 || err.status === 403) {
        storeSession(null);
        onSignedOut();
      }
      throw err;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api(service, path, options = {}) {
  let res = await send(service, path, options);
  if (res.status === 401 && options.auth !== false && hasStoredSession()) {
    const data = await res
      .clone()
      .json()
      .catch(() => ({}));
    if (data.code === 'token_expired' || data.code === 'invalid_token') {
      await refreshSession();
      res = await send(service, path, options);
    }
  }
  return read(service, res);
}
