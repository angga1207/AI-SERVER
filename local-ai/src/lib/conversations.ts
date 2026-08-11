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
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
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
};

export async function listConversations(username: string): Promise<Conversation[]> {
  await ensureConversationSchema();
  const result = await database().query<ConversationRow>(`
    SELECT c.id AS conversation_id, c.title, c.updated_at,
           m.id AS message_id, m.role, m.content
    FROM conversations c
    LEFT JOIN conversation_messages m ON m.conversation_id = c.id
    WHERE c.username = $1
    ORDER BY c.updated_at DESC, m.created_at ASC
  `, [username]);

  const conversations = new Map<string, Conversation>();
  for (const row of result.rows) {
    let conversation = conversations.get(row.conversation_id);
    if (!conversation) {
      conversation = { id: row.conversation_id, title: row.title, messages: [], updatedAt: row.updated_at.getTime() };
      conversations.set(row.conversation_id, conversation);
    }
    if (row.message_id && row.role && row.content !== null) {
      conversation.messages.push({ id: row.message_id, role: row.role, content: row.content });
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
      "INSERT INTO conversation_messages (id, conversation_id, role, content) VALUES ($1, $2, 'user', $3) ON CONFLICT (id) DO NOTHING",
      [message.id, conversationId, message.content],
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

export async function removeLatestAssistantMessage(username: string, conversationId: string) {
  await ensureConversationSchema();
  await database().query(`
    DELETE FROM conversation_messages
    WHERE id = (
      SELECT m.id FROM conversation_messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE m.conversation_id = $1 AND c.username = $2 AND m.role = 'assistant'
      ORDER BY m.created_at DESC LIMIT 1
    )
  `, [conversationId, username]);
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
