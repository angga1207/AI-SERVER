import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextRequest } from "next/server";
import { database, ensureUserSchema } from "@/lib/db";

export const SESSION_COOKIE = "ruang-ai-session";
const SESSION_AGE_SECONDS = 60 * 60 * 24 * 7;
const scrypt = promisify(scryptCallback);

async function passwordHash(password: string, salt: string) {
  return Buffer.from(await scrypt(password, salt, 64) as Buffer).toString("base64url");
}

function credentials() {
  return {
    username: process.env.AUTH_USERNAME || "admin",
    password: process.env.AUTH_PASSWORD || "ruang-ai",
  };
}

function secret() {
  return process.env.AUTH_SECRET || `ruang-ai:${credentials().password}`;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function equal(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export async function validateCredentials(username: string, password: string) {
  const expected = credentials();
  if (equal(username, expected.username) && equal(password, expected.password)) return true;

  await ensureUserSchema();
  const result = await database().query<{ password_hash: string; password_salt: string }>(
    "SELECT password_hash, password_salt FROM app_users WHERE username = $1",
    [username.toLowerCase()],
  );
  const user = result.rows[0];
  if (!user) return false;
  return equal(await passwordHash(password, user.password_salt), user.password_hash);
}

export async function createUser(username: string, password: string) {
  const normalizedUsername = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(normalizedUsername)) {
    return { error: "Nama pengguna harus 3–32 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung." };
  }
  if (password.length < 8 || password.length > 128) return { error: "Kata sandi harus terdiri dari 8–128 karakter." };
  if (normalizedUsername === credentials().username.toLowerCase()) return { error: "Nama pengguna sudah digunakan." };

  const salt = randomBytes(16).toString("base64url");
  await ensureUserSchema();
  try {
    await database().query(
      "INSERT INTO app_users (username, password_hash, password_salt) VALUES ($1, $2, $3)",
      [normalizedUsername, await passwordHash(password, salt), salt],
    );
    return { error: "", username: normalizedUsername };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return { error: "Nama pengguna sudah digunakan." };
    throw error;
  }
}

export function createSessionToken(username: string) {
  const payload = Buffer.from(JSON.stringify({ sub: username, exp: Date.now() + SESSION_AGE_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function sessionFromToken(token?: string) {
  if (!token) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra || !equal(signature, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub?: string; exp?: number };
    return typeof data.sub === "string" && typeof data.exp === "number" && data.exp > Date.now() ? { username: data.sub } : null;
  } catch {
    return null;
  }
}

export function verifySessionToken(token?: string) { return Boolean(sessionFromToken(token)); }

export function isAuthenticatedRequest(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export function sessionFromRequest(request: NextRequest) {
  return sessionFromToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.AUTH_SECURE_COOKIE === "true",
  path: "/",
  maxAge: SESSION_AGE_SECONDS,
};
