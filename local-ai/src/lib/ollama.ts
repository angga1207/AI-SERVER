const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export function getOllamaUrl() {
  return (process.env.OLLAMA_BASE_URL || DEFAULT_OLLAMA_URL).replace(/\/$/, "");
}

export function getDefaultModel() {
  return process.env.OLLAMA_MODEL || "llama3.1:8b";
}

export async function ollamaFetch(path: string, init?: RequestInit) {
  const timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS || 120_000);
  const timeoutSignal = AbortSignal.timeout(timeoutMs);

  return fetch(`${getOllamaUrl()}${path}`, {
    ...init,
    cache: "no-store",
    signal: init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal,
  });
}
