import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { documentExists, findDocument } from "@/lib/documents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!documentExists(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const row = findDocument(id);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const bytes = await readFile(row.storedPath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${id}.pdf"`,
        "Cache-Control": "private, max-age=600",
      },
    });
  } catch {
    return NextResponse.json({ error: "ফাইলটি খুঁজে পাওয়া যায়নি।" }, { status: 404 });
  }
}
