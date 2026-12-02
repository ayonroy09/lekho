/**
 * End-to-end check against the real HTTP API and a throwaway SQLite store.
 * Run after `npm run build`: npm run test:e2e
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";

const PORT = 3217;
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(join(tmpdir(), "lekho-e2e-"));
const fixture = readFileSync("tests/fixtures/bangla-sample.pdf");

if (!existsSync(".next/BUILD_ID")) {
  console.error("Run `npm run build` before the end-to-end check.");
  process.exit(1);
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  env: { ...process.env, LEKHO_DATA_DIR: dataDir },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
server.stdout.on("data", (chunk) => (serverOutput += chunk.toString()));
server.stderr.on("data", (chunk) => (serverOutput += chunk.toString()));

function stop() {
  try {
    server.kill("SIGTERM");
  } catch {
    // already stopped
  }
  rmSync(dataDir, { recursive: true, force: true });
}

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Server did not start on ${PORT}\n${serverOutput}`);
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Check failed: ${message}`);
  console.log(`  ok  ${message}`);
}

try {
  await waitForServer();
  console.log(`Server ready on ${BASE} (data: ${dataDir})`);

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(fixture)], { type: "application/pdf" }), "bangla-sample.pdf");

  const uploadResponse = await fetch(`${BASE}/api/documents`, { method: "POST", body: form });
  check(uploadResponse.status === 201, "POST /api/documents creates a document");
  const uploaded = (await uploadResponse.json()) as { document: { id: string; status: string } };
  check(uploaded.document.status === "uploaded", "new document starts as uploaded");

  const convertResponse = await fetch(`${BASE}/api/documents/${uploaded.document.id}/convert`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "auto" }),
  });
  const converted = (await convertResponse.json()) as {
    document: {
      status: string;
      source: string;
      stats: { pages: number; words: number; tables: number };
      report: { pages: Array<{ page: number; blocks?: Array<{ kind: string }> }> };
    };
    error?: string;
  };
  check(convertResponse.ok, `conversion succeeds${converted.error ? ` (${converted.error})` : ""}`);
  check(converted.document.status === "ready", "document is ready after conversion");
  check(converted.document.stats.pages === 2, "both pages are counted");
  check(converted.document.stats.words >= 30, "Bengali words are counted");
  check(converted.document.stats.tables === 1, "the table is detected");
  check(
    converted.document.report.pages[0]?.blocks?.some((block) => block.kind === "table") ?? false,
    "the stored report carries the structural blocks",
  );

  const downloadResponse = await fetch(`${BASE}/api/documents/${uploaded.document.id}/download`);
  check(downloadResponse.ok, "GET /download returns the Word file");
  check(
    downloadResponse.headers.get("content-type")?.includes("wordprocessingml") ?? false,
    "download has the DOCX content type",
  );
  const docx = Buffer.from(await downloadResponse.arrayBuffer());
  const zip = await JSZip.loadAsync(docx);
  const xml = await zip.file("word/document.xml")?.async("string");
  check(Boolean(xml), "the DOCX is a real Open XML package");
  check(xml?.includes("সমাচার দিবস") ?? false, "Bengali heading survives in document.xml");
  check(/<w:tbl>/.test(xml ?? ""), "the table is a real Word table");
  check(/w:cs="Nirmala UI"/.test(xml ?? ""), "complex-script font is set for Bengali");

  const listResponse = await fetch(`${BASE}/api/documents`);
  const list = (await listResponse.json()) as { documents: Array<{ id: string }> };
  check(list.documents.some((entry) => entry.id === uploaded.document.id), "history is read back from SQLite");

  const detailResponse = await fetch(`${BASE}/api/documents/${uploaded.document.id}`);
  const detail = (await detailResponse.json()) as { pages: Array<{ text: string }> };
  check(detail.pages[0]?.text.includes("রফিকুল ইসলাম") ?? false, "page text is served from the database");

  const badResponse = await fetch(`${BASE}/api/documents`, {
    method: "POST",
    body: (() => {
      const bad = new FormData();
      bad.append("file", new Blob([new TextEncoder().encode("not a pdf")], { type: "application/pdf" }), "x.pdf");
      return bad;
    })(),
  });
  check(badResponse.status === 415, "non-PDF uploads are rejected");

  console.log("\nAPI end-to-end check passed.");
  process.exitCode = 0;
} catch (error) {
  console.error(`\nAPI end-to-end check failed: ${(error as Error).message}`);
  console.error(serverOutput.slice(-1500));
  process.exitCode = 1;
} finally {
  stop();
}
