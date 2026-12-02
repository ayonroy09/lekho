import { NextResponse } from "next/server";
import { documentExists, findDocument, findPages, toPublic } from "@/lib/documents";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!documentExists(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const row = findDocument(id);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    document: toPublic(row),
    pages: findPages(id).map((page) => ({
      pageNumber: page.pageNumber,
      text: page.text,
      source: page.source,
      quality: page.quality,
      lines: page.lines,
      words: page.words,
      tables: page.tables,
      note: page.note,
    })),
  });
}
