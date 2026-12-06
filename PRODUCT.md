# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

All Bengali writers, students, and everyday readers equally — across PDF/OCR document conversion and the integrated Bengali language workbench (including real-world office/government circulars, editorial drafts, study notes, and general Bengali writing).

## Product Purpose

**লেখো (Lekho)** lets visitors convert modern Unicode, legacy Bijoy (`SutonnyMJ`), or scanned Bengali PDFs into clean, editable Word (`.docx`), Markdown, or EPUB files with preserved tables and embedded Bengali fonts, while offering an equal all-in-one Bengali writing, proofing, typing, and voice workbench on the same site.

## Positioning

Strictly 100% browser-only privacy: PDF parsing, Tesseract OCR, legacy Bijoy-to-Unicode repair, font subsetting/embedding, and document export execute completely inside the visitor's browser using bundled WASM workers and local IndexedDB, with zero backend servers or document uploads (only the user-initiated Translate tool sends text externally when explicitly triggered).

## Operating Context

- **Deployment & Runtime:** Static Next.js App Router export (`output: "export"`, `trailingSlash: true`) hosted on GitHub Pages under `/lekho/` (`https://ayonroy09.github.io/lekho/`).
- **Primary Workflows:**
  - Landing page (`/`): PDF upload / batch queue alongside the interactive 3-tab Bengali workbench (`typing`, `proofing`, `speech/translate`) and tool directory.
  - Conversion Studio (`/studio/`): side-by-side PDF/extracted proof sheet, inline Bangla Academy spellcheck repairs, live 8-font selector, and `.docx`/`.md`/`.epub`/share-link export.
  - Standalone Tools & Utilities: `/library/` (IndexedDB history), `/share/` (`#d=` self-contained share links), `/credits/`, and 11 focused `/tools/*` routes (`docx`, `script`, `numerals`, `typing`, `spellcheck`, `roman`, `stemmer`, `stopwords`, `read`, `dictation`, `translate`).
- **Document Realities:** Real inputs frequently mix Bangla Unicode, broken SutonnyMJ glyph layers, CamScanner/photocopied circulars, multi-column dotted-leader distribution lists (`অনুলিপি`), and bordered division/email tables.

## Capabilities and Constraints

- **Binding Privacy Constraint:** Zero backend uploads for PDF/OCR/DOCX conversion, proofing, typing, or history; persisted documents remain strictly local in browser IndexedDB (`lekho`/`jobs`).
- **Offline/Bundled Assets:** `pdf.worker.min.mjs`, Tesseract worker/SIMD-WASM core, `ben` + `eng` `traineddata`, and 8 `SIL OFL 1.1` Bengali font families (`Hind Siliguri`, `Kalpurush`, `Noto Sans Bengali`, `Noto Serif Bengali`, `Tiro Bangla`, `Anek Bangla`, `Mina`, `Baloo Da 2`) ship locally under `public/`, with selected Regular + Bold TTF fonts embedded inside `.docx` exports.
- **Static Export Constraint:** No API routes, SSR databases, or server actions (`basePath` `/lekho` in GitHub Pages builds).
- **Open / Undecided Decisions:** Whether future UI copy should stay strictly Bengali-primary or offer full English/bilingual switching, and whether a formal WCAG AA compliance level is required as an explicit release gate beyond existing light/dark contrast and skip-link controls.

## Brand Commitments

- **Identity:** **লেখো · Lekho** — open-source MIT project (`ayonroy09/lekho`).
- **Editorial Standard:** Bangla Academy spelling norms for proofing (`spelling.ts`, `proofing.ts`) and faithful Unicode Bengali normalization without altering legitimate English prose or technical terms.

## Evidence on Hand

- Project copy, routes, and architecture documented in `README.md`, `package.json`, `next.config.ts`, `src/app/layout.tsx`, and `src/app/page.tsx`.
- Live demo URL published in `README.md`: `https://ayonroy09.github.io/lekho/`.
- Automated verification suites in `tests/` (`vitest`) and static export verification in `scripts/e2e.ts`.

## Product Principles

- **Privacy First, Zero Uploads:** Every PDF, scanned image, and `.docx` stays in the visitor's browser memory and IndexedDB.
- **Conjunct & Structure Fidelity:** Preserve proper Unicode Bengali conjuncts, real Word tables, and embedded TTF fonts instead of flat raw-text dumps.
- **Dual-Flagship Peer Value:** Treat document conversion and everyday Bengali typing, spellchecking, and language tools with equal care for writers, students, and readers.
- **Self-Contained Reliability:** Bundle fonts, PDF/OCR engines, and dictionaries statically so core workflows run reliably without external servers or CDN dependencies.
