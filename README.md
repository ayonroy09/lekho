# লেখো · Lekho

**All-in-one Bengali PDF→Word, OCR, font studio, and language workspace — running 100% inside your browser.**

🌐 **Live app:** <https://ayonroy09.github.io/lekho/>

> **এক নজরে (বাংলায়):**
> স্ক্যান করা কিংবা পুরোনো বিজয় (`SutonnyMJ`) ফন্টের বাংলা PDF-কে নির্ভুল টেবিল ও ছবিসহ এডিটেবল Word (`.docx`) ফাইলে রূপান্তর করুন — কোনো ফাইল সার্ভারে আপলোড না করেই। পাশাপাশি একই ওয়েব অ্যাপেই পাচ্ছেন ৮টি ওপেন-সোর্স বাংলা ফন্ট প্রিভিউ ও এম্বেডিং, অভ্র-ধাঁচের ফোনেটিক টাইপিং, বাংলা একাডেমি রীতি মেনে বানান যাচাই, বিজয় ↔ ইউনিকোড কনভার্টার, ভয়েস টাইপিং, টেক্সট-টু-স্পিচ ও অনুবাদ।

---

## What Lekho Does

### 1. PDF → Word (`.docx`) & Scanned Bengali OCR
- **Hybrid PDF Extraction + OCR (`src/lib/conversion/`):** Reads clean Unicode PDFs directly, repairs legacy SutonnyMJ/Bijoy ANSI glyphs (`bijoy.ts`, `classify.ts`), and automatically switches to high-resolution **Tesseract.js (`ben+eng`)** OCR when pages are scanned or have broken glyph encodings.
- **Ruled Table Reconstruction (`rules.ts`, `ocr.ts`):** Detects ruled tables (`rowSpan`/`colSpan` merged cells, headers, email/division columns), crops individual cells cleanly, underlines/border-masks noisy scans, and builds real Word tables (`docx`) rather than broken tab-separated paragraphs.
- **Side-by-Side Proof Sheet & Export (`studio.tsx`, `export-bar.tsx`):** Inspect the original rendered PDF page alongside the structured preview (`StructurePreview`), fix spelling in place (`ProofReader`), or export as `.docx`, Markdown (`.md`), EPUB (`.epub`), or a self-contained `#d=` share link.

### 2. Selectable Open-Source Bengali Fonts (`SIL OFL 1.1`)
Every font ships inside the app (`@fontsource/*` CSS + `public/fonts/*.ttf`), updates the UI preview live (`FontPicker`), and embeds **Regular + Bold** TrueType binaries directly inside generated `.docx` files so Bengali conjuncts render reliably even on devices without Bengali system fonts installed:
- **Hind Siliguri** (`hind-siliguri`) — Default clean geometric body & office notices
- **Kalpurush** (`kalpurush`) — Traditional Bangladeshi government & editorial face
- **Noto Sans Bengali** (`noto-sans-bengali`) — Google Noto multi-weight universal sans
- **Noto Serif Bengali** (`noto-serif-bengali`) — Book & long-form editorial serif
- **Tiro Bangla** (`tiro-bangla`) — Literary serif & formal print headings
- **Anek Bangla** (`anek-bangla`) — Modern Ek Type geometric sans
- **Mina** (`mina`) — Open wide-aperture letterforms for easy reading
- **Baloo Da 2** (`baloo-da-2`) — Bold display & banner typography

### 3. Complete Bengali Workbench (`/` & `/tools/*`)
All 11 tools are accessible right inside the home page workbench tabs and as standalone focused pages:
- **Phonetic Typing (`/tools/typing/`):** Avro-style and ITRANS Roman-to-Bengali typing with a live 8-font comparison gallery.
- **Romanizer (`/tools/roman/`):** Bengali → readable Romanized / Banglish text.
- **Spell & Style Check (`/tools/spellcheck/`):** Flags split vowel signs, hanging hasantas, punctuation spacing, mixed scripts, and common Bangla Academy spelling mismatches (`spelling.ts`).
- **Bijoy / Script Inspector (`/tools/script/`):** Detects line-by-line ANSI vs Unicode vs English without corrupting valid English lines.
- **Legacy `.docx` Repair (`/tools/docx/`):** Converts existing `SutonnyMJ` / Bijoy `.docx` files to Unicode in place while preserving layout and tables.
- **Numerals Converter (`/tools/numerals/`):** Converts `১২৩৪` ↔ `1234` across mixed text.
- **Stemmer (`/tools/stemmer/`):** Strips Bengali case/tense/plural suffixes to inspect base roots.
- **Stopword Counter (`/tools/stopwords/`):** Summarizes common Bengali stopwords in any passage.
- **Read Aloud (`/tools/read/`):** Uses the browser's Web Speech API (`speechSynthesis`) — nothing leaves the device.
- **Voice Dictation (`/tools/dictation/`):** Speech-to-text in Bengali via Web Speech API (uses your browser vendor's speech service when started).
- **Translation (`/tools/translate/`):** Optional Bengali ↔ English helper via MyMemory API (only sends text when you explicitly press translate).

---

## Architecture & Privacy

- **Static client-only build (`next.config.ts` → `output: "export"`):** Zero backend APIs, zero server databases, zero file uploads during PDF/OCR/DOCX processing.
- **Local storage:** Uploaded PDFs and converted `.docx` documents stay in your browser's **IndexedDB** (`lekho` / `jobs`).
- **Bundled workers:** `scripts/copy-pdf-worker.mjs` copies `pdfjs-dist` worker assets, `tesseract.js` WASM binaries, and trained `ben`/`eng` `tessdata` into `public/` so OCR runs without third-party CDN fetches.

## Local Development & Verification

Requirements: **Node.js 20+**

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

### Build & Checks

```bash
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint across app & tests
npm test             # Vitest suite (conversion, Bijoy, OCR repair, rules, fonts, kit)
npm run build        # Static Next.js export -> out/
```

To verify the static export against the GitHub Pages subpath (`/lekho/`):

```bash
# PowerShell
$env:NEXT_PUBLIC_BASE_PATH="/lekho"
npm run test:e2e
```

## Credits & License

- Lekho source code: **MIT License**
- Fonts: **SIL Open Font License 1.1** (`CREDITS.md` lists every typeface, upstream library, and license notice, mirrored at `/credits/`).
