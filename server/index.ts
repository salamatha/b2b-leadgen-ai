import 'dotenv/config';
import { setPgEnvFromDatabaseUrl } from './lib/pgEnv.ts';

// Global crash diagnostics to prevent silent exits
process.on('uncaughtException', (err) => {
  try {
    console.error('[FATAL] uncaughtException:', err?.stack || err);
  } finally {
    // keep process alive; express can continue serving if possible
  }
});
process.on('unhandledRejection', (reason: any) => {
  try {
    console.error('[FATAL] unhandledRejection:', reason && (reason.stack || reason));
  } finally {
    // do not exit; log only
  }
});
process.on('SIGINT', () => {
  console.warn('[SIGNAL] SIGINT received');
});
process.on('SIGTERM', () => {
  console.warn('[SIGNAL] SIGTERM received');
});
process.on('beforeExit', (code) => {
  console.warn('[LIFECYCLE] beforeExit code=', code);
});
process.on('exit', (code) => {
  console.warn('[LIFECYCLE] exit code=', code);
});

// 1) Normalize PG_* from DATABASE_URL before anything else loads.
setPgEnvFromDatabaseUrl();

// 2) Optionally nuke any stray PG_* that conflict (a belt-and-suspenders)
for (const k of ["PGHOST","PGPORT","PGDATABASE","PGUSER","PGPASSWORD","PGSSLMODE"]) {
  // We KEEP the values we just set; we only wanted to prevent 'postgresql' junk.
  // If you really want to force only DATABASE_URL, comment this loop out.
  // console.log(`[index] ${k}=${process.env[k]}`);
}

// 3) Now load the actual app — all modules see correct PG_*
await import('./app.ts');
