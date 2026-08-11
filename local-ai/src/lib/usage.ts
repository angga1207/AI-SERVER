import { database } from "@/lib/db";
import { USAGE_LIMIT, USAGE_RESET_MS } from "@/lib/usage-config";

export interface UsageStatus {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

const globalUsage = globalThis as typeof globalThis & { anggaAiUsageSchema?: Promise<void> };

async function ensureUsageSchema() {
  if (!globalUsage.anggaAiUsageSchema) {
    globalUsage.anggaAiUsageSchema = database().query(`
      CREATE TABLE IF NOT EXISTS account_usage (
        username VARCHAR(32) PRIMARY KEY,
        usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
        window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `).then(() => undefined).catch((error) => {
      globalUsage.anggaAiUsageSchema = undefined;
      throw error;
    });
  }
  return globalUsage.anggaAiUsageSchema;
}

type UsageRow = { usage_count: number; window_started_at: Date };

function statusFrom(row: UsageRow): UsageStatus {
  const used = Number(row.usage_count);
  return {
    used,
    limit: USAGE_LIMIT,
    remaining: Math.max(0, USAGE_LIMIT - used),
    resetAt: new Date(row.window_started_at.getTime() + USAGE_RESET_MS).toISOString(),
  };
}

export async function getUsageStatus(username: string) {
  await ensureUsageSchema();
  const result = await database().query<UsageRow>(`
    INSERT INTO account_usage (username, usage_count, window_started_at)
    VALUES ($1, 0, NOW())
    ON CONFLICT (username) DO UPDATE SET
      usage_count = CASE WHEN account_usage.window_started_at <= NOW() - ($2 * INTERVAL '1 millisecond') THEN 0 ELSE account_usage.usage_count END,
      window_started_at = CASE WHEN account_usage.window_started_at <= NOW() - ($2 * INTERVAL '1 millisecond') THEN NOW() ELSE account_usage.window_started_at END
    RETURNING usage_count, window_started_at
  `, [username, USAGE_RESET_MS]);
  return statusFrom(result.rows[0]);
}

export async function consumeUsage(username: string): Promise<UsageStatus | null> {
  await ensureUsageSchema();
  const result = await database().query<UsageRow>(`
    INSERT INTO account_usage (username, usage_count, window_started_at)
    VALUES ($1, 1, NOW())
    ON CONFLICT (username) DO UPDATE SET
      usage_count = CASE
        WHEN account_usage.window_started_at <= NOW() - ($3 * INTERVAL '1 millisecond') THEN 1
        ELSE account_usage.usage_count + 1
      END,
      window_started_at = CASE
        WHEN account_usage.window_started_at <= NOW() - ($3 * INTERVAL '1 millisecond') THEN NOW()
        ELSE account_usage.window_started_at
      END
    WHERE account_usage.window_started_at <= NOW() - ($3 * INTERVAL '1 millisecond')
       OR account_usage.usage_count < $2
    RETURNING usage_count, window_started_at
  `, [username, USAGE_LIMIT, USAGE_RESET_MS]);
  return result.rows[0] ? statusFrom(result.rows[0]) : null;
}
