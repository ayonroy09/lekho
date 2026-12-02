import { NextResponse } from "next/server";
import { createDocument, listDocuments, toPublic } from "@/lib/documents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 20 * 1024 * 1024;

export async function GET() {
  return NextResponse.json({ documents: listDocuments() });
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a multipart upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "PDF ফাইল নির্বাচন করুন।" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "ফাইলটি ২০ MB-এর বেশি।" }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return NextResponse.json({ error: "এটি PDF ফাইল নয়।" }, { status: 415 });
  }

  const row = await createDocument(file.name, bytes);
  return NextResponse.json({ document: toPublic(row) }, { status: 201 });
}
