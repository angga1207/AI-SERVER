import { NextResponse } from "next/server";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    const response = await ollamaFetch("/api/tags");
    if (!response.ok) throw new Error(`Ollama merespons ${response.status}`);
    return NextResponse.json({ online: true, latencyMs: Date.now() - startedAt, defaultModel: getDefaultModel() });
  } catch (error) {
    return NextResponse.json(
      { online: false, error: error instanceof Error ? error.message : "Ollama tidak dapat dihubungi", defaultModel: getDefaultModel() },
      { status: 503 },
    );
  }
}
