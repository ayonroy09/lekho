# Credits and licences

Lekho stands on open-source work and the Bengali language-technology community. This file records
every debt. The in-app credits page (`src/app/credits/page.tsx`) carries the same information in Bangla.

## Inspiration and product benchmarks

- **SohojPDF** — TAX Consultant BD (<https://taxconsultant.com.bd/sohojpdf/>). The PDF→Word layout
  goal, ANSI repair and side-by-side comparison workflow. No source code is included; the name is
  credited as a reference product.
- **Kagoj.ai** — Government of Bangladesh / Bangla.gov.bd (<https://kagoj.ai/>): OCR, text-to-speech,
  speech-to-text, translation and downloadable editable output.
- **Shothik** (spelling/grammar), **Borno OCR**, **Kotha** (speech-to-text), **Uccaron** (text-to-speech) —
  Bangla.gov.bd language tools referenced for scope.
- **doclu** (<https://doclu.com/>) — UI reference for a step-based conversion pipeline, per-page report
  and the proof sheet.

## Code used directly

### ansibangla — MIT

The SutonnyMJ/Bijoy (ANSI) to Unicode map and reordering algorithm in `src/lib/conversion/bijoy.ts`
is a TypeScript port of **ansibangla** by Ragib Ahsan (<https://github.com/ragib06/ansibangla>),
version 1.0.10. The package is MIT-licensed; its notice follows.

```
MIT License

Copyright (c) 2026 Ragib Ahsan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### banglakit/converter — MIT

`src/lib/conversion/classify.ts` is a TypeScript port of the script classifier in **banglakit/converter**
by Aniruddha Adhikary (<https://github.com/banglakit/converter>), with its bigram LLR table
(`src/lib/conversion/data/bijoy-llr.ts`), English wordlist (`data/english-words.ts`) and golden
conversion vectors used in `tests/bijoy.test.ts`. MIT notice: Copyright (c) 2025 Aniruddha Adhikary;
permission is granted, free of charge, to use, copy, modify, merge, publish, distribute, sublicense
and/or sell copies, provided this notice is included. THE SOFTWARE IS PROVIDED "AS IS".

### bnbphoneticparser — MIT

The Banglish → Bengali rule table and conversion order in `src/lib/bangla-kit.ts` follow
**bnbphoneticparser** by Porimol Chandro (<https://github.com/porimol/bnbphoneticparser>), MIT, same
terms as above with Copyright (c) Porimol Chandro. The reverse Bengali → Roman map in the same file is
Lekho's own, written against the conventions that engine and
shahariar-shibli/Automatic-Back-Transliteration-of-Romanized-Bengali-to-Bengali use.

### banglascriptbot — MIT

The ITRANS → Bengali scheme in `src/lib/bangla-kit.ts` (`transliterateItrans`) follows the scheme
**banglascriptbot** by Joy Bose (<https://github.com/joyboseroy/banglascriptbot>) hands to
indic-transliteration. MIT, Copyright (c) 2025 Joy; same terms as above.

### Runtime libraries

- **PDF.js** (Mozilla) — Apache License 2.0. PDF text-layer extraction and in-browser page rendering.
- **docx** (Dolan Miu) — MIT. OOXML Word generation.
- **Next.js** and **React** — MIT.
- **Tailwind CSS** — MIT.
- **Lucide** icons — ISC.
- **Zod** — MIT.
- **Vitest** — MIT.
- **JSZip** — MIT (DOCX packaging/repair and EPUB export).

### Fonts

Every bundled Bengali typeface carries the **SIL Open Font License 1.1**, ships inside `public/fonts/`, and can be embedded directly inside exported `.docx` files and previewed live in the UI:

- **Hind Siliguri** — Indian Type Foundry / Google Fonts (`SIL OFL 1.1`). Default UI body and clean tabular `.docx` font (`Regular` + `Bold`).
- **Kalpurush** — Tanbin Islam Siyam / OmicronLab (`SIL OFL 1.1` with Reserved Font Name). Classic official Bangladeshi letterform (`Kalpurush-Regular.ttf`).
- **Noto Sans Bengali** — Google Fonts (`SIL OFL 1.1`). Contemporary multi-script Bengali sans (`Regular` + `Bold`).
- **Noto Serif Bengali** — Google Fonts (`SIL OFL 1.1`). Book & long-form editorial serif (`Regular` + `Bold`). Also used in committed test fixtures.
- **Tiro Bangla** — John Hudson / Google Fonts (`SIL OFL 1.1`). Editorial serif for literature and print headers.
- **Anek Bangla** — Ek Type / Google Fonts (`SIL OFL 1.1`). Modern geometric sans (`Regular` + `Bold`).
- **Mina** — Suman Bhandary & Cyreal / Google Fonts (`SIL OFL 1.1`). Clean open letterforms (`Regular` + `Bold`).
- **Baloo Da 2** — Ek Type / Google Fonts (`SIL OFL 1.1`). Rounded display & notice header face (`Regular` + `Bold`).

### OCR

- **Tesseract.js** — Apache-2.0. OCR engine in the browser.
- **tesseract.js-core** — Apache-2.0. WASM core, copied into `public/tesseract/` at install time.
- **tessdata** (`ben`, `eng`) — Apache-2.0. Language data shipped in `public/tessdata/`.
  Nothing is fetched from a CDN, so OCR works on a network that blocks third-party hosts.

## Test data

`tests/fixtures/bangla-sample.pdf` is generated from original Bengali sentences written for this
project (no third-party document is redistributed). `tests/fixtures/blank.pdf` contains no content.

## Licence of this repository

MIT. See [LICENSE](LICENSE).
