// Derive standard PG_* env vars from DATABASE_URL so ANY library
// that reads PGHOST/PGPORT/etc. gets the correct values.
export function setPgEnvFromDatabaseUrl() {
  const dsn = process.env.DATABASE_URL;
  if (!dsn) return;

  try {
    const u = new URL(dsn);
    // Protocol must be postgres or postgresql
    if (!/^postgres(ql)?:$/i.test(u.protocol)) {
      console.warn(`[pgEnv] Unexpected protocol in DATABASE_URL: ${u.protocol}`);
    }

    const host = u.hostname || "";
    const port = u.port || "5432";
    const db   = (u.pathname || "").replace(/^\//,"") || "postgres";
    const user = decodeURIComponent(u.username || "");
    const pass = decodeURIComponent(u.password || "");

    // Set authoritative PG_* for any lib that might read them early
    process.env.PGHOST     = host;
    process.env.PGPORT     = port;
    process.env.PGDATABASE = db;
    if (user) process.env.PGUSER = user;
    if (pass) process.env.PGPASSWORD = pass;

    // TLS defaults
    if (process.env.PG_SSL_INSECURE === "1") {
      process.env.PGSSLMODE = "disable"; // node-postgres will still use ssl object you pass; this prevents strict libs from choking
    } else {
      process.env.PGSSLMODE = "require";
    }

    console.log(`[pgEnv] PGHOST=${process.env.PGHOST} PGPORT=${process.env.PGPORT} PGDATABASE=${process.env.PGDATABASE}`);
  } catch (e:any) {
    console.warn(`[pgEnv] Could not parse DATABASE_URL: ${e?.message || e}`);
  }
}
