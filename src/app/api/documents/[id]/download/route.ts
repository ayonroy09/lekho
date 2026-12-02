import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { documentExists, findDocument } from "@/lib/documents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!documentExists(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const row = findDocument(id);
  if (!row?.docxPath) return NextResponse.json({ error: "এখনো রূপান্তর হয়নি।" }, { status: 404 });

  try {
    const bytes = await readFile(row.docxPath);
    const base = row.filename.replace(/\.pdf$/i, "") || "lekho";
    const ascii = `${base.replace(/[^\x20-\x7E]/g, "-").replace(/["\\]/g, "") || "lekho"}.docx`;
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(`${base}.docx`)}`,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "ফাইলটি খুঁজে পাওয়া যায়নি।" }, { status: 404 });
  }
}
