import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/auth";
import { deleteConversation } from "@/lib/conversations";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "ID percakapan tidak valid." }, { status: 400 });
  try {
    const deleted = await deleteConversation(session.username, id);
    return deleted ? NextResponse.json({ deleted: true }) : NextResponse.json({ error: "Percakapan tidak ditemukan." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Percakapan tidak dapat dihapus." }, { status: 503 });
  }
}
