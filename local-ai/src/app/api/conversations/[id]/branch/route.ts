import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/auth";
import { branchConversation } from "@/lib/conversations";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "ID percakapan tidak valid." }, { status: 400 });
  try {
    const body = await request.json() as { messageId?: string };
    if (!body.messageId || !/^[0-9a-f-]{36}$/i.test(body.messageId)) {
      return NextResponse.json({ error: "ID prompt tidak valid." }, { status: 400 });
    }
    const conversation = await branchConversation(session.username, id, body.messageId);
    return conversation
      ? NextResponse.json({ conversation }, { status: 201 })
      : NextResponse.json({ error: "Prompt tidak ditemukan." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Percakapan tidak dapat dicabangkan." }, { status: 503 });
  }
}
