import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/auth";
import { getDefaultModel, ollamaFetch } from "@/lib/ollama";
import { isWebSearchConfigured } from "@/lib/web-search";
import { getUsageStatus } from "@/lib/usage";

interface OllamaTagsResponse { models?: Array<{ name?: string; model?: string }> }
interface OllamaShowResponse { capabilities?: string[] }

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  try {
    const [response, usage] = await Promise.all([ollamaFetch("/api/tags"), getUsageStatus(session.username)]);
    if (!response.ok) throw new Error("Gagal membaca model dari Ollama");
    const data = (await response.json()) as OllamaTagsResponse;
    const models = (data.models || []).map((item) => item.name || item.model).filter((name): name is string => Boolean(name));
    const modelCapabilities = Object.fromEntries(await Promise.all(models.map(async (model) => {
      try {
        const detailResponse = await ollamaFetch("/api/show", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model }),
        });
        if (!detailResponse.ok) return [model, []] as const;
        const detail = await detailResponse.json() as OllamaShowResponse;
        return [model, detail.capabilities || []] as const;
      } catch { return [model, []] as const; }
    })));
    return NextResponse.json({ models, modelCapabilities, defaultModel: getDefaultModel(), webSearchEnabled: isWebSearchConfigured(), usage });
  } catch (error) {
    return NextResponse.json(
      { models: [getDefaultModel()], defaultModel: getDefaultModel(), webSearchEnabled: isWebSearchConfigured(), error: error instanceof Error ? error.message : "Ollama tidak dapat dihubungi" },
      { status: 503 },
    );
  }
}
