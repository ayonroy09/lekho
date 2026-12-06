import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

/**
 * Ships-with-the-repo check for the static export. It serves out/ the way GitHub Pages does and
 * proves the pages, the pdf.js worker and the client chunks all load without a server runtime.
 * Run `npm run build` first (npm run test:e2e does it for you).
 */

const ROOT = join(process.cwd(), "out");
/** GitHub Pages serves a project site under /<repo>/, and `next build` bakes that into every URL
 *  when NEXT_PUBLIC_BASE_PATH is set. Strip it here so the check reproduces the deployed layout. */
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  let pathname = decodeURIComponent(url.pathname);
  if (BASE_PATH) {
    if (pathname !== BASE_PATH && !pathname.startsWith(`${BASE_PATH}/`)) {
      response.writeHead(404, { "content-type": TYPES[".html"] });
      response.end(await readFile(join(ROOT, "404.html"), "utf8").catch(() => "not found"));
      return;
    }
    pathname = pathname.slice(BASE_PATH.length) || "/";
  }
  let path = normalize(join(ROOT, pathname));
  if (!path.startsWith(ROOT)) {
    response.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(path)).isDirectory()) path = join(path, "index.html");
  } catch {
    response.writeHead(404, { "content-type": TYPES[".html"] });
    response.end(await readFile(join(ROOT, "404.html"), "utf8").catch(() => "not found"));
    return;
  }
  try {
    const body = await readFile(path);
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": "text/plain" }).end("not found");
  }
});

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

await new Promise<void>((resolve) => server.listen(3210, "127.0.0.1", resolve));
const base = "http://127.0.0.1:3210";
const site = `${base}${BASE_PATH}`;

try {
  const home = await fetch(`${site}/`);
  const homeHtml = await home.text();
  check("home page is served", home.status === 200, `status ${home.status}`);
  check(
    "home page carries the workbench heading",
    homeHtml.includes("বাংলা PDF") && homeHtml.includes("বেছে নিন"),
  );
  check("home page ships the upload control", /type="file"/.test(homeHtml));
  check("home page offers the batch queue", homeHtml.includes("ব্যাচ রূপান্তর") || homeHtml.includes("অনেক নথি"));

  for (const route of ["/studio/", "/library/", "/tools/", "/credits/", "/share/"]) {
    const response = await fetch(`${site}${route}`);
    check(`${route} is served`, response.status === 200, `status ${response.status}`);
  }

  const worker = await fetch(`${site}/pdf.worker.min.mjs`);
  const workerBody = await worker.text();
  check("pdf.js worker is published", worker.status === 200 && workerBody.length > 100_000, `${workerBody.length} bytes`);

  for (const fontFile of ["HindSiliguri-Regular.ttf", "Kalpurush-Regular.ttf", "NotoSansBengali-Regular.ttf", "NotoSerifBengali-Regular.ttf"]) {
    const fontRes = await fetch(`${site}/fonts/${fontFile}`);
    const fontBytes = await fontRes.arrayBuffer();
    check(`font ${fontFile} is published`, fontRes.status === 200 && fontBytes.byteLength > 50_000, `${fontBytes.byteLength} bytes`);
  }

  const scripts = [...homeHtml.matchAll(/src="([^"]+\.js)"/g)].map((match) => match[1]);
  check("home page references client chunks", scripts.length > 0);
  for (const script of scripts.slice(0, 4)) {
    const response = await fetch(`${base}${script}`);
    check(`chunk ${script.split("/").pop()} loads`, response.status === 200, `status ${response.status}`);
  }

  const code = await Promise.all(scripts.map((script) => fetch(`${base}${script}`).then((response) => response.text())));
  check("no leftover API calls in the client bundle", !(homeHtml + code.join("")).includes("/api/documents"));

  const missing = await fetch(`${site}/nope/`);
  check("unknown route returns 404", missing.status === 404, `status ${missing.status}`);
} finally {
  server.close();
}

console.log(failures === 0 ? "\nStatic export checks passed." : `\n${failures} static export check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
