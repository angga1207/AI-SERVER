"use client";

import { useActionState, useState } from "react";
import Image from "next/image";
import { login, register } from "@/app/actions";

export function LoginForm() {
  const [registerMode, setRegisterMode] = useState(false);

  return registerMode
    ? <RegisterPanel onLogin={() => setRegisterMode(false)} />
    : <LoginPanel onRegister={() => setRegisterMode(true)} />;
}

function LoginPanel({ onRegister }: { onRegister: () => void }) {
  const [state, action, pending] = useActionState(login, { error: "" });

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-[420px] rounded-2xl border border-[var(--line)] bg-[#140e1cf2] p-7 shadow-[0_24px_70px_rgba(0,0,0,.35)] sm:p-9">
        <div className="mb-8">
          <span className="relative mb-5 block h-14 w-14 overflow-hidden rounded-xl border border-white/10 bg-[#0b0810]"><Image src="/angga-ai-icon.png" alt="Logo Angga.Ai" fill sizes="56px" className="object-cover" priority /></span>
          <p className="text-xs font-semibold tracking-[.08em] text-[var(--lime)]">Angga.Ai</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em]">Selamat datang kembali</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Masuk untuk menggunakan asisten AI pribadi Anda.</p>
        </div>
        <form action={action} className="space-y-4">
          <label className="block text-sm font-medium">Nama pengguna
            <input name="username" autoComplete="username" autoFocus required className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[#0b0810] px-4 py-3 outline-none transition focus:border-[var(--moss)] focus:ring-2 focus:ring-[#b56cff22]" />
          </label>
          <label className="block text-sm font-medium">Kata sandi
            <input name="password" type="password" autoComplete="current-password" required className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[#0b0810] px-4 py-3 outline-none transition focus:border-[var(--moss)] focus:ring-2 focus:ring-[#b56cff22]" />
          </label>
          {state.error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">{state.error}</p>}
          <button disabled={pending} className="w-full rounded-xl bg-[var(--moss)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#c98aff] disabled:cursor-wait disabled:opacity-60">{pending ? "Memeriksa…" : "Masuk"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-[var(--muted)]">Belum memiliki akun? <button type="button" onClick={onRegister} className="font-semibold text-[var(--moss)] hover:underline">Daftar sekarang</button></p>
      </section>
    </main>
  );
}

function RegisterPanel({ onLogin }: { onLogin: () => void }) {
  const [state, action, pending] = useActionState(register, { error: "" });

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-[420px] rounded-2xl border border-[var(--line)] bg-[#140e1cf2] p-7 shadow-[0_24px_70px_rgba(0,0,0,.35)] sm:p-9">
        <div className="mb-7">
          <span className="relative mb-5 block h-14 w-14 overflow-hidden rounded-xl border border-white/10 bg-[#0b0810]"><Image src="/angga-ai-icon.png" alt="Logo Angga.Ai" fill sizes="56px" className="object-cover" priority /></span>
          <p className="text-xs font-semibold tracking-[.08em] text-[var(--lime)]">Angga.Ai</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em]">Buat akun baru</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Daftar untuk mulai menggunakan asisten AI pribadi.</p>
        </div>
        <form action={action} className="space-y-4">
          <label className="block text-sm font-medium">Nama pengguna
            <input name="username" autoComplete="username" autoFocus required minLength={3} maxLength={32} pattern="[A-Za-z0-9._-]+" className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[#0b0810] px-4 py-3 outline-none transition focus:border-[var(--moss)] focus:ring-2 focus:ring-[#b56cff22]" />
          </label>
          <label className="block text-sm font-medium">Kata sandi
            <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[#0b0810] px-4 py-3 outline-none transition focus:border-[var(--moss)] focus:ring-2 focus:ring-[#b56cff22]" />
          </label>
          <label className="block text-sm font-medium">Ulangi kata sandi
            <input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[#0b0810] px-4 py-3 outline-none transition focus:border-[var(--moss)] focus:ring-2 focus:ring-[#b56cff22]" />
          </label>
          {state.error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">{state.error}</p>}
          <button disabled={pending} className="w-full rounded-xl bg-[var(--moss)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#c98aff] disabled:cursor-wait disabled:opacity-60">{pending ? "Membuat akun…" : "Daftar"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-[var(--muted)]">Sudah memiliki akun? <button type="button" onClick={onLogin} className="font-semibold text-[var(--moss)] hover:underline">Masuk</button></p>
      </section>
    </main>
  );
}
