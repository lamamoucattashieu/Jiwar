// Creates an invitation link for the first real admin, since nobody can sign up
// as one. Run it inside the learning container, which already has DATABASE_URL:
//
//   az containerapp exec -n <prefix>-learning -g rg-<prefix> \
//     --command "node src/identity/createAdminInvite.js you@example.com"
//
// It prints the token; open <UI address>/invite/<token> to choose a name and password.
import { loadConfig } from '../config.js';
import { connectWithRetry, createExecutor } from '../db/sql.js';
import { createIdentityService } from './identityService.js';
import { createSqlUserStore } from './userStore.sql.js';

const email = process.argv[2];
if (!email) {
  console.error('Usage: node src/identity/createAdminInvite.js <email>');
  process.exit(1);
}

const config = loadConfig();
const db = createExecutor(await connectWithRetry(config.databaseUrl));
const identity = createIdentityService({ store: createSqlUserStore(db), tokenSecret: config.tokenSecret });
const system = { id: 'system', roles: ['admin'], isDemo: false };
const invite = await identity.invite(system, { email, role: 'admin' });
console.log(`Invitation for ${invite.email}, valid until ${invite.expiresAt.toISOString()}:`);
console.log(`  /invite/${invite.token}`);
await db.close();
