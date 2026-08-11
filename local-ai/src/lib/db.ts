import { Pool } from "pg";

const globalDatabase = globalThis as typeof globalThis & { ruangAiPool?: Pool; ruangAiSchema?: Promise<void> };

export function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum dikonfigurasi.");
  if (!globalDatabase.ruangAiPool) {
    globalDatabase.ruangAiPool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
  }
  return globalDatabase.ruangAiPool;
}

export function ensureUserSchema() {
  if (!globalDatabase.ruangAiSchema) {
    globalDatabase.ruangAiSchema = database().query(`
      CREATE TABLE IF NOT EXISTS app_users (
        username VARCHAR(32) PRIMARY KEY,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `).then(() => undefined).catch((error) => {
      globalDatabase.ruangAiSchema = undefined;
      throw error;
    });
  }
  return globalDatabase.ruangAiSchema;
}
