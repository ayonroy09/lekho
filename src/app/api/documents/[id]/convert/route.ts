import { NextResponse } from "next/server";
import { ConversionError } from "@/lib/conversion";
import { convertDocument, documentExists } from "@/lib/documents";
import type { SourceMode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const SOURCE_MODES: SourceMode[] = ["auto", "unicode", "bijoy"];

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!documentExists(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { source?: string };
  const source = SOURCE_MODES.includes(body.source as SourceMode) ? (body.source as SourceMode) : undefined;

  try {
    const document = await convertDocument(id, source);
    return NextResponse.json({ document });
  } catch (error) {
    if (error instanceof ConversionError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 422 });
    }
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("Conversion failed", error);
    return NextResponse.json({ error: "রূপান্তর ব্যর্থ হয়েছে।" }, { status: 500 });
  }
}
