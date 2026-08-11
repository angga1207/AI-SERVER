import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/auth";
import { createConversation, listConversations } from "@/lib/conversations";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  try {
    return NextResponse.json({ conversations: await listConversations(session.username) });
  } catch {
    return NextResponse.json({ error: "Riwayat percakapan tidak dapat dibaca dari PostgreSQL." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  try {
    return NextResponse.json({ conversation: await createConversation(session.username) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Percakapan baru tidak dapat dibuat." }, { status: 503 });
  }
}
