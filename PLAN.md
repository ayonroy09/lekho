# Lekho — a Bengali document studio

লেখো takes a Bengali PDF and gives back an editable Word file whose text, headings,
alignment and tables survive the trip — then shows the original and the result side by
side so nothing has to be taken on faith. It is the PDF→Word core of SohojPDF, the
proofing ambition of Kagoj.ai/Shothik, and the legacy-font repair of the open-source
`ansibangla`, in one public, MIT-licensed project.

## Goal and users

For students, offices, lawyers and publishers in Bangladesh who receive Bengali
documents as PDFs and must edit them. "Working" means: upload a PDF — with a real text layer
(Unicode or Bijoy/SutonnyMJ ANSI) or a scan — watch the pipeline finish, compare pages, download
a `.docx` that opens in Word with selectable Bengali, and find the job again after a reload.

## Scope

In scope now: PDF upload, Unicode + Bijoy text extraction, layout-aware DOCX output
(headings, paragraphs, alignment, simple tables, page breaks), per-page quality report,
side-by-side comparison, local history, download — all inside the browser on a static
site, plus in-browser OCR, optional original page images in the Word file, and rule-based
text checks, speech and translation on a separate tools page.

Out of scope now: editing arbitrary `.docx` layout, editable shapes and hand-drawn image
objects, dictionary-based spell checking, batch queues, EPUB/Markdown export, shareable links,
user accounts.

## Design brief

- Who: a person at a desk with a Bengali PDF they must edit, not a developer.
- Job of each screen: the studio converts and proves one document; the library finds past work.
- Mood: trustworthy, literary, precise.
- Direction: an archive desk — warm paper, ink-green type, vermilion accent, Tiro Bangla
  display over Hind Siliguri text, tabular numerals, fine rules instead of cards everywhere.
- Memorable: the proof sheet — a page-by-page quality stamp (green clean text, amber
  repaired legacy glyphs, grey needs OCR) beside the live original page.

## Architecture

- **Next.js 16 (App Router) static export + TypeScript** — `output: "export"`, so the whole app is
  files on GitHub Pages: no API routes, no server runtime, nothing installed by the visitor.
- **IndexedDB (`src/lib/store.ts`)** — the document history lives in the visitor's own browser:
  the PDF blob, the generated `.docx` and the report. No accounts, no uploads, no tracking.
- **pdfjs-dist** — extracts words with coordinates and font info, and renders page images, in the browser.
- **`docx`** — builds a real OOXML Word file as a Blob; complex-script font (`w:cs`) and `bn-BD`,
  Hind Siliguri Regular/Bold embedded in the file (`w:embedRegular`) so it renders on a machine with
  no Bengali font, plus optional `ImageRun` of each original page and extracted figures.
- **Bijoy decoder ported from `ansibangle` (MIT, Ragib Ahsan)** — longest-match glyph map plus pre-kar, reph and fola reordering; credit kept in the source and CREDITS. Verified against the Python original on 3,706 generated inputs (0 mismatches).
- **Tesseract.js (Apache-2.0)** — Bengali + English OCR of pages with no text layer or a garbled
  layer, loaded on demand; worker, WASM core and `tessdata` all ship under `public/` (no CDN), with
  up to three page layouts tried and the best-confidence attempt kept.
- **`.docx` → Unicode repair** — a legacy SutonnyMJ/Bijoy Word file is rewritten run by run with the
  same glyph map, keeping bold/italic and headings, on `/tools/docx/`.
- **Tailwind v4 + CSS variables** — one token set; no off-palette values.
- **Vitest + committed PDF fixture + static-export check** — unit tests and a real serve of `out/`.
- **GitHub Pages workflow** — `.github/workflows/pages.yml` builds with `NEXT_PUBLIC_BASE_PATH` for the repo subpath.

Data model (client):
- `jobs` store — id, filename, bytes, page count, text source (`unicode|bijoy|empty`), status
  (`uploaded|converting|ready|failed`), stats, report, error, timestamps, `pdf` Blob, `docx` Blob,
  per-page text.

Text repair rules that keep ordinary prose intact:
- Bijoy is only assumed when ANSI punctuation is present, or the line is pure ASCII Latin that does
  not read as English and carries no accented letters (which would make it a European language).
- Glyph-by-glyph runs are re-joined without spaces (widened gap threshold) because Bijoy writes one
  glyph per item; Unicode text keeps 0.22 em word gaps.
- Words in capitals/acronyms are stashed before remapping so `PDF`, `BD`, `COVID` survive.

Moved to the browser (the earlier SQLite + API-route version is gone):
- Upload, convert, preview and download run in the page; there is no server to host or secure.
- The job store is IndexedDB (`jobs`), keeping the PDF blob, the generated `.docx` and the report.
- `npm run build` writes `out/`; GitHub Pages serves those files under `/lekho/`.

Auth: none — the app is a single-user, local-first tool; documents never leave the device.
Multi-user auth is not planned for the converter.

Secrets: none. Translation calls MyMemory directly from the browser, with only the selected text.

## Risks and assumptions

- PDF text layers vary wildly; pages without text are reported as "needs OCR", not faked.
- Complex tables and shapes degrade to aligned text; the report says so.
- SQLite and local uploads suit a single machine; serverless hosts need object storage (Phase 4).
- Assumed the product name "Lekho" is acceptable and the public repo owner is the connected GitHub account.

## Phase 1: PDF to Word, proven page by page

Goal: a working vertical slice — upload, convert, compare, download, history — on a real
database with no hardcoded content.

- [x] SQLite schema (created on first open) and repository layer for documents/pages
- [x] PDF text extraction with Unicode normalization and Bijoy/ANSI repair
- [x] Layout-aware DOCX writer (headings, paragraphs, alignment, tables, page breaks)
- [x] In-browser upload, convert, page preview and download (static export, no server)
- [x] Studio UI: upload, pipeline stages, quality stamps, side-by-side proof sheet, download
- [x] Library page listing stored jobs from IndexedDB
- [x] Unit tests, static-export end-to-end check, build and browser checks at 390/1280
- [x] README, credits, MIT license
- [x] Public GitHub repository with the first push

Acceptance: upload the bundled Bengali fixture, convert it, see page 1's extracted text and
quality beside the rendered original, download a `.docx` that contains the Bengali text,
reload and find the same job in the library.

## Phase 2: Scanned paper and fidelity

Goal: scanned PDFs and images become editable too.

- [x] OCR with bundled Tesseract Bengali data, per-page confidence and retry
- [x] Image and table-cell extraction into the DOCX
- [x] Embedded Bengali font inside the DOCX so it looks right without installing fonts
- [x] DOCX → Unicode converter for legacy files

Acceptance: a scan of a Bangla page converts with readable text and the report shows OCR confidence.

### Phase 2b: The boxes on the paper

Goal: a ruled table comes out as a Word table, cell for cell, not as loose columns of text.

- [x] Detect the printed rules in the rendered page and build the grid from them (Otsu threshold, run-length scan, skewed-rule stitching)
- [x] Place each recognised word in the cell that contains it; a cell whose dividing rule is missing stays merged (`rowSpan`)
- [x] Re-read each table from its own crop as sparse text, because the whole page is the wrong view of a cell
- [x] Prefer the OCR pass that read more of the page, not just the most confident one
- [x] `scripts/fidelity.ts` shows the converted `.docx` beside the rendered page, so "does it match" is answerable

Acceptance: `npx tsx scripts/fidelity.ts scan.pdf` prints the tables it found with their row and
column counts, and the side-by-side page shows the same grid as the paper.

## Phase 3: Proofing and meaning

Goal: the converted text can be corrected and understood without leaving the studio.

- [x] Bangla Academy–style orthography checks (rules + lexicon) with accept/reject edits
- [x] Spell suggestions, numbers/dates normalisation, repeated-word and punctuation checks
- [x] Translation via an env-gated model provider, with the key never exposed to the browser

Acceptance: issues are highlighted in the converted text, fixes apply to the DOCX, and translation
either works with a configured key or says exactly which variable is missing.

## Phase 4: Voice, batch and sharing

Goal: the studio reads, listens and scales.

- [x] Text-to-speech playback and downloadable audio (bn-BD voice detection)
- [x] Speech-to-text dictation into the document
- [x] Batch queue, EPUB/Markdown export, shareable read-only link
- [ ] Auth and object storage for hosted multi-user use

### Why the last box is open

The site is a static export on GitHub Pages: there is no server to hold a session or a bucket, so
accounts and hosted storage would need a backend (Supabase or similar) plus its keys, and would
make the privacy promise weaker. It stays planned for a hosted edition, not for this build. The
share link covers the read-only case without an account.
