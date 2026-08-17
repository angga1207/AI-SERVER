"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatAttachment, ChatMessage, Conversation } from "@/lib/types";
import { logout } from "@/app/actions";
import { USAGE_RESET_MS } from "@/lib/usage-config";

const STARTERS = [
  { icon: "⌘", title: "Bantu menulis kode", prompt: "Bantu saya membuat fungsi TypeScript yang rapi dan mudah diuji." },
  { icon: "✦", title: "Ringkas sebuah topik", prompt: "Jelaskan konsep RAG dengan bahasa sederhana dan contoh praktis." },
  { icon: "↗", title: "Susun sebuah rencana", prompt: "Susun rencana belajar AI lokal selama 30 hari." },
];

interface UsageStatus { used: number; limit: number; remaining: number; resetAt: string }

function makeId() {
  const webCrypto = globalThis.crypto;
  if (typeof webCrypto?.randomUUID === "function") return webCrypto.randomUUID();

  if (typeof webCrypto?.getRandomValues === "function") {
    const bytes = webCrypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function titleFrom(text: string) { return text.trim().replace(/\s+/g, " ").slice(0, 42) || "Percakapan baru"; }

function Icon({ name, size = 18 }: { name: "plus" | "chat" | "trash" | "menu" | "send" | "stop" | "refresh" | "copy" | "globe" | "logout" | "paperclip" | "close" | "file" | "branch"; size?: number }) {
  const paths = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chat: <><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
    copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" /></>,
    paperclip: <path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.6-8.6" />,
    close: <path d="M18 6 6 18M6 6l12 12" />,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
    branch: <><circle cx="6" cy="5" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="6" cy="19" r="2" /><path d="M6 7v10M8 7.5c5 0 4 8.5 8 8.5M16 16h2v-8" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function BrandMark() {
  return <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0b0810]"><Image src="/angga-ai-icon.png" alt="" fill sizes="36px" className="object-cover" priority /></span>;
}

export function ChatWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [model, setModel] = useState("llama3.1:8b");
  const [models, setModels] = useState<string[]>(["llama3.1:8b"]);
  const [visionModels, setVisionModels] = useState<string[]>([]);
  const [online, setOnline] = useState<boolean | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [webSearchAvailable, setWebSearchAvailable] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [branchingMessageId, setBranchingMessageId] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyLoadedRef = useRef(false);

  const active = useMemo(() => conversations.find((item) => item.id === activeId), [activeId, conversations]);
  const imageNeedsVision = attachments.some((item) => item.kind === "image") && !visionModels.includes(model);

  useEffect(() => {
    if (historyLoadedRef.current) return;
    historyLoadedRef.current = true;
    queueMicrotask(async () => {
      try {
        const response = await fetch("/api/conversations", { cache: "no-store" });
        const data = await response.json() as { conversations?: Conversation[]; error?: string };
        if (!response.ok) throw new Error(data.error || "Riwayat tidak dapat dimuat.");
        let initial = data.conversations || [];
        if (!initial.length) {
          const createResponse = await fetch("/api/conversations", { method: "POST" });
          const createData = await createResponse.json() as { conversation?: Conversation; error?: string };
          if (!createResponse.ok || !createData.conversation) throw new Error(createData.error || "Percakapan baru tidak dapat dibuat.");
          initial = [createData.conversation];
        }
        setConversations(initial);
        setActiveId(initial[0].id);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Riwayat PostgreSQL tidak dapat dimuat.");
      }
    });
  }, []);

  const checkServer = useCallback(async () => {
    try {
      const response = await fetch("/api/models", { cache: "no-store" });
      const data = await response.json() as { models?: string[]; modelCapabilities?: Record<string, string[]>; defaultModel?: string; webSearchEnabled?: boolean; usage?: UsageStatus };
      setOnline(response.ok);
      setWebSearchAvailable(Boolean(data.webSearchEnabled));
      if (!data.webSearchEnabled) setWebSearch(false);
      if (data.models?.length) setModels(data.models);
      setVisionModels(Object.entries(data.modelCapabilities || {}).filter(([, capabilities]) => capabilities.includes("vision")).map(([name]) => name));
      if (data.defaultModel) setModel((current) => data.models?.includes(current) ? current : data.defaultModel!);
      if (data.usage) setUsage(data.usage);
    } catch { setOnline(false); }
  }, []);

  useEffect(() => { queueMicrotask(checkServer); }, [checkServer]);
  useEffect(() => {
    const timer = window.setInterval(() => setUsage((current) => {
      if (!current || Date.now() < new Date(current.resetAt).getTime()) return current;
      return { ...current, used: 0, remaining: current.limit, resetAt: new Date(Date.now() + USAGE_RESET_MS).toISOString() };
    }), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [active?.messages, streaming]);

  function updateConversation(id: string, updater: (conversation: Conversation) => Conversation) {
    setConversations((items) => items.map((item) => item.id === id ? updater(item) : item).sort((a, b) => b.updatedAt - a.updatedAt));
  }

  async function createConversation(force = false) {
    if (streaming) abortRef.current?.abort();
    if (!force && active && active.messages.length === 0) {
      setInput(""); setError(""); setSidebarOpen(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    try {
      const response = await fetch("/api/conversations", { method: "POST" });
      const data = await response.json() as { conversation?: Conversation; error?: string };
      if (!response.ok || !data.conversation) throw new Error(data.error || "Percakapan baru tidak dapat dibuat.");
      setConversations((items) => [data.conversation!, ...items]);
      setActiveId(data.conversation.id);
      setInput(""); setError(""); setSidebarOpen(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Percakapan baru tidak dapat dibuat.");
    }
  }

  async function deleteConversation(id: string) {
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Percakapan tidak dapat dihapus.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Percakapan tidak dapat dihapus.");
      return;
    }
    const remaining = conversations.filter((item) => item.id !== id);
    if (!remaining.length) {
      setConversations([]); setActiveId("");
      await createConversation(true);
    } else {
      setConversations(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    }
  }

  async function generate(messages: ChatMessage[], conversationId: string, conversationTitle?: string) {
    const assistantId = makeId();
    const controller = new AbortController();
    abortRef.current = controller; setStreaming(true); setError("");
    updateConversation(conversationId, (conversation) => ({ ...conversation, messages: [...messages, { id: assistantId, role: "assistant", content: "" }], updatedAt: Date.now() }));

    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ model, messages, webSearch, conversationId, title: conversationTitle }),
      });
      const remainingHeader = response.headers.get("X-Usage-Remaining");
      if (remainingHeader !== null) {
        setUsage({
          used: Number(response.headers.get("X-Usage-Used")),
          limit: Number(response.headers.get("X-Usage-Limit")),
          remaining: Number(remainingHeader),
          resetAt: response.headers.get("X-Usage-Reset-At") || new Date().toISOString(),
        });
      }
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({})) as { error?: string; usage?: UsageStatus };
        if (data.usage) setUsage(data.usage);
        throw new Error(data.error || "Server AI tidak dapat memproses pesan.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        updateConversation(conversationId, (conversation) => ({
          ...conversation, updatedAt: Date.now(),
          messages: conversation.messages.map((message) => message.id === assistantId ? { ...message, content: message.content + text } : message),
        }));
      }
      setOnline(true);
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(caught instanceof Error ? caught.message : "Terjadi kesalahan saat menghubungi server AI.");
        updateConversation(conversationId, (conversation) => ({ ...conversation, messages: conversation.messages.filter((message) => message.id !== assistantId), updatedAt: Date.now() }));
      }
    } finally { setStreaming(false); abortRef.current = null; }
  }

  async function submit(text = input) {
    const content = text.trim() || (attachments.length ? "Analisis file yang saya lampirkan." : "");
    if (!content || streaming || uploading || !active || usage?.remaining === 0) return;
    const userMessage: ChatMessage = { id: makeId(), role: "user", content, attachments: attachments.length ? attachments : undefined };
    const messages = [...active.messages, userMessage];
    const nextTitle = active.messages.length ? active.title : titleFrom(content);
    updateConversation(active.id, (conversation) => ({ ...conversation, title: nextTitle, messages, updatedAt: Date.now() }));
    setInput("");
    setAttachments([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    await generate(messages, active.id, nextTitle);
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length || uploading) return;
    const available = Math.max(0, 5 - attachments.length);
    const selected = Array.from(files).slice(0, available);
    if (!selected.length) { setError("Maksimal 5 file per pesan."); return; }
    setUploading(true); setError("");
    try {
      const uploaded: ChatAttachment[] = [];
      for (const file of selected) {
        const form = new FormData(); form.append("file", file);
        const response = await fetch("/api/files", { method: "POST", body: form });
        const data = await response.json() as { attachment?: ChatAttachment; error?: string };
        if (!response.ok || !data.attachment) throw new Error(`${file.name}: ${data.error || "gagal diunggah"}`);
        uploaded.push(data.attachment);
      }
      setAttachments((current) => [...current, ...uploaded]);
      if (uploaded.some((item) => item.kind === "image") && !visionModels.includes(model)) {
        if (visionModels.length) {
          setModel(visionModels[0]);
        } else {
          setError("Belum ada model Vision di server. Pasang model vision di Ollama agar gambar dapat dianalisis.");
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "File gagal diunggah.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function branchFrom(messageId: string) {
    if (!active || streaming || branchingMessageId) return;
    setBranchingMessageId(messageId); setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(active.id)}/branch`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId }),
      });
      const data = await response.json() as { conversation?: Conversation; error?: string };
      if (!response.ok || !data.conversation) throw new Error(data.error || "Percakapan tidak dapat dicabangkan.");
      const branch = data.conversation;
      setConversations((items) => [branch, ...items]);
      setActiveId(branch.id);
      await generate(branch.messages, branch.id, branch.title);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Percakapan tidak dapat dicabangkan.");
    } finally { setBranchingMessageId(""); }
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      {sidebarOpen && <button className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-white/[.07] bg-[#0d0913f2] backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <BrandMark /><span className="font-semibold tracking-[-.02em]">Angga<span className="text-[var(--lime)]">.Ai</span></span>
        </div>
        <div className="px-4 pb-5">
          <button onClick={() => createConversation()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--moss)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#c98aff]">
            <Icon name="plus" size={17} /> Percakapan baru
          </button>
        </div>
        <div className="px-5 pb-2 text-[10px] font-semibold uppercase tracking-[.18em] text-[#74667f]">Riwayat percakapan</div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {conversations.map((conversation) => (
            <div key={conversation.id} className={`group flex items-center rounded-xl transition ${conversation.id === activeId ? "bg-[#b56cff16] text-[#f3e8ff]" : "hover:bg-white/[.035]"}`}>
              <button onClick={() => { setActiveId(conversation.id); setSidebarOpen(false); }} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left text-sm">
                <Icon name="chat" size={16} /><span className="truncate">{conversation.title}</span>
              </button>
              <button onClick={() => deleteConversation(conversation.id)} aria-label={`Hapus ${conversation.title}`} className="mr-2 rounded-md p-1.5 text-[#74667f] opacity-0 transition hover:bg-white/5 hover:text-red-300 group-hover:opacity-100 focus:opacity-100"><Icon name="trash" size={14} /></button>
            </div>
          ))}
        </nav>
        <div className="m-4 rounded-xl border border-white/[.07] bg-white/[.025] p-3.5">
          <button onClick={checkServer} className="flex w-full items-center justify-between gap-3 text-left">
            <span className="flex items-center gap-2 text-xs font-medium"><span className={`h-2 w-2 rounded-full ${online === null ? "bg-amber-400" : online ? "bg-emerald-500" : "bg-red-500"}`} />{online === null ? "Memeriksa server" : online ? "Server terhubung" : "Server terputus"}</span>
            <span className="text-[#796b84]"><Icon name="refresh" size={14} /></span>
          </button>
        </div>
        <form action={logout} className="px-4 pb-4">
          <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--muted)] transition hover:bg-white/[.04] hover:text-[var(--ink)]"><Icon name="logout" size={15} /> Keluar dari aplikasi</button>
        </form>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col bg-[var(--panel)]">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-[var(--line)] bg-[#0a1019aa] px-4 backdrop-blur-xl sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button className="rounded-lg p-2 hover:bg-white/5 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Buka menu"><Icon name="menu" /></button>
            <div className="min-w-0"><h1 className="truncate text-sm font-semibold">{active?.title || "Percakapan baru"}</h1><p className="mt-0.5 hidden text-[11px] text-[var(--muted)] sm:block">Asisten pribadi · data tetap di jaringan Anda</p></div>
          </div>
          <span className="hidden items-center gap-2 text-[11px] font-medium text-[var(--muted)] sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-[var(--moss)]" /> Online</span>
        </header>

        <section className="flex-1 overflow-y-auto">
          {!active?.messages.length ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-5 py-10">
              <div className="mb-9 text-center">
                <div className="relative mx-auto mb-5 h-16 w-16 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0810] shadow-[0_10px_35px_rgba(181,108,255,.14)]"><Image src="/angga-ai-icon.png" alt="Logo Angga.Ai" fill sizes="64px" className="object-cover" priority /></div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-[var(--moss)]">Angga.Ai</p>
                <h2 className="text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Ada yang bisa saya bantu?</h2>
                <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--muted)]">Tanyakan apa saja, buat konten, atau selesaikan pekerjaan bersama AI pribadi Anda.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {STARTERS.map((starter) => <button key={starter.title} onClick={() => submit(starter.prompt)} className="rounded-xl border border-[var(--line)] bg-white/[.025] p-4 text-left transition hover:border-[#b56cff55] hover:bg-[#b56cff0a]"><span className="mb-4 block text-lg text-[var(--lime)]">{starter.icon}</span><span className="block text-sm font-medium">{starter.title}</span><span className="mt-1 block text-xs leading-5 text-[var(--muted)]">Gunakan contoh prompt</span></button>)}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-7">
              {active.messages.map((message) => <Message key={message.id} message={message} streaming={streaming && message === active.messages.at(-1)} webSearch={webSearch} branching={branchingMessageId === message.id} onBranch={branchFrom} />)}
              {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
              <div ref={endRef} />
            </div>
          )}
        </section>

        <footer className="shrink-0 bg-gradient-to-t from-[var(--panel)] via-[var(--panel)] to-transparent px-4 pb-4 pt-3 sm:px-7 sm:pb-6">
          <div className="mx-auto max-w-3xl">
            <div className="mb-2 flex items-center gap-2 px-1">
              <span className="text-[10px] font-semibold uppercase tracking-[.13em] text-[var(--muted)]">Model</span>
              <label className="relative min-w-0">
                <span className="sr-only">Pilih model</span>
                <select value={model} onChange={(event) => setModel(event.target.value)} disabled={streaming} className="max-w-[220px] appearance-none rounded-lg border border-[var(--line)] bg-[#15101d] py-1.5 pl-2.5 pr-7 text-[11px] font-medium outline-none transition focus:border-[var(--moss)] disabled:opacity-60">
                  {models.map((name) => <option key={name} value={name}>{name}{visionModels.includes(name) ? " · Vision" : ""}</option>)}
                </select>
                <span className="pointer-events-none absolute right-2.5 top-1 text-xs text-[#718078]">⌄</span>
              </label>
              {usage && <span title={`Reset: ${new Date(usage.resetAt).toLocaleString("id-ID")}`} className={`ml-auto text-[10px] font-medium ${usage.remaining === 0 ? "text-red-300" : "text-[var(--muted)]"}`}>Sisa {usage.remaining}/{usage.limit} · reset {new Date(usage.resetAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>}
            </div>
            {attachments.length > 0 && <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
              {attachments.map((attachment) => <AttachmentChip key={attachment.id} attachment={attachment} onRemove={() => setAttachments((items) => items.filter((item) => item.id !== attachment.id))} />)}
            </div>}
            {imageNeedsVision && <div role="alert" className="mb-2 rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">Gambar memerlukan model Vision. Pasang model vision di Ollama, lalu muat ulang daftar model.</div>}
            <div className="flex items-end gap-2 rounded-2xl border border-[var(--line)] bg-[#140e1cf2] p-2.5 shadow-[0_12px_35px_rgba(0,0,0,.25)] transition focus-within:border-[#b56cff77]">
              <input ref={fileInputRef} type="file" multiple className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.docx,.xlsx,.csv,.tsv,.txt,.md,.json,.jsonl,.xml,.yaml,.yml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.go,.rs,.sql,.log,.ini,.toml,.sh" onChange={(event) => uploadFiles(event.target.files)} />
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={streaming || uploading || attachments.length >= 5} aria-label="Lampirkan file" title="Lampirkan gambar atau dokumen (maks. 10 MB)" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.05] text-[var(--muted)] transition hover:bg-white/[.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"><Icon name="paperclip" size={17} /></button>
              <button
                type="button"
                onClick={() => setWebSearch((enabled) => !enabled)}
                disabled={!webSearchAvailable || streaming}
                aria-pressed={webSearch}
                title={webSearchAvailable ? "Gunakan pencarian web untuk pesan berikutnya" : "Web Search belum dikonfigurasi pada server"}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${webSearch ? "bg-[#b56cff] text-white" : "bg-white/[.05] text-[var(--muted)] hover:bg-white/[.08]"}`}
              >
                <Icon name="globe" size={16} /><span className="hidden sm:inline">Web</span>
              </button>
              <textarea ref={textareaRef} value={input} onChange={(event) => { setInput(event.target.value); event.target.style.height = "auto"; event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } }} rows={1} placeholder="Tulis pesan untuk AI..." className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-5 outline-none placeholder:text-[#9aa29d]" />
              {streaming ? <button onClick={() => abortRef.current?.abort()} aria-label="Hentikan jawaban" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/15"><Icon name="stop" size={16} /></button> : <button onClick={() => submit()} disabled={(!input.trim() && !attachments.length) || uploading || imageNeedsVision || usage?.remaining === 0} aria-label="Kirim pesan" title={imageNeedsVision ? "Pilih atau pasang model Vision" : uploading ? "File sedang diproses" : usage?.remaining === 0 ? "Limit penggunaan habis" : "Kirim pesan"} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--moss)] text-white transition hover:bg-[#c98aff] disabled:cursor-not-allowed disabled:opacity-35"><Icon name="send" size={17} /></button>}
            </div>
            <p className="mt-2 text-center text-[10px] text-[#8b948f]">{uploading ? "Memproses file…" : "Gambar, PDF, DOCX, Excel, CSV, dan teks · maks. 10 MB/file"}</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

function Message({ message, streaming, webSearch, branching, onBranch }: { message: ChatMessage; streaming: boolean; webSearch: boolean; branching: boolean; onBranch: (messageId: string) => void }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  async function copy() { await navigator.clipboard.writeText(message.content); setCopied(true); setTimeout(() => setCopied(false), 1200); }

  return <article className={`group mb-7 flex gap-3.5 ${isUser ? "flex-row-reverse" : ""}`}>
    {isUser ? <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[.06] text-xs font-semibold text-[#b8adbf]">A</div> : <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[#b56cff44] bg-[#0b0810]"><Image src="/angga-ai-icon.png" alt="Angga.Ai" fill sizes="32px" className="object-cover" /></div>}
    <div className={`min-w-0 ${isUser ? "max-w-[82%] rounded-2xl rounded-tr-md border border-white/[.06] bg-white/[.055] px-4 py-3 text-sm leading-6 text-[#e7dfea]" : "flex-1 pt-1"}`}>
      {isUser && message.attachments?.length ? <div className="mb-2 grid gap-2 sm:grid-cols-2">{message.attachments.map((attachment) => <AttachmentPreview key={attachment.id} attachment={attachment} />)}</div> : null}
      {isUser ? message.content : message.content ? <div className="prose-ai text-sm"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}>{message.content}</ReactMarkdown></div> : <div className="flex h-6 items-center gap-1.5 text-[var(--moss)]"><span className="thinking-dot">●</span><span className="thinking-dot">●</span><span className="thinking-dot">●</span>{webSearch && <span className="ml-1 text-xs text-[var(--muted)]">Mencari web…</span>}</div>}
      {isUser && <button onClick={() => onBranch(message.id)} disabled={streaming || branching} className="mt-2 flex items-center gap-1.5 text-[10px] text-[#9b8da5] opacity-0 transition hover:text-[var(--ink)] disabled:opacity-40 group-hover:opacity-100 focus:opacity-100"><Icon name="branch" size={12} /> {branching ? "Membuat cabang…" : "Cabangkan dari sini"}</button>}
      {!isUser && message.content && <button onClick={copy} className="mt-2 flex items-center gap-1.5 text-[10px] text-[#8b958f] opacity-0 transition hover:text-[var(--ink)] group-hover:opacity-100 focus:opacity-100"><Icon name="copy" size={12} /> {copied ? "Tersalin" : "Salin"}</button>}
      {streaming && message.content && <span className="ml-1 inline-block h-4 w-1 animate-pulse bg-[var(--moss)] align-middle" />}
    </div>
  </article>;
}

function formatBytes(size: number) { return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`; }

function AttachmentChip({ attachment, onRemove }: { attachment: ChatAttachment; onRemove: () => void }) {
  return <div className="flex max-w-[240px] shrink-0 items-center gap-2 rounded-xl border border-[var(--line)] bg-[#17101f] p-2 text-xs">
    {attachment.kind === "image" ? <Image unoptimized width={36} height={36} src={`data:${attachment.mimeType};base64,${attachment.content}`} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#b56cff18] text-[var(--moss)]"><Icon name="file" size={17} /></span>}
    <span className="min-w-0"><span className="block truncate font-medium">{attachment.name}</span><span className="text-[10px] text-[var(--muted)]">{formatBytes(attachment.size)}</span></span>
    <button onClick={onRemove} aria-label={`Hapus ${attachment.name}`} className="rounded-md p-1 text-[var(--muted)] hover:bg-white/5 hover:text-white"><Icon name="close" size={13} /></button>
  </div>;
}

function AttachmentPreview({ attachment }: { attachment: ChatAttachment }) {
  if (attachment.kind === "image") return <Image unoptimized width={600} height={256} src={`data:${attachment.mimeType};base64,${attachment.content}`} alt={attachment.name} className="max-h-64 w-full rounded-xl object-cover" />;
  return <div className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-black/10 p-2.5"><Icon name="file" size={17} /><span className="min-w-0"><span className="block truncate text-xs font-medium">{attachment.name}</span><span className="text-[10px] text-[var(--muted)]">{formatBytes(attachment.size)}</span></span></div>;
}
