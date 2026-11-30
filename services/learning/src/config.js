// Only for running on a laptop or in tests; Azure always sets AUTH_TOKEN_SECRET.
const DEV_TOKEN_SECRET = 'local-development-only-token-secret';

// The secret both services use to sign and check access tokens. A production
// container refuses to start without one, rather than run with a known value.
export function tokenSecretFrom(env) {
  if (env.AUTH_TOKEN_SECRET) return env.AUTH_TOKEN_SECRET;
  if (env.NODE_ENV === 'production' && env.DATABASE_URL) {
    throw new Error('AUTH_TOKEN_SECRET must be set');
  }
  return DEV_TOKEN_SECRET;
}

// All configuration comes from environment variables (12-factor).
export function loadConfig(env = process.env) {
  return {
    tokenSecret: tokenSecretFrom(env),
    // The landing page's demo accounts; DEMO_LOGINS=off hides them.
    demoLogins: env.DEMO_LOGINS !== 'off',
    serviceName: 'learning',
    port: Number(env.PORT ?? 8000),
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:8080',
    version: env.GIT_SHA ?? 'dev',
    databaseUrl: env.DATABASE_URL || undefined,
    // Shared key for calls between the two services (X-Internal-Key).
    internalApiKey: env.INTERNAL_API_KEY || undefined,
    // Optional: with a key the AI features call Claude; without one they use offline rules.
    anthropicApiKey: env.ANTHROPIC_API_KEY || undefined,
  };
}
