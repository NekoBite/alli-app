import { migrate } from './migrate.ts';
import { pool } from './pool.ts';

// `npm run migrate`. A separate entry point rather than an "am I the main module?" check inside
// migrate.ts: once migrate.ts is bundled into dist/server.js, that check compares the bundle with
// itself, passes, and the server would end its own connection pool right after booting.
migrate()
  .then(() => pool.end())
  .catch((error) => {
    console.error('[migrate] failed', error);
    process.exit(1);
  });
