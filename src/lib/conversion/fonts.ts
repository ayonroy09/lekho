import { BASE_PATH } from "./pdfjs";

export type BengaliFonts = { regular: Uint8Array; bold: Uint8Array };

export type BengaliFontId =
  | "hind-siliguri"
  | "kalpurush"
  | "noto-sans-bengali"
  | "noto-serif-bengali"
  | "tiro-bangla"
  | "anek-bangla"
  | "mina"
  | "baloo-da-2";

export type BengaliFontSpec = {
  id: BengaliFontId;
  /** Exact font family name written into OOXML `w:rFonts` and font table. */
  name: string;
  label: string;
  note: string;
  cssFamily: string;
  regularFile: string;
  boldFile: string;
};

export const DEFAULT_BENGALI_FONT: BengaliFontId = "hind-siliguri";
export const BENGALI_FAMILY = "Hind Siliguri";

/**
 * Bundled SIL Open Font License 1.1 Bengali fonts. Every regular/bold TTF ships in
 * `public/fonts/` so `.docx` exports embed the user's chosen typeface and render identically
 * even on systems without pre-installed Bengali fonts.
 */
export const BENGALI_FONTS: readonly BengaliFontSpec[] = [
  {
    id: "hind-siliguri",
    name: "Hind Siliguri",
    label: "হিন্দ শিলিগুড়ি (পরিষ্কার আধুনিক)",
    note: "অফিশিয়াল নোটিশ ও ঝকঝকে ডিজিটাল পাঠের জন্য",
    cssFamily: '"Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif',
    regularFile: "HindSiliguri-Regular.ttf",
    boldFile: "HindSiliguri-Bold.ttf",
  },
  {
    id: "kalpurush",
    name: "Kalpurush",
    label: "কালপুরুষ (চিরায়ত দাপ্তরিক)",
    note: "সরকারি চিঠি ও প্রজ্ঞাপনের চেনা ছাঁচ",
    cssFamily: 'var(--font-kalpurush), "Kalpurush", "Hind Siliguri", sans-serif',
    regularFile: "Kalpurush-Regular.ttf",
    boldFile: "Kalpurush-Regular.ttf",
  },
  {
    id: "noto-sans-bengali",
    name: "Noto Sans Bengali",
    label: "নোটো স্যান্স বাংলা (ইউনিভার্সাল)",
    note: "Google Noto — জটিল যুক্তাক্ষর ও বহুমুখী কাজ",
    cssFamily: '"Noto Sans Bengali", "Hind Siliguri", sans-serif',
    regularFile: "NotoSansBengali-Regular.ttf",
    boldFile: "NotoSansBengali-Bold.ttf",
  },
  {
    id: "noto-serif-bengali",
    name: "Noto Serif Bengali",
    label: "নোটো সেরিফ বাংলা (গ্রন্থ ও প্রবন্ধ)",
    note: "বই, দীর্ঘ প্রবন্ধ ও ছাপার উপযোগী ছাঁচ",
    cssFamily: '"Noto Serif Bengali", "Tiro Bangla", serif',
    regularFile: "NotoSerifBengali-Regular.ttf",
    boldFile: "NotoSerifBengali-Bold.ttf",
  },
  {
    id: "tiro-bangla",
    name: "Tiro Bangla",
    label: "তিরো বাংলা (সম্পাদকীয় সেরিফ)",
    note: "সাহিত্য, সাময়িকী ও পরিশীলিত শিরোনামের জন্য",
    cssFamily: '"Tiro Bangla", "Noto Serif Bengali", serif',
    regularFile: "TiroBangla-Regular.ttf",
    boldFile: "TiroBangla-Regular.ttf",
  },
  {
    id: "anek-bangla",
    name: "Anek Bangla",
    label: "অনেক বাংলা (সমসাময়িক জ্যামিতিক)",
    note: "Ek Type — আধুনিক স্লাইড ও রিপোর্টের জন্য",
    cssFamily: '"Anek Bangla", "Hind Siliguri", sans-serif',
    regularFile: "AnekBangla-Regular.ttf",
    boldFile: "AnekBangla-Bold.ttf",
  },
  {
    id: "mina",
    name: "Mina",
    label: "মীনা (নান্দনিক ও খোলামেলা)",
    note: "সহজপাঠ্য চিঠি ও নোটের জন্য প্রশস্ত গড়ন",
    cssFamily: '"Mina", "Hind Siliguri", sans-serif',
    regularFile: "Mina-Regular.ttf",
    boldFile: "Mina-Bold.ttf",
  },
  {
    id: "baloo-da-2",
    name: "Baloo Da 2",
    label: "বালু দা ২ (উৎসব ও শিরোনাম)",
    note: "পোস্টার, ব্যানার ও দৃষ্টিনন্দন শিরোনামের জন্য",
    cssFamily: '"Baloo Da 2", "Hind Siliguri", sans-serif',
    regularFile: "BalooDa2-Regular.ttf",
    boldFile: "BalooDa2-Bold.ttf",
  },
] as const;

export function getBengaliFont(fontId?: BengaliFontId | string): BengaliFontSpec {
  return BENGALI_FONTS.find((entry) => entry.id === fontId) ?? BENGALI_FONTS[0];
}

const cache = new Map<BengaliFontId, Promise<BengaliFonts | null>>();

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
 * Loads Regular + Bold TrueType font binaries (SIL OFL) so the exported `.docx` embeds the
 * selected Bengali typeface and keeps conjuncts intact even on devices without Bengali fonts.
 */
export function loadBengaliFonts(fontId: BengaliFontId = DEFAULT_BENGALI_FONT): Promise<BengaliFonts | null> {
  const spec = getBengaliFont(fontId);
  let pending = cache.get(spec.id);
  if (!pending) {
    pending = (async () => {
      const regular = await load(spec.regularFile);
      const bold =
        spec.boldFile === spec.regularFile ? regular : await load(spec.boldFile);
      if (regular) return { regular, bold: bold ?? regular };
      if (spec.id !== DEFAULT_BENGALI_FONT) return loadBengaliFonts(DEFAULT_BENGALI_FONT);
      return null;
    })();
    cache.set(spec.id, pending);
  }
  return pending;
}
