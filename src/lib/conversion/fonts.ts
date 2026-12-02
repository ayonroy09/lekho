import { BASE_PATH } from "./pdfjs";

export type BengaliFonts = { regular: Uint8Array; bold: Uint8Array };

export const BENGALI_FAMILY = "Hind Siliguri";

let cache: Promise<BengaliFonts | null> | null = null;

async function load(name: string): Promise<Uint8Array | null> {
  // In the browser the files ship with the site; in Node (tests, scripts) they are read from public/.
  try {
    const response = await fetch(`${BASE_PATH}/fonts/${name}`);
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
  } catch {
    // no server to ask: fall through to the file system
  }
  try {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    return new Uint8Array(await readFile(join(process.cwd(), "public", "fonts", name)));
  } catch {
    return null;
  }
}

/**
 * Hind Siliguri (SIL Open Font License) travels inside the .docx, so a Word file converted here
 * shows correct Bengali conjuncts on a machine that never installed a Bengali font.
 */
export function loadBengaliFonts(): Promise<BengaliFonts | null> {
  if (!cache) {
    cache = (async () => {
      const [regular, bold] = await Promise.all([
        load("HindSiliguri-Regular.ttf"),
        load("HindSiliguri-Bold.ttf"),
      ]);
      return regular ? { regular, bold: bold ?? regular } : null;
    })();
  }
  return cache;
}
