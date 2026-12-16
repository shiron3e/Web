import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Значение по умолчанию нужно, чтобы сборка (Next build / Docker / CI)
// не падала до подключения к БД; в рантайме DATABASE_URL задаётся окружением.
const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
