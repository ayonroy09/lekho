# Lekho — Architecture & Scope

Lekho (লেখো) is a 100% browser-only, static Bengali document and writing studio built with Next.js (`output: "export"`). Everything — PDF text extraction, legacy Bijoy/SutonnyMJ glyph repair, in-browser OCR, layout reconstruction, `.docx` generation, `.docx` ANSI repair, proofing, phonetic typing, romanization, stemming, speech, and exports — runs on the visitor's own device with zero servers, zero accounts, and zero databases.

## Core Principles

1. **100% Static & Browser-Only**: Hosted on GitHub Pages (`out/`). No API routes, no backend proxies, no hosted database, and no user accounts.
2. **Local-First Privacy**: Submitted PDFs, generated `.docx` files, and per-page reports live exclusively in the browser's IndexedDB (`src/lib/store.ts`). Share links encode compressed text in the URL fragment (`#d=...`) so nothing is uploaded.
3. **Verifiable Conversion Quality**: The Studio shows the original PDF page beside the reconstructed Word layout and per-page quality status (`clean`, `repaired`, `empty`, `garbled` → OCR).

## Architecture

- **Next.js 16 (App Router, `output: "export"`) + TypeScript** — purely static HTML/JS/CSS under `NEXT_PUBLIC_BASE_PATH`.
- **IndexedDB (`src/lib/store.ts`)** — local job persistence in the browser.
- **pdfjs-dist** — text-layer extraction with glyph coordinates/fonts and page rendering via local `public/pdf.worker.min.mjs`.
- **Bijoy / SutonnyMJ Repair (`src/lib/conversion/bijoy.ts`, `classify.ts`, `text.ts`)** — `ansibangla`-derived glyph table + pre-kar/reph/fola reordering paired with `banglakit/converter`-style script classification so mixed English/acronyms/URLs stay intact.
- **Tesseract.js (`src/lib/conversion/ocr.ts`, `rules.ts`, `ocr-repair.ts`)** — bundled `ben` + `eng` `tessdata` and WASM core under `public/` (no CDN), plus ruled-table cell detection.
- **OOXML `.docx` Builder & Repair (`src/lib/conversion/docx.ts`, `from-docx.ts`)** — embeds `Hind Siliguri` Regular & Bold (`bn-BD`) inside generated `.docx` files and repairs legacy ANSI `.docx` files run-by-run in place.
- **Bengali Writing Toolkit (`src/lib/bangla-kit.ts`, `src/lib/proofing/`, `src/lib/exports.ts`)** — Avro & ITRANS transliteration, Bengali → Roman transliteration, rule-based stemmer, stopwords, numeral converter, Bangla Academy-inspired proofing rules, Web Speech API read-aloud & dictation, MyMemory browser translation, Markdown/EPUB/fragment share exports.

## Completed Milestones

- [x] PDF text extraction (Unicode + SutonnyMJ/Bijoy) with font-aware mixed-script preservation
- [x] Layout reconstruction (headings, paragraphs, alignment, inferred & ruled tables, figures, page breaks)
- [x] Embedded-font OOXML `.docx` export and side-by-side proof sheet
- [x] In-browser Tesseract OCR with bundled Bengali/English models and ruled-table grid recovery
- [x] Legacy `.docx` → Unicode repair tool
- [x] Rule + lexicon Bangla proofing with direct `.docx` patching
- [x] Full Bengali writing toolkit (Avro/ITRANS typing, romanizer, spellcheck, TTS, dictation, MyMemory translate, stemmer, numerals, stopwords, script classifier)
- [x] Batch queue, Markdown, EPUB, and fragment-based share links
- [x] Automated unit tests (`vitest`), typecheck, lint, and static-export verification (`scripts/e2e.ts`)
