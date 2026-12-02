# Lekho — a Bengali document studio

লেখো takes a Bengali PDF and gives back an editable Word file whose text, headings,
alignment and tables survive the trip — then shows the original and the result side by
side so nothing has to be taken on faith. It is the PDF→Word core of SohojPDF, the
proofing ambition of Kagoj.ai/Shothik, and the legacy-font repair of the open-source
`ansibangla`, in one public, MIT-licensed project.

## Goal and users

For students, offices, lawyers and publishers in Bangladesh who receive Bengali
documents as PDFs and must edit them. "Working" means: upload a PDF with a real text
layer (Unicode or Bijoy/SutonnyMJ ANSI), watch the pipeline finish, compare pages,
download a `.docx` that opens in Word with selectable Bengali, and find the job again
after a reload.

## Scope

In scope now (Phase 1): PDF upload, Unicode + Bijoy text extraction, layout-aware DOCX
output (headings, paragraphs, alignment, simple tables, page breaks), per-page quality
report, side-by-side comparison, job history, download, SQLite persistence.

Out of scope now: OCR of scanned pages, image/shape embedding, DOCX input, spell and
grammar checking, translation, speech, user accounts. These are planned in later phases;
no UI links point at them until they exist.

## Design brief

- Who: a person at a desk with a Bengali PDF they must edit, not a developer.
- Job of each screen: the studio converts and proves one document; the library finds past work.
- Mood: trustworthy, literary, precise.
- Direction: an archive desk — warm paper, ink-green type, vermilion accent, Tiro Bangla
  display over Hind Siliguri text, tabular numerals, fine rules instead of cards everywhere.
- Memorable: the proof sheet — a page-by-page quality stamp (green clean text, amber
  repaired legacy glyphs, grey needs OCR) beside the live original page.

## Architecture

- **Next.js 16 (App Router) + TypeScript** — one runtime for UI, API and the converter; easy to run and deploy.
- **Node built-in SQLite (`node:sqlite`)** — zero-config durable store, no native build; data in `.data/lekho.db`, uploads beside it. Server-only.
- **pdfjs-dist** — extracts words with coordinates and font info from the PDF text layer, server-side.
- **`docx`** — builds a real OOXML Word file; complex-script font (`w:cs`) and `bn-BD` patched in.
- **Bijoy decoder ported from `ansibangla` (MIT, Ragib Ahsan)** — longest-match glyph map plus pre-kar, reph and fola reordering; credit kept in the source and CREDITS.
- **Tailwind v4 + CSS variables** — one token set; no off-palette values.
- **Vitest + a committed PDF fixture + Node fetch script** — unit and API end-to-end checks.
- **GitHub public repository**, MIT license.

Data model:
- `documents` — id, filename, stored path, bytes, page count, text source (`unicode|bijoy|empty`),
  status (`uploaded|converting|ready|failed`), stats JSON, report JSON, error, timestamps, docx path.
- `pages` — document id, page number, extracted text, source, word/line counts, quality code.

API:
- `POST /api/documents` (multipart PDF, ≤20 MB) → creates row + stores file.
- `GET /api/documents` → recent jobs with stats.
- `GET /api/documents/:id` → job with pages and report.
- `POST /api/documents/:id/convert` → runs pipeline, stores `.docx`, returns updated job.
- `GET /api/documents/:id/file` → the stored PDF (inline, for the proof sheet).
- `GET /api/documents/:id/download` → the `.docx` (attachment).
- `GET /api/health` → database and storage readiness.

Auth: none in Phase 1 — this is a single-user, local-first tool; uploads never leave the
machine. Multi-user auth belongs with Phase 4 hosting, not the converter.

Secrets: none required for Phase 1. Later translation uses an env-gated provider key.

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
- [x] Upload, list, detail, convert, PDF-preview and download API routes with validation
- [x] Studio UI: upload, pipeline stages, quality stamps, side-by-side proof sheet, download
- [x] Library page listing stored jobs from the database
- [x] Unit tests, API end-to-end check, build and browser checks at 390/1280
- [x] README, credits, MIT license
- [ ] Public GitHub repository with the first push (needs the owner's account)

Acceptance: upload the bundled Bengali fixture, convert it, see page 1's extracted text and
quality beside the rendered original, download a `.docx` that contains the Bengali text,
reload and find the same job in the library.

## Phase 2: Scanned paper and fidelity

Goal: scanned PDFs and images become editable too.

- [ ] OCR with bundled Tesseract Bengali data, per-page confidence and retry
- [ ] Image and table-cell extraction into the DOCX
- [ ] Embedded Bengali font inside the DOCX so it looks right without installing fonts
- [ ] DOCX → Unicode converter for legacy files

Acceptance: a scan of a Bangla page converts with readable text and the report shows OCR confidence.

## Phase 3: Proofing and meaning

Goal: the converted text can be corrected and understood without leaving the studio.

- [ ] Bangla Academy–style orthography checks (rules + lexicon) with accept/reject edits
- [ ] Spell suggestions, numbers/dates normalisation, repeated-word and punctuation checks
- [ ] Translation via an env-gated model provider, with the key never exposed to the browser

Acceptance: issues are highlighted in the converted text, fixes apply to the DOCX, and translation
either works with a configured key or says exactly which variable is missing.

## Phase 4: Voice, batch and sharing

Goal: the studio reads, listens and scales.

- [ ] Text-to-speech playback and downloadable audio (bn-BD voice detection)
- [ ] Speech-to-text dictation into the document
- [ ] Batch queue, EPUB/Markdown export, shareable read-only link
- [ ] Auth and object storage for hosted multi-user use
