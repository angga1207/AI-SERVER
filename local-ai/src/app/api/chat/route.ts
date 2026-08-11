import { NextRequest, NextResponse } from "next/server";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";
import { buildWebContext, formatWebSources, isWebSearchConfigured, searchWeb } from "@/lib/web-search";
import type { ChatMessage } from "@/lib/types";

interface ChatBody { messages?: ChatMessage[]; model?: string; webSearch?: boolean }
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
    let webResults: Awaited<ReturnType<typeof searchWeb>> = [];
    if (body.webSearch) {
      if (!isWebSearchConfigured()) {
        return NextResponse.json({ error: "Web Search belum dikonfigurasi pada server." }, { status: 503 });
      }
      const latestQuestion = [...messages].reverse().find((message) => message.role === "user")?.content || "";
      webResults = await searchWeb(latestQuestion, request.signal);
      if (!webResults.length) {
        return NextResponse.json({ error: "Pencarian web tidak menemukan hasil yang dapat digunakan." }, { status: 502 });
      }
    }

    const ollamaMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> =
      messages.map(({ role, content }) => ({ role, content: content.slice(0, 32_000) }));
    if (webResults.length) {
      ollamaMessages.unshift({ role: "system", content: buildWebContext(webResults) });
    }

    const upstream = await ollamaFetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: body.model?.trim() || getDefaultModel(),
        stream: true,
        messages: ollamaMessages,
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
          if (webResults.length) {
            controller.enqueue(encoder.encode(`\n\n### Sumber web\n${formatWebSources(webResults)}`));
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
