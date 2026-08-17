import { randomUUID } from "node:crypto";
import { database } from "@/lib/db";
import type { ChatMessage, Conversation } from "@/lib/types";

const globalConversations = globalThis as typeof globalThis & { anggaAiConversationSchema?: Promise<void> };

export async function ensureConversationSchema() {
  if (!globalConversations.anggaAiConversationSchema) {
    globalConversations.anggaAiConversationSchema = database().query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id UUID PRIMARY KEY,
        username VARCHAR(32) NOT NULL,
        title VARCHAR(80) NOT NULL DEFAULT 'Percakapan baru',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS conversations_username_updated_idx
        ON conversations (username, updated_at DESC);
      CREATE TABLE IF NOT EXISTS conversation_messages (
        id UUID PRIMARY KEY,
        conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
        message_order BIGSERIAL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS message_order BIGSERIAL;
      CREATE INDEX IF NOT EXISTS conversation_messages_conversation_created_idx
        ON conversation_messages (conversation_id, created_at ASC);
    `).then(() => undefined).catch((error) => {
      globalConversations.anggaAiConversationSchema = undefined;
      throw error;
    });
  }
  return globalConversations.anggaAiConversationSchema;
}

type ConversationRow = {
  conversation_id: string;
  title: string;
  updated_at: Date;
  message_id: string | null;
  role: "user" | "assistant" | null;
  content: string | null;
  attachments: ChatMessage["attachments"] | null;
};

export async function listConversations(username: string): Promise<Conversation[]> {
  await ensureConversationSchema();
  const result = await database().query<ConversationRow>(`
    SELECT c.id AS conversation_id, c.title, c.updated_at,
           m.id AS message_id, m.role, m.content, m.attachments
    FROM conversations c
    LEFT JOIN conversation_messages m ON m.conversation_id = c.id
    WHERE c.username = $1
    ORDER BY c.updated_at DESC, m.message_order ASC
  `, [username]);

  const conversations = new Map<string, Conversation>();
  for (const row of result.rows) {
    let conversation = conversations.get(row.conversation_id);
    if (!conversation) {
      conversation = { id: row.conversation_id, title: row.title, messages: [], updatedAt: row.updated_at.getTime() };
      conversations.set(row.conversation_id, conversation);
    }
    if (row.message_id && row.role && row.content !== null) {
      conversation.messages.push({ id: row.message_id, role: row.role, content: row.content, attachments: row.attachments || undefined });
    }
  }
  return [...conversations.values()];
}

export async function createConversation(username: string) {
  await ensureConversationSchema();
  const id = randomUUID();
  const result = await database().query<{ updated_at: Date }>(
    "INSERT INTO conversations (id, username) VALUES ($1, $2) RETURNING updated_at",
    [id, username],
  );
  return { id, title: "Percakapan baru", messages: [], updatedAt: result.rows[0].updated_at.getTime() } satisfies Conversation;
}

export async function deleteConversation(username: string, conversationId: string) {
  await ensureConversationSchema();
  const result = await database().query("DELETE FROM conversations WHERE id = $1 AND username = $2", [conversationId, username]);
  return Boolean(result.rowCount);
}

export async function branchConversation(username: string, conversationId: string, messageId: string): Promise<Conversation | null> {
  await ensureConversationSchema();
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const source = await client.query<{ title: string }>(`
      SELECT c.title
      FROM conversations c
      JOIN conversation_messages m ON m.conversation_id = c.id
      WHERE c.id = $1 AND c.username = $2 AND m.id = $3 AND m.role = 'user'
      FOR UPDATE OF c
    `, [conversationId, username, messageId]);
    if (!source.rowCount) { await client.query("ROLLBACK"); return null; }

    const branchId = randomUUID();
    const title = `Cabang · ${source.rows[0].title}`.slice(0, 80);
    const created = await client.query<{ updated_at: Date }>(
      "INSERT INTO conversations (id, username, title) VALUES ($1, $2, $3) RETURNING updated_at",
      [branchId, username, title],
    );
    const sourceMessages = await client.query<{
      role: "user" | "assistant"; content: string; attachments: ChatMessage["attachments"];
    }>(`
      SELECT m.role, m.content, m.attachments
      FROM conversation_messages m
      WHERE m.conversation_id = $1
        AND m.message_order <= (
          SELECT target.message_order
          FROM conversation_messages target
          WHERE target.id = $2 AND target.conversation_id = $1 AND target.role = 'user'
        )
      ORDER BY m.message_order ASC
    `, [conversationId, messageId]);

    if (!sourceMessages.rowCount || sourceMessages.rows.at(-1)?.role !== "user") {
      throw new Error("Prompt target tidak berhasil disalin.");
    }

    const messages: ChatMessage[] = [];
    for (const message of sourceMessages.rows) {
      const cloned: ChatMessage = {
        id: randomUUID(), role: message.role, content: message.content, attachments: message.attachments || undefined,
      };
      await client.query(
        "INSERT INTO conversation_messages (id, conversation_id, role, content, attachments) VALUES ($1, $2, $3, $4, $5::jsonb)",
        [cloned.id, branchId, cloned.role, cloned.content, JSON.stringify(cloned.attachments || [])],
      );
      messages.push(cloned);
    }
    await client.query("COMMIT");
    return { id: branchId, title, messages, updatedAt: created.rows[0].updated_at.getTime() };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function conversationBelongsTo(username: string, conversationId: string) {
  await ensureConversationSchema();
  const result = await database().query("SELECT 1 FROM conversations WHERE id = $1 AND username = $2", [conversationId, username]);
  return Boolean(result.rowCount);
}

export async function appendUserMessage(username: string, conversationId: string, message: ChatMessage, title: string) {
  await ensureConversationSchema();
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const owned = await client.query("SELECT 1 FROM conversations WHERE id = $1 AND username = $2 FOR UPDATE", [conversationId, username]);
    if (!owned.rowCount) throw new Error("Percakapan tidak ditemukan.");
    await client.query(
      "INSERT INTO conversation_messages (id, conversation_id, role, content, attachments) VALUES ($1, $2, 'user', $3, $4::jsonb) ON CONFLICT (id) DO NOTHING",
      [message.id, conversationId, message.content, JSON.stringify(message.attachments || [])],
    );
    await client.query("UPDATE conversations SET title = $1, updated_at = NOW() WHERE id = $2", [title.slice(0, 80), conversationId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function appendAssistantMessage(username: string, conversationId: string, messageId: string, content: string) {
  await ensureConversationSchema();
  await database().query(`
    INSERT INTO conversation_messages (id, conversation_id, role, content)
    SELECT $1, c.id, 'assistant', $4 FROM conversations c WHERE c.id = $2 AND c.username = $3
    ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content
  `, [messageId, conversationId, username, content]);
  await database().query("UPDATE conversations SET updated_at = NOW() WHERE id = $1 AND username = $2", [conversationId, username]);
}
