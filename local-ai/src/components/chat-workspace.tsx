"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, Conversation } from "@/lib/types";

const STORAGE_KEY = "ruang-ai-conversations-v1";
const STARTERS = [
  { icon: "⌘", title: "Bantu menulis kode", prompt: "Bantu saya membuat fungsi TypeScript yang rapi dan mudah diuji." },
  { icon: "✦", title: "Ringkas sebuah topik", prompt: "Jelaskan konsep RAG dengan bahasa sederhana dan contoh praktis." },
  { icon: "↗", title: "Susun sebuah rencana", prompt: "Susun rencana belajar AI lokal selama 30 hari." },
];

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
function newConversation(): Conversation { return { id: makeId(), title: "Percakapan baru", messages: [], updatedAt: Date.now() }; }
function titleFrom(text: string) { return text.trim().replace(/\s+/g, " ").slice(0, 42) || "Percakapan baru"; }

function Icon({ name, size = 18 }: { name: "plus" | "chat" | "trash" | "menu" | "send" | "stop" | "refresh" | "copy" | "globe"; size?: number }) {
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
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function BrandMark() {
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--lime)] text-[var(--moss-dark)]"><span className="text-xl leading-none">✦</span></span>;
}

export function ChatWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [model, setModel] = useState("llama3.1:8b");
  const [models, setModels] = useState<string[]>(["llama3.1:8b"]);
  const [online, setOnline] = useState<boolean | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [webSearchAvailable, setWebSearchAvailable] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const active = useMemo(() => conversations.find((item) => item.id === activeId), [activeId, conversations]);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as Conversation[];
        const initial = saved.length ? saved : [newConversation()];
        setConversations(initial);
        setActiveId(initial[0].id);
      } catch {
        const initial = newConversation();
        setConversations([initial]);
        setActiveId(initial.id);
      }
    });
  }, []);

  useEffect(() => {
    if (conversations.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  }, [conversations]);

  const checkServer = useCallback(async () => {
    try {
      const response = await fetch("/api/models", { cache: "no-store" });
      const data = await response.json() as { models?: string[]; defaultModel?: string; webSearchEnabled?: boolean };
      setOnline(response.ok);
      setWebSearchAvailable(Boolean(data.webSearchEnabled));
      if (!data.webSearchEnabled) setWebSearch(false);
      if (data.models?.length) setModels(data.models);
      if (data.defaultModel) setModel((current) => data.models?.includes(current) ? current : data.defaultModel!);
    } catch { setOnline(false); }
  }, []);

  useEffect(() => { queueMicrotask(checkServer); }, [checkServer]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [active?.messages, streaming]);

  function updateConversation(id: string, updater: (conversation: Conversation) => Conversation) {
    setConversations((items) => items.map((item) => item.id === id ? updater(item) : item).sort((a, b) => b.updatedAt - a.updatedAt));
  }

  function createConversation() {
    if (streaming) abortRef.current?.abort();
    const conversation = newConversation();
    setConversations((items) => [conversation, ...items]);
    setActiveId(conversation.id);
    setInput(""); setError(""); setSidebarOpen(false);
  }

  function deleteConversation(id: string) {
    const remaining = conversations.filter((item) => item.id !== id);
    if (!remaining.length) {
      const replacement = newConversation();
      setConversations([replacement]); setActiveId(replacement.id);
    } else {
      setConversations(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    }
  }

  async function generate(messages: ChatMessage[], conversationId: string) {
    const assistantId = makeId();
    const controller = new AbortController();
    abortRef.current = controller; setStreaming(true); setError("");
    updateConversation(conversationId, (conversation) => ({ ...conversation, messages: [...messages, { id: assistantId, role: "assistant", content: "" }], updatedAt: Date.now() }));

    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ model, messages, webSearch }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({})) as { error?: string };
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
        setOnline(false);
        setError(caught instanceof Error ? caught.message : "Terjadi kesalahan saat menghubungi server AI.");
        updateConversation(conversationId, (conversation) => ({ ...conversation, messages: conversation.messages.filter((message) => message.id !== assistantId), updatedAt: Date.now() }));
      }
    } finally { setStreaming(false); abortRef.current = null; }
  }

  async function submit(text = input) {
    const content = text.trim();
    if (!content || streaming || !active) return;
    const userMessage: ChatMessage = { id: makeId(), role: "user", content };
    const messages = [...active.messages, userMessage];
    updateConversation(active.id, (conversation) => ({ ...conversation, title: conversation.messages.length ? conversation.title : titleFrom(content), messages, updatedAt: Date.now() }));
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    await generate(messages, active.id);
  }

  function regenerate() {
    if (!active || streaming) return;
    const messages = active.messages.at(-1)?.role === "assistant" ? active.messages.slice(0, -1) : active.messages;
    if (messages.length) generate(messages, active.id);
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      {sidebarOpen && <button className="fixed inset-0 z-30 bg-black/25 lg:hidden" aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[284px] flex-col border-r border-[#d8d5cc] bg-[#ece9e1] transition-transform lg:static lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <BrandMark /><span className="font-semibold tracking-[-.02em]">RUANG AI</span>
        </div>
        <div className="px-4 pb-5">
          <button onClick={createConversation} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--moss)] px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[var(--moss-dark)]">
            <Icon name="plus" size={17} /> Percakapan baru
          </button>
        </div>
        <div className="px-5 pb-2 text-[10px] font-semibold uppercase tracking-[.18em] text-[#849087]">Riwayat percakapan</div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {conversations.map((conversation) => (
            <div key={conversation.id} className={`group flex items-center rounded-xl ${conversation.id === activeId ? "bg-[#deddd5]" : "hover:bg-[#e5e2da]"}`}>
              <button onClick={() => { setActiveId(conversation.id); setSidebarOpen(false); }} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left text-sm">
                <Icon name="chat" size={16} /><span className="truncate">{conversation.title}</span>
              </button>
              <button onClick={() => deleteConversation(conversation.id)} aria-label={`Hapus ${conversation.title}`} className="mr-2 rounded-md p-1.5 text-[#7c8780] opacity-0 transition hover:bg-white/60 hover:text-red-700 group-hover:opacity-100 focus:opacity-100"><Icon name="trash" size={14} /></button>
            </div>
          ))}
        </nav>
        <div className="m-4 rounded-xl border border-[#d6d3c9] bg-[#f5f3ec] p-3.5">
          <button onClick={checkServer} className="flex w-full items-center justify-between gap-3 text-left">
            <span className="flex items-center gap-2 text-xs font-medium"><span className={`h-2 w-2 rounded-full ${online === null ? "bg-amber-400" : online ? "bg-emerald-500" : "bg-red-500"}`} />{online === null ? "Memeriksa server" : online ? "Server terhubung" : "Server terputus"}</span>
            <span className="text-[#7b877f]"><Icon name="refresh" size={14} /></span>
          </button>
          <p className="mt-1.5 pl-4 text-[10px] leading-relaxed text-[#7b877f]">Ollama melalui proxy Next.js</p>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col bg-[var(--panel)]">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-[var(--line)] px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button className="rounded-lg p-2 hover:bg-black/5 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Buka menu"><Icon name="menu" /></button>
            <div className="min-w-0"><h1 className="truncate text-sm font-semibold">{active?.title || "Percakapan baru"}</h1><p className="mt-0.5 hidden text-[11px] text-[var(--muted)] sm:block">Asisten pribadi · data tetap di jaringan Anda</p></div>
          </div>
          <label className="relative">
            <span className="sr-only">Pilih model</span>
            <select value={model} onChange={(event) => setModel(event.target.value)} className="max-w-[150px] appearance-none rounded-lg border border-[var(--line)] bg-white py-2 pl-3 pr-8 text-xs font-medium outline-none focus:border-[var(--moss)] sm:max-w-[220px]">
              {models.map((name) => <option key={name}>{name}</option>)}
            </select>
            <span className="pointer-events-none absolute right-3 top-2 text-xs text-[#718078]">⌄</span>
          </label>
        </header>

        <section className="flex-1 overflow-y-auto">
          {!active?.messages.length ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-5 py-10">
              <div className="mb-9 text-center">
                <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-[var(--moss)] text-2xl text-[var(--lime)] shadow-[0_12px_30px_rgba(37,74,56,.18)]">✦</div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[.22em] text-[var(--moss)]">Selamat datang di Ruang AI</p>
                <h2 className="text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Apa yang ingin Anda jelajahi?</h2>
                <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--muted)]">Berdiskusi, menulis, dan memecahkan masalah bersama model AI yang berjalan di server pribadi Anda.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {STARTERS.map((starter) => <button key={starter.title} onClick={() => submit(starter.prompt)} className="rounded-2xl border border-[var(--line)] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#aebaae] hover:shadow-[0_10px_30px_rgba(32,51,42,.07)]"><span className="mb-6 block text-lg text-[var(--moss)]">{starter.icon}</span><span className="block text-sm font-medium">{starter.title}</span><span className="mt-1 block text-xs leading-5 text-[var(--muted)]">Mulai dengan contoh prompt</span></button>)}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-7">
              {active.messages.map((message) => <Message key={message.id} message={message} streaming={streaming && message === active.messages.at(-1)} webSearch={webSearch} />)}
              {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><strong>Koneksi gagal.</strong> {error}</div>}
              {!streaming && active.messages.at(-1)?.role === "assistant" && <button onClick={regenerate} className="mx-auto flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs text-[var(--muted)] hover:text-[var(--ink)]"><Icon name="refresh" size={14} /> Buat ulang jawaban</button>}
              <div ref={endRef} />
            </div>
          )}
        </section>

        <footer className="shrink-0 bg-gradient-to-t from-[var(--panel)] via-[var(--panel)] to-transparent px-4 pb-4 pt-3 sm:px-7 sm:pb-6">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2 rounded-2xl border border-[#cfcec5] bg-white p-2.5 shadow-[0_8px_28px_rgba(31,45,38,.08)] focus-within:border-[#8ba08f]">
              <button
                type="button"
                onClick={() => setWebSearch((enabled) => !enabled)}
                disabled={!webSearchAvailable || streaming}
                aria-pressed={webSearch}
                title={webSearchAvailable ? "Gunakan pencarian web untuk pesan berikutnya" : "Web Search belum dikonfigurasi pada server"}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${webSearch ? "bg-[var(--moss)] text-white" : "bg-[#eef0eb] text-[var(--muted)] hover:bg-[#e2e7df]"}`}
              >
                <Icon name="globe" size={16} /><span className="hidden sm:inline">Web</span>
              </button>
              <textarea ref={textareaRef} value={input} onChange={(event) => { setInput(event.target.value); event.target.style.height = "auto"; event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } }} rows={1} placeholder="Tulis pesan untuk AI..." className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-5 outline-none placeholder:text-[#9aa29d]" />
              {streaming ? <button onClick={() => abortRef.current?.abort()} aria-label="Hentikan jawaban" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#27342d] text-white hover:bg-black"><Icon name="stop" size={16} /></button> : <button onClick={() => submit()} disabled={!input.trim()} aria-label="Kirim pesan" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--moss)] text-white transition hover:bg-[var(--moss-dark)] disabled:cursor-not-allowed disabled:opacity-35"><Icon name="send" size={17} /></button>}
            </div>
            <p className="mt-2 text-center text-[10px] text-[#8b948f]">Enter untuk mengirim · Shift + Enter untuk baris baru · AI dapat membuat kesalahan</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

function Message({ message, streaming, webSearch }: { message: ChatMessage; streaming: boolean; webSearch: boolean }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  async function copy() { await navigator.clipboard.writeText(message.content); setCopied(true); setTimeout(() => setCopied(false), 1200); }

  return <article className={`group mb-7 flex gap-3.5 ${isUser ? "flex-row-reverse" : ""}`}>
    <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${isUser ? "bg-[#dcd9cf] text-[#59655e]" : "bg-[var(--moss)] text-[var(--lime)]"}`}>{isUser ? "A" : "✦"}</div>
    <div className={`min-w-0 ${isUser ? "max-w-[82%] rounded-2xl rounded-tr-md bg-[#e8e5dc] px-4 py-3 text-sm leading-6" : "flex-1 pt-1"}`}>
      {isUser ? message.content : message.content ? <div className="prose-ai text-sm"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div> : <div className="flex h-6 items-center gap-1.5 text-[var(--moss)]"><span className="thinking-dot">●</span><span className="thinking-dot">●</span><span className="thinking-dot">●</span>{webSearch && <span className="ml-1 text-xs text-[var(--muted)]">Mencari web…</span>}</div>}
      {!isUser && message.content && <button onClick={copy} className="mt-2 flex items-center gap-1.5 text-[10px] text-[#8b958f] opacity-0 transition hover:text-[var(--ink)] group-hover:opacity-100 focus:opacity-100"><Icon name="copy" size={12} /> {copied ? "Tersalin" : "Salin"}</button>}
      {streaming && message.content && <span className="ml-1 inline-block h-4 w-1 animate-pulse bg-[var(--moss)] align-middle" />}
    </div>
  </article>;
}
