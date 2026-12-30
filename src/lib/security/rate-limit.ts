import { lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export type LimitRule = { window: number; max: number };
export type LimitResult = { allowed: boolean; retryAfter: number | null };

/**
 * Fixed-window counter in PostgreSQL. The whole decision is a single atomic upsert, so parallel
 * requests cannot slip past the limit and every server instance shares the same count.
 */
export async function consume(key: string, rule: LimitRule, now = Date.now()): Promise<LimitResult> {
  const windowMs = rule.window * 1000;
  const t = schema.rateLimit;
  const expired = sql`${t.windowStart} <= ${now - windowMs}`;
  const [row] = await db
    .insert(t)
    .values({ key, count: 1, windowStart: now, expiresAt: now + windowMs })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`case when ${expired} then 1 else ${t.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${now} else ${t.windowStart} end`,
        expiresAt: sql`case when ${expired} then ${now + windowMs} else ${t.expiresAt} end`,
      },
    })
    .returning({ count: t.count, windowStart: t.windowStart });

  if (Math.random() < 0.01) await db.delete(t).where(lt(t.expiresAt, now));

  if (!row || row.count <= rule.max) return { allowed: true, retryAfter: null };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((row.windowStart + windowMs - now) / 1000)) };
}
