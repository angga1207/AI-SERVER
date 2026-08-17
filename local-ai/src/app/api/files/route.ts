import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/auth";
import type { ChatAttachment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 80_000;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "jsonl", "xml", "yaml", "yml", "html", "css",
  "js", "jsx", "ts", "tsx", "py", "java", "go", "rs", "sql", "log", "ini", "toml", "sh",
]);

function extension(name: string) {
  return name.toLowerCase().split(".").pop() || "";
}

function cleanText(text: string) {
  const normalized = text.replace(/\0/g, "").trim();
  if (normalized.length <= MAX_EXTRACTED_CHARS) return normalized;
  return `${normalized.slice(0, MAX_EXTRACTED_CHARS)}\n\n[Isi dipotong karena file terlalu panjang]`;
}

async function extractDocument(file: File, bytes: Buffer): Promise<string> {
  const ext = extension(file.name);
  if (ext === "pdf" || file.type === "application/pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try { return cleanText((await parser.getText()).text); }
    finally { await parser.destroy(); }
  }
  if (ext === "docx" || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const mammoth = await import("mammoth");
    return cleanText((await mammoth.extractRawText({ buffer: bytes })).value);
  }
  if (ext === "xlsx" || file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    const { default: readExcelFile } = await import("read-excel-file/node");
    const sheets = await readExcelFile(bytes);
    const sections = sheets.map((sheet) => {
      const rows = sheet.data.map((row) =>
        row.map((value) => {
          if (value instanceof Date) return value.toISOString();
          return String(value ?? "").replace(/\t/g, " ");
        }).join("\t"),
      );
      return `## Sheet: ${sheet.sheet}\n${rows.join("\n")}`;
    });
    return cleanText(sections.join("\n\n"));
  }
  if (TEXT_EXTENSIONS.has(ext) || file.type.startsWith("text/")) {
    return cleanText(new TextDecoder("utf-8", { fatal: false }).decode(bytes));
  }
  throw new Error("Format file belum didukung. Gunakan gambar, PDF, DOCX, Excel, CSV, JSON, atau file teks/kode.");
}

export async function POST(request: NextRequest) {
  if (!sessionFromRequest(request)) return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
    if (!file.size) return NextResponse.json({ error: "File kosong." }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Ukuran file maksimal 10 MB." }, { status: 413 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const isImage = IMAGE_TYPES.has(file.type);
    const content = isImage ? bytes.toString("base64") : await extractDocument(file, bytes);
    if (!content) return NextResponse.json({ error: "Tidak ada teks yang dapat dibaca dari file ini." }, { status: 422 });

    const attachment: ChatAttachment = {
      id: crypto.randomUUID(), name: file.name.slice(0, 180), mimeType: file.type || "application/octet-stream",
      size: file.size, kind: isImage ? "image" : "document", content,
    };
    return NextResponse.json({ attachment });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "File gagal diproses." }, { status: 400 });
  }
}
