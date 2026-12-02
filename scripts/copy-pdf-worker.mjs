import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();

/** Runs of the site must not depend on a CDN: OCR would fail on a locked-down network. */
const assets = [
  ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdf.worker.min.mjs"],
  ["node_modules/tesseract.js/dist/worker.min.js", "public/tesseract/worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "public/tesseract/tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "public/tesseract/tesseract-core-lstm.wasm.js"],
];

for (const [source, target] of assets) {
  const from = join(root, source);
  if (!existsSync(from)) {
    console.warn(`${source} not found; run npm install first`);
    continue;
  }
  const to = join(root, target);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`${source.split("/")[1]} -> ${target}`);
}
