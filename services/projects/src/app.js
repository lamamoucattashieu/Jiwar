import express from 'express';
import cors from 'cors';
import { requestLogger } from './requestLogger.js';
import { identify } from './http/auth.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { createLearningClient } from './learningClient.js';
import { createOutboxDispatcher } from './outbox.js';
import { createMockPaymentProvider } from './payments/mockPaymentProvider.js';
import { EVENTS, createProjectService } from './projects/projectService.js';
import { createMemoryProjectStore } from './projects/projectStore.memory.js';
import { projectRoutes } from './projects/projectRoutes.js';
import { createAi, providerFromConfig } from './ai/aiClient.js';

// deps.db: the executor from db/sql.js, or undefined when running without a database.
// deps.repos.projects, deps.learning, deps.payments: adapters, so tests can swap them.
export function createApp(config, { log, db, repos = {}, learning, payments, ai } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Container Apps' ingress is the one proxy in front of us.
  app.set('trust proxy', 1);
  app.use(requestLogger(log));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  // Shallow on purpose: Container Apps and the pipeline call this often, and a
  // database query here would stop Azure SQL serverless from ever auto-pausing.
  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', service: config.serviceName, version: config.version });
  });

  // Deep check, used after a deploy and when debugging.
  app.get('/health/db', async (req, res) => {
    if (!db) return res.status(200).json({ database: 'not configured' });
    try {
      await db.ping();
      return res.status(200).json({ database: 'ok' });
    } catch {
      return res.status(503).json({ database: 'unreachable' });
    }
  });

  // Tokens come from the learning service's sign-in; here they are only checked.
  app.use(identify(config.tokenSecret));

  const store = repos.projects ?? createMemoryProjectStore();
  // Claude with ANTHROPIC_API_KEY, offline rules without it (ADR-6).
  const aiClient = ai ?? createAi({ provider: providerFromConfig(config), log });
  const learningClient =
    learning ?? createLearningClient({ baseUrl: config.learningUrl, internalKey: config.internalApiKey });
  const service = createProjectService({
    store,
    learning: learningClient,
    payments: payments ?? createMockPaymentProvider(),
    ai: aiClient,
  });
  app.get('/ai/status', (req, res) => res.json({ mode: aiClient.mode, matchingModel: service.modelInfo() }));
  // An approved project becomes credits in the learning service, retried until it gets there.
  const outbox = createOutboxDispatcher({
    store,
    handlers: { [EVENTS.projectApproved]: (p) => learningClient.awardProjectCredit(p) },
    log,
  });
  app.use(projectRoutes(service, outbox));
  // server.js retries undelivered events on startup and on a timer.
  app.locals.outbox = outbox;

  app.use(notFoundHandler);
  app.use(errorHandler(log));
  return app;
}
