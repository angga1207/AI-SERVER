import { NextRequest, NextResponse } from "next/server";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";
import { buildWebContext, formatWebSources, isWebSearchConfigured, searchWeb } from "@/lib/web-search";
import type { ChatAttachment, ChatMessage } from "@/lib/types";
import { sessionFromRequest } from "@/lib/auth";
import { consumeUsage, getUsageStatus } from "@/lib/usage";
import { appendAssistantMessage, appendUserMessage, conversationBelongsTo } from "@/lib/conversations";

interface ChatBody { messages?: ChatMessage[]; model?: string; webSearch?: boolean; conversationId?: string; title?: string }
interface OllamaChunk { message?: { content?: string }; error?: string }

const BASE_SYSTEM_PROMPT = `Anda adalah Angga.Ai, asisten lokal yang membantu pengguna dalam Bahasa Indonesia kecuali diminta menggunakan bahasa lain.

Kemampuan gambar:
- Jika sebuah gambar dilampirkan, Anda dapat mengamati, menjelaskan, membandingkan, dan menganalisis gambar tersebut.
- Anda TIDAK memiliki alat untuk menghasilkan atau mengedit file gambar di percakapan ini.
- Jika pengguna meminta membuat, menggambar, mengubah gaya, atau mengedit gambar, jelaskan dengan singkat bahwa fitur generasi/edit gambar belum tersedia. Anda boleh menawarkan prompt gambar yang dapat digunakan di aplikasi generator gambar.
- Jangan pernah mengatakan bahwa gambar telah dibuat atau dilampirkan.
- Jangan pernah mengeluarkan token seperti <start_of_image>, <end_of_image>, placeholder gambar, URL palsu, atau markdown gambar yang tidak benar-benar tersedia.

Jawablah secara jujur berdasarkan kemampuan yang benar-benar tersedia.`;

function validAttachments(value: unknown): ChatAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 5).filter((item): item is ChatAttachment => Boolean(
    item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string" &&
    item.name.length <= 180 && typeof item.mimeType === "string" && typeof item.size === "number" &&
    item.size > 0 && item.size <= 10 * 1024 * 1024 && typeof item.content === "string" &&
    ((item.kind === "image" && ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(item.mimeType) && item.content.length <= 14_000_000) ||
      (item.kind === "document" && item.content.length <= 81_000)),
  ));
}

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Sesi tidak valid. Silakan masuk kembali." }, { status: 401 });
  let body: ChatBody;
  try { body = (await request.json()) as ChatBody; }
  catch { return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 }); }

  const messages = body.messages?.filter((message) =>
    (message.role === "user" || message.role === "assistant") && typeof message.content === "string" && message.content.trim(),
  );
  if (!messages?.length) return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
  if (messages.length > 100) return NextResponse.json({ error: "Percakapan terlalu panjang (maksimal 100 pesan)." }, { status: 400 });
  if (!body.conversationId || !/^[0-9a-f-]{36}$/i.test(body.conversationId)) {
    return NextResponse.json({ error: "ID percakapan tidak valid." }, { status: 400 });
  }

  try {
    if (!await conversationBelongsTo(session.username, body.conversationId)) {
      return NextResponse.json({ error: "Percakapan tidak ditemukan." }, { status: 404 });
    }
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

    const ollamaMessages: Array<{ role: "system" | "user" | "assistant"; content: string; images?: string[] }> =
      messages.map(({ role, content, attachments }) => {
        const safeAttachments = validAttachments(attachments);
        const documents = safeAttachments.filter((item) => item.kind === "document");
        const documentContext = documents.map((item) => `\n\n--- File: ${item.name} ---\n${item.content}`).join("");
        const images = safeAttachments.filter((item) => item.kind === "image").map((item) => item.content);
        return { role, content: `${content}${documentContext}`.slice(0, 120_000), ...(images.length ? { images } : {}) };
      });
    ollamaMessages.unshift({ role: "system", content: BASE_SYSTEM_PROMPT });
    if (webResults.length) {
      ollamaMessages.splice(1, 0, { role: "system", content: buildWebContext(webResults) });
    }

    const hasImages = ollamaMessages.some((message) => message.images?.length);
    if (hasImages) {
      const selectedModel = body.model?.trim() || getDefaultModel();
      const showResponse = await ollamaFetch("/api/show", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: selectedModel }),
        signal: request.signal,
      });
      if (showResponse.ok) {
        const detail = await showResponse.json() as { capabilities?: string[] };
        if (Array.isArray(detail.capabilities) && !detail.capabilities.includes("vision")) {
          return NextResponse.json(
            { error: `Model ${selectedModel} tidak mendukung gambar. Pilih model berlabel Vision atau pasang model vision di Ollama.` },
            { status: 400 },
          );
        }
      }
    }

    const usage = await consumeUsage(session.username);
    if (!usage) {
      const currentUsage = await getUsageStatus(session.username);
      return NextResponse.json(
        { error: "Limit penggunaan telah habis. Kuota akan tersedia kembali setelah reset otomatis.", usage: currentUsage },
        { status: 429 },
      );
    }

    const latestUserMessage = [...messages].reverse().find((message) => message.role === "user");
    if (!latestUserMessage) return NextResponse.json({ error: "Pesan pengguna tidak ditemukan." }, { status: 400 });
    await appendUserMessage(
      session.username,
      body.conversationId,
      { ...latestUserMessage, attachments: validAttachments(latestUserMessage.attachments) },
      body.title?.trim() || latestUserMessage.content.trim().replace(/\s+/g, " ").slice(0, 42) || "Percakapan baru",
    );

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
      if (/multimodal data provided|does not support multimodal/i.test(detail)) {
        return NextResponse.json({ error: "Model yang dipilih tidak mendukung gambar. Pilih model Vision pada menu Model." }, { status: 400 });
      }
      return NextResponse.json({ error: detail || `Ollama merespons ${upstream.status}.` }, { status: 502 });
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = "";
    let assistantContent = "";
    const assistantId = crypto.randomUUID();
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
              if (chunk.message?.content) {
                assistantContent += chunk.message.content;
                controller.enqueue(encoder.encode(chunk.message.content));
              }
            }
          }
          if (webResults.length) {
            const sources = `\n\n### Sumber web\n${formatWebSources(webResults)}`;
            assistantContent += sources;
            controller.enqueue(encoder.encode(sources));
          }
          if (assistantContent) await appendAssistantMessage(session.username, body.conversationId!, assistantId, assistantContent);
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
        "X-Usage-Used": String(usage.used),
        "X-Usage-Limit": String(usage.limit),
        "X-Usage-Remaining": String(usage.remaining),
        "X-Usage-Reset-At": usage.resetAt,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal terhubung ke Ollama.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
