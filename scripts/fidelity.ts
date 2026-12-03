/**
 * Renders a PDF, converts it through the same pipeline the app uses, and then shows what the Word
 * file actually contains next to the page it came from. This is the check that answers "does the
 * conversion match the paper", which no unit test can.
 *
 *   npx tsx scripts/fidelity.ts scan.pdf --out .fidelity --reference expected.txt
 *
 * Pages are rastered with PyMuPDF (python3 + pymupdf), OCR runs through tesseract.js with the
 * bundles in public/, and the Word file is unpacked to HTML so a browser can show it.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import JSZip from "jszip";
import { createWorker, PSM } from "tesseract.js";
import type { ExtractedPage } from "../src/lib/conversion/extract";
import { buildBlocks, type Block } from "../src/lib/conversion/layout";
import { buildDocx } from "../src/lib/conversion/docx";
import { PASSES, pageScore, readTables, toLines } from "../src/lib/conversion/ocr";
import { detectTables } from "../src/lib/conversion/rules";

const args = process.argv.slice(2);
const input = args.find((arg) => !arg.startsWith("--"));
const flag = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
if (!input) {
  console.error("usage: npx tsx scripts/fidelity.ts page.pdf [--out dir] [--reference file.txt] [--dpi 144]");
  process.exit(2);
}
const pdfPath: string = input;

const outDir = resolve(flag("out") ?? ".fidelity");
const reference = flag("reference");
const tableReference = flag("table-reference");
const dpi = Number(flag("dpi") ?? 144);
const workDir = join(outDir, "pages");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });

/** PyMuPDF gives us a PNG and the grey levels of the same render, which the rule detector needs. */
function renderPages(path: string): Array<{ png: string; gray: string; width: number; height: number; pageWidth: number; pageHeight: number }> {
  const script = `
import pymupdf, json, sys
pdf, dpi, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
doc = pymupdf.open(pdf)
pages = []
for index, page in enumerate(doc):
    pix = page.get_pixmap(dpi=dpi)
    png = f"{out}/page{index + 1}.png"
    pix.save(png)
    gray = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
    open(f"{out}/page{index + 1}.gray", "wb").write(gray.samples)
    pages.append({"png": png, "gray": f"{out}/page{index + 1}.gray", "width": gray.width, "height": gray.height,
                  "pageWidth": page.rect.width, "pageHeight": page.rect.height})
print(json.dumps(pages))
`;
  const raw = execFileSync("python3", ["-c", script, path, String(dpi), workDir], { encoding: "utf8" });
  return JSON.parse(raw.trim().split("\n").pop() ?? "[]");
}

const pages = renderPages(pdfPath);
const scale = dpi / 72;
console.log(`rendered ${pages.length} page(s) at ${dpi} dpi`);

const worker = await createWorker(["ben", "eng"], 1, {
  langPath: resolve("public/tessdata"),
  cacheMethod: "none",
  gzip: false,
  logger: () => {},
});
await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });

/** Cuts a rectangle out of the page at the same scale the browser renders at. */
function cropPage(source: string, rect: { x: number; y: number; width: number; height: number }, target: string, page: number): void {
  const script = `
import pymupdf, sys
pdf, out, x, y, w, h, dpi, page = sys.argv[1], sys.argv[2], *[float(v) for v in sys.argv[3:7]], int(sys.argv[7]), int(sys.argv[8])
doc = pymupdf.open(pdf)
clip = pymupdf.Rect(x, y, x + w, y + h)
pix = doc[page].get_pixmap(clip=clip, matrix=pymupdf.Matrix(dpi / 72, dpi / 72))
pix.save(out)
`;
  execFileSync("python3", [
    "-c",
    script,
    pdfPath,
    target,
    String(rect.x),
    String(rect.y),
    String(rect.width),
    String(rect.height),
    String(dpi),
    String(page),
  ]);
}

const extracted: ExtractedPage[] = [];
for (let index = 0; index < pages.length; index += 1) {
  const page = pages[index];
  // The same passes and the same choice the app makes, so this measures the shipping behaviour.
  let data: Awaited<ReturnType<typeof worker.recognize>>["data"] | null = null;
  let bestCoverage = 0;
  let bestGood = false;
  for (const pass of PASSES.slice(0, 2)) {
    await worker.setParameters(pass.options as never);
    const { data: read } = await worker.recognize(page.png, {}, { blocks: true });
    const text = toLines(read, page.height).map((line) => line.text).join("\n");
    const score = pageScore(text, Math.round(read.confidence ?? 0));
    const better = !data || (score.good && !bestGood) || (score.good === bestGood && score.coverage > bestCoverage * 1.03);
    if (better) {
      data = read;
      bestCoverage = score.coverage;
      bestGood = score.good;
    }
  }
  if (!data) throw new Error(`page ${index + 1} produced no reading`);
  await worker.setParameters(PASSES[0].options as never);
  const gray = new Uint8Array(readFileSync(page.gray));
  const lines = toLines(data, page.height);
  const grids = detectTables({ data: gray, width: page.width, height: page.height }, dpi / 72);
  const tables = await readTables(grids, data, async (rect) => {
    // Sparse text over the crop: the cell contents instead of a page-shaped guess.
    await worker.setParameters({ tessedit_pageseg_mode: 11 as unknown as PSM, preserve_interword_spaces: "1" });
    // The grid is in canvas pixels at the render scale; the page is measured in points.
    const points = { x: rect.x / scale, y: rect.y / scale, width: rect.width / scale, height: rect.height / scale };
    const target = join(workDir, `table-${index + 1}-${Math.round(rect.x)}-${Math.round(rect.y)}.png`);
    cropPage(pdfPath, points, target, index);
    const crop = await worker.recognize(target, {}, { blocks: true });
    await worker.setParameters(PASSES[0].options as never);
    return { data, x: rect.x, y: rect.y, pending: Promise.resolve(crop.data) };
  });
  const text = lines.map((line) => line.text).join("\n");
  extracted.push({
    number: index + 1,
    width: page.pageWidth,
    height: page.pageHeight,
    lines,
    text,
    source: "ocr",
    quality: lines.length > 0 ? "clean" : "empty",
    chars: text.length,
    words: text.split(/\s+/).filter(Boolean).length,
    left: 56,
    right: page.pageWidth - 56,
    confidence: Math.round(data.confidence ?? 0),
    tables,
  });
  console.log(
    `page ${index + 1}: conf ${Math.round(data.confidence ?? 0)} · ${lines.length} lines · ${text.split(/\s+/).filter(Boolean).length} words · ${tables.length} drawn table(s)` +
      tables.map((table) => ` [${table.rows}×${table.cols}]`).join(""),
  );
}
await worker.terminate();

const blocksByPage: Block[][] = extracted.map((page) => buildBlocks(page).blocks);
const { buffer, paragraphs, tables } = await buildDocx({
  filename: "converted.docx",
  pages: extracted,
  blocksByPage,
});
const docx = Buffer.from(await buffer.arrayBuffer());
writeFileSync(join(outDir, "converted.docx"), docx);
console.log(`docx: ${paragraphs} paragraphs, ${tables} tables, ${(docx.length / 1024).toFixed(0)} KB`);

/** Unpacks the Word file and draws it as HTML, so the check reads the file Word will open. */
type DocxContents = {
  html: string;
  text: string;
  tables: number[][];
  /** Each table's cells, row by row, as they sit in the Word file. */
  cellText: string[][][];
};

async function docxToHtml(bytes: Buffer): Promise<DocxContents> {
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")!.async("string");
  const body = xml.slice(xml.indexOf("<w:body>"), xml.indexOf("</w:body>"));
  const escape = (value: string): string =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const runsOf = (paragraph: string): string => {
    const pieces: string[] = [];
    for (const match of paragraph.matchAll(/<w:r>(.*?)<\/w:r>/gs)) {
      const text = [...match[1].matchAll(/<w:t(?:\s[^>]*)?>(.*?)<\/w:t>/gs)].map((found) => found[1]).join("");
      const bold = /<w:b\/>|<w:b /.test(match[1]);
      if (!text) continue;
      pieces.push(bold ? `<strong>${escape(text)}</strong>` : escape(text));
    }
    return pieces.join("");
  };
  const seenTables: number[][] = [];
  const cellText: string[][][] = [];
  const renderCell = (cell: string): string => {
    const span = Number(/<w:gridSpan w:val="(\d+)"/.exec(cell)?.[1] ?? 1);
    const vMerge = /<w:vMerge(?: w:val="restart")?\/>/.test(cell);
    const paragraphs = [...cell.matchAll(/<w:p[ >](.*?)<\/w:p>/gs)].map((found) => runsOf(`<w:r>${found[1]}</w:r>`)).join("<br>");
    return `<td colspan="${span}" class="${vMerge ? "merge" : ""}">${paragraphs}</td>`;
  };
  const renderRow = (row: string): string => {
    const cells = [...row.matchAll(/<w:tc>(.*?)<\/w:tc>/gs)].map((found) => renderCell(found[1]));
    seenTables[seenTables.length - 1]?.push(cells.length);
    return `<tr>${cells.join("")}</tr>`;
  };
  let html = "";
  for (const match of body.matchAll(/<w:p[ >](.*?)<\/w:p>|<w:tbl>(.*?)<\/w:tbl>/gs)) {
    if (match[1] !== undefined) {
      const align = /<w:jc w:val="(\w+)"/.exec(match[1])?.[1] ?? "left";
      const text = runsOf(match[1]);
      if (text.trim()) html += `<p class="a-${align}">${text}</p>`;
      else html += `<p>&nbsp;</p>`;
    } else {
      seenTables.push([]);
      cellText.push([]);
      const rows = [...match[2].matchAll(/<w:tr[ >](.*?)<\/w:tr>/gs)].map((found) => renderRow(found[1]));
      for (const row of match[2].matchAll(/<w:tr[ >](.*?)<\/w:tr>/gs)) {
        const cells = [...row[1].matchAll(/<w:tc>(.*?)<\/w:tc>/gs)].map((cell) =>
          [...cell[1].matchAll(/<w:t(?:\s[^>]*)?>(.*?)<\/w:t>/gs)]
            .map((piece) => piece[1])
            .join("")
            .trim(),
        );
        cellText[cellText.length - 1].push(cells);
      }
      html += `<table>${rows.join("")}</table>`;
    }
  }
  const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>(.*?)<\/w:t>/gs)].map((found) => found[1]).join(" ");
  return { html, text, tables: seenTables, cellText };
}

const rendered = await docxToHtml(docx);
const fontDir = resolve("public/fonts");
const pageCss = `
  @font-face { font-family: "Hind Siliguri"; src: url("file://${fontDir}/HindSiliguri-Regular.ttf"); font-weight: 400; }
  @font-face { font-family: "Hind Siliguri"; src: url("file://${fontDir}/HindSiliguri-Bold.ttf"); font-weight: 700; }
  body { margin: 0; background: #ddd; font-family: "Hind Siliguri", sans-serif; }
  .page { width: 794px; min-height: 1123px; margin: 0 auto; background: #fff; padding: 60px 56px; box-sizing: border-box; font-size: 15px; line-height: 1.55; }
  p { margin: 0 0 8px; }
  .a-center { text-align: center; } .a-right { text-align: right; } .a-justify { text-align: justify; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; }
  td { border: 1px solid #333; padding: 4px 8px; font-size: 14px; vertical-align: top; }
  tr:first-child td { font-weight: 700; }
`;
writeFileSync(
  join(outDir, "converted.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>converted</title><style>${pageCss}</style></head><body><div class="page">${rendered.html}</div></body></html>`,
);

writeFileSync(
  join(outDir, "side-by-side.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>side by side</title><style>
  body { margin: 0; background: #e9e9e9; display: flex; gap: 16px; padding: 16px; align-items: flex-start; }
  .col { flex: 1; }
  .col h2 { font: 600 13px system-ui; margin: 0 0 8px; color: #333; }
  .col img { width: 100%; border: 1px solid #bbb; background: #fff; }
  iframe { width: 100%; height: 1200px; border: 1px solid #bbb; background: #fff; }
  ${pageCss}
  </style></head><body>
  ${pages.map((page, index) => `<div class="col"><h2>page ${index + 1} — original</h2><img src="file://${page.png}" alt="page ${index + 1}"></div>`).join("")}
  <div class="col"><h2>converted .docx</h2><iframe src="./converted.html" title="converted"></iframe></div>
  </body></html>`,
);

// Score: compare the converted text with a checked reference when one is supplied.
function words(value: string): string[] {
  return value.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}

function similarity(expected: string[], actual: string[]): number {
  // Longest common subsequence on words: order matters, extra words cost less than missing ones.
  const table = Array.from({ length: expected.length + 1 }, () => new Uint16Array(actual.length + 1));
  for (let i = 1; i <= expected.length; i += 1) {
    for (let j = 1; j <= actual.length; j += 1) {
      table[i][j] = expected[i - 1] === actual[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1]);
    }
  }
  return expected.length === 0 ? 0 : table[expected.length][actual.length] / expected.length;
}

const report: Record<string, unknown> = {
  pages: extracted.length,
  tables: rendered.tables.map((rowCounts) => ({ rows: rowCounts.length, cells: rowCounts })),
  textChars: [...rendered.text].length,
};
if (tableReference) {
  // One line per expected cell, tab-separated columns. This is the score that answers "are the
  // boxes right": a cell either holds the text the paper prints or it does not.
  const expectedRows = readFileSync(resolve(tableReference), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("\t").map((cell) => cell.trim()));
  const produced = rendered.cellText.flatMap((table) => table.map((row) => row.filter(Boolean)));
  let matched = 0;
  const missing: string[] = [];
  for (const row of expectedRows) {
    for (const cell of row) {
      const found = produced.some((rowCells) => rowCells.some((text) => text === cell));
      if (found) matched += 1;
      else missing.push(cell);
    }
  }
  const total = expectedRows.flat().length;
  const percent = Number(((matched / total) * 100).toFixed(1));
  report.tableCells = { matched, total, percent };
  console.log(`table cells exactly as the paper prints them: ${matched}/${total} (${percent}%)`);
  if (missing.length > 0) console.log(`  missing: ${missing.join(" · ")}`);
}
if (reference) {
  const expected = words(readFileSync(resolve(reference), "utf8"));
  const actual = words(rendered.text);
  report.wordMatch = Number((similarity(expected, actual) * 100).toFixed(1));
  console.log(`word match against reference: ${report.wordMatch}% (${actual.length} words produced, ${expected.length} expected)`);
}
writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2));
console.log(`wrote ${outDir}/side-by-side.html, converted.docx, report.json`);
