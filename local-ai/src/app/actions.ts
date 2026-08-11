"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSessionToken, createUser, SESSION_COOKIE, sessionCookieOptions, validateCredentials } from "@/lib/auth";

export interface LoginState { error: string }

export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  try {
    if (!await validateCredentials(username, password)) return { error: "Nama pengguna atau kata sandi salah." };
  } catch {
    return { error: "Database pengguna tidak dapat dihubungi." };
  }

  (await cookies()).set(SESSION_COOKIE, createSessionToken(username), sessionCookieOptions);
  redirect("/");
}

export async function register(_: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("passwordConfirmation") || "");
  if (password !== confirmation) return { error: "Konfirmasi kata sandi tidak cocok." };

  try {
    const result = await createUser(username, password);
    if (result.error) return { error: result.error };
    (await cookies()).set(SESSION_COOKIE, createSessionToken(result.username!), sessionCookieOptions);
  } catch {
    return { error: "Akun belum dapat dibuat. Periksa koneksi PostgreSQL pada server." };
  }
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
