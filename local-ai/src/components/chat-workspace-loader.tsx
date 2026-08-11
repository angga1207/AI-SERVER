"use client";

import dynamic from "next/dynamic";
import Image from "next/image";

const ChatWorkspace = dynamic(
  () => import("@/components/chat-workspace").then((module) => module.ChatWorkspace),
  {
    ssr: false,
    loading: () => (
      <main className="grid min-h-dvh place-items-center bg-[var(--panel)]">
        <div className="flex items-center gap-3 text-sm text-[var(--muted)]">
          <span className="relative h-9 w-9 overflow-hidden rounded-lg border border-white/10 bg-[#0b0810]"><Image src="/angga-ai-icon.png" alt="Logo Angga.Ai" fill sizes="36px" className="object-cover" priority /></span>
          Menyiapkan Angga.Ai…
        </div>
      </main>
    ),
  },
);

export function ChatWorkspaceLoader() {
  return <ChatWorkspace />;
}
