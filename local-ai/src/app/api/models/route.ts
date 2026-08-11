import { NextResponse } from "next/server";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";
import { isWebSearchConfigured } from "@/lib/web-search";

interface OllamaTagsResponse { models?: Array<{ name?: string; model?: string }> }

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await ollamaFetch("/api/tags");
    if (!response.ok) throw new Error("Gagal membaca model dari Ollama");
    const data = (await response.json()) as OllamaTagsResponse;
    const models = (data.models || []).map((item) => item.name || item.model).filter((name): name is string => Boolean(name));
    return NextResponse.json({ models, defaultModel: getDefaultModel(), webSearchEnabled: isWebSearchConfigured() });
  } catch (error) {
    return NextResponse.json(
      { models: [getDefaultModel()], defaultModel: getDefaultModel(), webSearchEnabled: isWebSearchConfigured(), error: error instanceof Error ? error.message : "Ollama tidak dapat dihubungi" },
      { status: 503 },
    );
  }
}
