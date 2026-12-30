import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

type Database = NodePgDatabase<typeof schema>;
const globalStore = globalThis as unknown as { __cyberlabPool?: Pool; __cyberlabDb?: Database };

export function getDb(): Database {
  if (!globalStore.__cyberlabDb) {
    globalStore.__cyberlabPool = new Pool({
      connectionString: env().DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
    });
    globalStore.__cyberlabDb = drizzle(globalStore.__cyberlabPool, { schema });
  }
  return globalStore.__cyberlabDb;
}

export async function closeDb() {
  await globalStore.__cyberlabPool?.end();
  globalStore.__cyberlabPool = undefined;
  globalStore.__cyberlabDb = undefined;
}

/** Lazy handle: importing this module never opens a connection. */
export const db = new Proxy({} as Database, {
  get(_t, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Queryable = Database | Tx;
export { schema };

/**
 * Runs queries in parallel on the pool, or one after another inside a transaction, where all of them
 * share a single connection.
 */
export async function gather<T extends unknown[]>(q: Queryable, ...queries: { [K in keyof T]: () => PromiseLike<T[K]> }): Promise<T> {
  if (q === db) return (await Promise.all(queries.map((run) => run()))) as T;
  const out: unknown[] = [];
  for (const run of queries) out.push(await run());
  return out as T;
}

/** Serialises progress updates of one learner, so parallel requests cannot miss each other's work. */
export async function lockLearner(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
}
