import express from 'express';
import cors from 'cors';
import { requestLogger } from './requestLogger.js';
import { identify, requireRole } from './http/auth.js';
import { createIdentityService } from './identity/identityService.js';
import { createMemoryUserStore } from './identity/userStore.memory.js';
import { identityRoutes } from './identity/identityRoutes.js';
import { createContentService } from './content/contentService.js';
import { createMemoryContentStore } from './content/contentStore.memory.js';
import { contentRoutes } from './content/contentRoutes.js';
import { createAssignmentService } from './assignments/assignmentService.js';
import { createMemoryAssignmentStore } from './assignments/assignmentStore.memory.js';
import { assignmentRoutes } from './assignments/assignmentRoutes.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { createCourseService } from './courses/courseService.js';
import { courseRoutes } from './courses/courseRoutes.js';
import { createMemoryCourseRepository } from './courses/courseRepository.memory.js';
import { createCreditService } from './credits/creditService.js';
import { createMemoryCreditStore } from './credits/creditStore.memory.js';
import { createEventHandlers, createOutboxDispatcher } from './credits/events.js';
import { creditRoutes } from './credits/creditRoutes.js';
import { internalRoutes } from './credits/internalRoutes.js';
import { requireInternalKey } from './http/internalKey.js';
import { createWorkspaceService } from './workspace/workspaceService.js';
import { createMemoryWorkspaceStore } from './workspace/workspaceStore.memory.js';
import { workspaceRoutes } from './workspace/workspaceRoutes.js';
import { createAi, providerFromConfig } from './ai/aiClient.js';
import { createTutorService } from './ai/tutor.js';
import { createMemoryNoteRepository } from './ai/noteRepository.js';

// deps.db: the executor from db/sql.js, or undefined when running without a database.
// deps.repos: repositories, so tests and local runs can swap SQL for memory.
// deps.today: returns today's date (YYYY-MM-DD); tests pass a fixed day.
// deps.ai: the AI client (createAi); defaults to Claude with a key, offline rules without.
// deps.clock: returns the current Date; tests pass a fixed time for deadlines.
export function createApp(config, { log, db, repos = {}, today, ai, clock = () => new Date() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Container Apps' ingress is the one proxy in front of us: req.ip is then the
  // caller's address, which the sign-in rate limit is keyed on.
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

  app.use(identify(config.tokenSecret));
  const identity = createIdentityService({
    store: repos.users ?? createMemoryUserStore(),
    tokenSecret: config.tokenSecret,
    demoLogins: config.demoLogins,
  });
  app.use(identityRoutes(identity));

  const courseRepo = repos.courses ?? createMemoryCourseRepository();
  const contentStore = repos.content ?? createMemoryContentStore();
  const workspaceStore = repos.workspace ?? createMemoryWorkspaceStore();
  const creditStore = repos.credits ?? createMemoryCreditStore();
  // Content first: its /courses/:id/... routes are more specific than the course CRUD.
  app.use(
    contentRoutes(
      createContentService({ store: contentStore, courses: courseRepo, users: identity.directory }),
    ),
  );
  app.use(
    assignmentRoutes(
      createAssignmentService({
        store: repos.assignments ?? createMemoryAssignmentStore(),
        courses: courseRepo,
        content: contentStore,
        users: identity.directory,
        workspace: workspaceStore,
        // Grades and announcements show up in the notifications list.
        notify: (userId, kind, data) => creditStore.addNotification({ userId, kind, data, eventId: null }),
        now: clock,
      }),
    ),
  );
  app.use('/courses', courseRoutes(createCourseService(courseRepo, identity.directory)));

  const credits = createCreditService({
    store: creditStore,
    courses: courseRepo,
    users: identity.directory,
    today,
  });
  const outbox = createOutboxDispatcher({
    store: creditStore,
    handlers: createEventHandlers({ service: credits, store: creditStore }),
    log,
  });
  app.use(creditRoutes(credits, outbox));
  app.use('/internal', requireInternalKey(config.internalApiKey), internalRoutes(credits, outbox));
  // server.js also drains the outbox on startup and on a timer, for events whose
  // first delivery failed.
  app.locals.outbox = outbox;

  const aiClient = ai ?? createAi({ provider: providerFromConfig(config), log });
  app.get('/ai/status', (req, res) => res.json({ mode: aiClient.mode }));

  const workspace = createWorkspaceService({
    store: workspaceStore,
    courses: courseRepo,
    credits,
    ai: aiClient,
  });
  app.use(workspaceRoutes(workspace));

  const tutor = createTutorService({
    notes: repos.notes ?? createMemoryNoteRepository(),
    courses: courseRepo,
    ai: aiClient,
  });
  app.post('/courses/:id/tutor', requireRole('trainee', 'instructor', 'admin'), async (req, res) => {
    res.json(await tutor.ask(req.user, req.params.id, req.body));
  });

  app.use(notFoundHandler);
  app.use(errorHandler(log));
  return app;
}
