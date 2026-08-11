import { NextRequest, NextResponse } from "next/server";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";
import type { ChatMessage } from "@/lib/types";

interface ChatBody { messages?: ChatMessage[]; model?: string }
interface OllamaChunk { message?: { content?: string }; error?: string }

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let body: ChatBody;
  try { body = (await request.json()) as ChatBody; }
  catch { return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 }); }

  const messages = body.messages?.filter((message) =>
    (message.role === "user" || message.role === "assistant") && typeof message.content === "string" && message.content.trim(),
  );
  if (!messages?.length) return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
  if (messages.length > 100) return NextResponse.json({ error: "Percakapan terlalu panjang (maksimal 100 pesan)." }, { status: 400 });

  try {
    const upstream = await ollamaFetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: body.model?.trim() || getDefaultModel(),
        stream: true,
        messages: messages.map(({ role, content }) => ({ role, content: content.slice(0, 32_000) })),
      }),
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => "");
      return NextResponse.json({ error: detail || `Ollama merespons ${upstream.status}.` }, { status: 502 });
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = "";
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              if (!line.trim()) continue;
              const chunk = JSON.parse(line) as OllamaChunk;
              if (chunk.error) throw new Error(chunk.error);
              if (chunk.message?.content) controller.enqueue(encoder.encode(chunk.message.content));
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        } finally { reader.releaseLock(); }
      },
      cancel() { upstream.body?.cancel(); },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal terhubung ke Ollama.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
