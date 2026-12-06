# লেখো · Lekho

**বাংলা দলিল, PDF, স্ক্যান ও লেখার সব টুল — ১০০% আপনার ব্রাউজারেই।** PDF থেকে এডিটেবল Word (`.docx`), টেবিল ও `rowSpan`/`colSpan` কাঠামো রক্ষা, পুরনো Bijoy/SutonnyMJ লেখা ইউনিকোডে রূপান্তর, বাংলা+ইংরেজি OCR, ফোনেটিক টাইপিং, বানান যাচাই, ভয়েস, রোমান রূপান্তর আর অনুবাদ — সব একটি static সাইটে।

**সরাসরি ব্যবহার করুন:** <https://ayonroy09.github.io/lekho/>

কোনো ইনস্টল নেই, সাইনআপ নেই, কোনো ব্যাকএন্ড বা ডেটাবেসও নেই। আপনার ফাইল ও লেখা আপনার ব্রাউজারেই থাকে — কোনো সার্ভারে আপলোড হয় না।

## কী কী করা যায়

| কাজ | কোথায় |
| --- | --- |
| PDF → এডিটেবল Word (`.docx`) | প্রথম পাতা অথবা [স্টুডিও](https://ayonroy09.github.io/lekho/studio/) |
| পুরনো Bijoy / SutonnyMJ (ANSI) `.docx` → ইউনিকোড | [ANSI .docx মেরামত](https://ayonroy09.github.io/lekho/tools/docx/) |
| স্ক্যান করা PDF ও টেবিল পড়া (বাংলা + ইংরেজি OCR) | প্রথম পাতা / স্টুডিও — লেখার স্তর না থাকলে বা ভাঙা হলে সেল-ভিত্তিক OCR চালায় |
| মূল PDF-এর সাথে পাশাপাশি মিলিয়ে দেখা | স্টুডিওর প্রুফ শিট ভিউ |
| বানান, যুক্তাক্ষর, সংখ্যা ও যতিচিহ্ন যাচাই ও ফিক্স | স্টুডিওর পাঠ সংশোধন প্যানেল অথবা [বানান যাচাই](https://ayonroy09.github.io/lekho/tools/spellcheck/) |
| রোমানে লিখে বাংলা টাইপ (Avro ও ITRANS) | [ফোনেটিক টাইপিং](https://ayonroy09.github.io/lekho/tools/typing/) |
| বাংলা লেখা রোমানে বদলানো | [বাংলা → রোমান](https://ayonroy09.github.io/lekho/tools/roman/) |
| পড়ে শোনানো, বলে লেখা, অনুবাদ, শব্দমূল, সংখ্যা, স্টপওয়ার্ড, লিপি যাচাই | [সব টুল](https://ayonroy09.github.io/lekho/tools/) |
| Markdown, EPUB, ও লিংকের ভেতরেই শেয়ার | স্টুডিওর এক্সপোর্ট বার |
| একসাথে ৮টি পর্যন্ত PDF রূপান্তর | প্রথম পাতার নিচে **ব্যাচ রূপান্তর** |

## কীভাবে ব্যবহার করবেন

1. **PDF দিন** — প্রথম পাতায় (অথবা স্টুডিওতে) PDF বেছে নিন বা টেনে ছাড়ুন (সর্বোচ্চ ২০ MB)।
2. **Word বানান** — ডিফল্ট সেটিংসেই বেশিরভাগ নথি ঠিক আসে:
   - **লেখার ধরন: স্বয়ংক্রিয়** — ইউনিকোড বাংলা ও পুরনো SutonnyMJ/Bijoy (ANSI) নিজেই চিনে রূপান্তর করে, এবং ভেতরের ইংরেজি শব্দ ও নম্বর ঠিক রাখে।
   - প্রয়োজনে হাতে **ইউনিকোড বাংলা** বা **SutonnyMJ / Bijoy ANSI** বেছে নিন।
   - **স্ক্যান করা পাতায় OCR** — বাংলা ও ইংরেজি `tessdata` সাইটের সাথেই আসে; কোনো বাহ্যিক সার্ভারে যায় না। কম আত্মবিশ্বাস এলে “কঠিন স্ক্যান হিসেবে আবার পড়ুন” দিয়ে বহু-ধাপে পড়তে পারেন।
   - **মূল পাতার ছবিও রাখুন** — চালু করলে প্রতি পাতার ছবি `.docx`-এ যুক্ত হয়।
3. **পাশাপাশি মিলিয়ে দেখুন** — বাঁয়ে মূল PDF পাতা, ডানে `.docx`-এ যাওয়া হেডিং, অনুচ্ছেদ ও মার্জড টেবিল।
4. **ডাউনলোড ও সংশোধন** — `.docx` বোতাম চেপে Word ফাইল নামান। নিচের পাঠ সংশোধন প্যানেল থেকে বানান/যতিচিহ্ন গ্রহণ করলে পরিবর্তন সরাসরি `.docx`-এও বসে যায়।
5. **ব্যাচ ও এক্সপোর্ট** — একসাথে ৮টি পর্যন্ত PDF সারিতে দিতে পারেন। এছাড়া Markdown, EPUB এবং সার্ভার-মুক্ত শেয়ার লিংক তৈরি করা যায়।

### ব্রাউজার ও স্টোরেজ

- আধুনিক Chrome, Edge, Firefox ও Safari-তে চলে।
- আপনার জমা দেওয়া PDF, তৈরি `.docx` ও রিপোর্ট শুধু আপনার ব্রাউজারের **IndexedDB**-তে সংরক্ষিত থাকে। ব্রাউজারের সাইট ডেটা মুছলে বা অন্য ডিভাইস থেকে খুললে তালিকা খালি দেখাবে।
- **পড়ে শোনানো** ও **বলে লেখা** ব্রাউজারের নিজস্ব Web Speech API ব্যবহার করে। ডিভাইসে বাংলা (`bn-BD`) ভয়েস না থাকলে সাইট তা জানিয়ে দেয়।
- **অনুবাদ** বোতাম চাপলে শুধু অনুবাদ করার লেখাটিই ব্রাউজার থেকে সরাসরি MyMemory public API-তে পাঠানো হয়।

## নিজের কম্পিউটারে চালাতে চাইলে

সাধারণ ব্যবহারের জন্য কিছু ইনস্টল করতে হয় না — উপরের লাইভ লিংকই যথেষ্ট। ডেভেলপমেন্টের জন্য:

**প্রয়োজন:**
- **Node.js 24** (কমপক্ষে `22.13.0`)
- **npm** ও **Git**

**চালানো:**

```bash
git clone https://github.com/ayonroy09/lekho.git
cd lekho
npm install          # PDF.js worker ও Tesseract WASM/worker public/-এ কপি হয়
npm run dev          # http://localhost:3000 খুলুন
```

**প্রোডাকশন static build:**

Bash / macOS / Linux:

```bash
npm run build        # out/ ফোল্ডারে static সাইট তৈরি হয়
NEXT_PUBLIC_BASE_PATH=/lekho npm run build   # GitHub Pages সাবপাথের জন্য
```

Windows PowerShell:

```powershell
npm run build
$env:NEXT_PUBLIC_BASE_PATH="/lekho"; npm run build
```

## টেস্ট ও যাচাই

```bash
npm run typecheck    # TypeScript যাচাই
npm run lint         # ESLint
npm test             # Vitest ইউনিট ও রূপান্তর টেস্ট
npm run test:e2e     # static build + out/ সার্ভ যাচাই
```

ঐচ্ছিক স্থানীয় OCR fidelity স্ক্রিপ্ট (`scripts/fidelity.ts`) চালাতে চাইলে আলাদাভাবে `python3` + `pymupdf` এবং `sharp` দরকার হয়; মূল ওয়েব অ্যাপ ও টেস্ট স্যুটে এর কোনোটি লাগে না।

## ডিপ্লয় (GitHub Pages)

`.github/workflows/pages.yml` প্রতি `main` push-এ `typecheck`, `lint`, `test`, `build` এবং `scripts/e2e.ts` চালিয়ে `out/` সরাসরি GitHub Pages-এ প্রকাশ করে (<https://ayonroy09.github.io/lekho/>)। কোনো সার্ভার, API route বা ডেটাবেস নেই।

## ফোল্ডার কাঠামো

```text
src/lib/conversion/   PDF পড়া, Bijoy → ইউনিকোড, script classifier, লেআউট, DOCX, OCR, .docx মেরামত
src/lib/bangla-kit.ts Avro ও ITRANS ফোনেটিক টাইপিং, বাংলা → রোমান, শব্দমূল, স্টপওয়ার্ড, সংখ্যা
src/lib/proofing/     বাংলা একাডেমির বানান-তালিকা ও নিয়মভিত্তিক পাঠ সংশোধন
src/lib/store.ts      IndexedDB লোকাল স্টোরেজ (শুধু ব্যবহারকারীর ব্রাউজারে)
src/lib/jobs.ts       রূপান্তর, প্রুফ সংশোধন ও ডিকটেশন স্টেট
src/lib/exports.ts    Markdown, EPUB ও সার্ভার-মুক্ত শেয়ার লিংক
src/lib/speech.ts     ব্রাউজারভিত্তিক পড়ে শোনানো (Web Speech API)
src/lib/dictation.ts  ব্রাউজারভিত্তিক বলে লেখা (SpeechRecognition)
src/lib/batch.ts      একসাথে একাধিক PDF রূপান্তর সারি
src/app/              হোম, স্টুডিও, লাইব্রেরি, টুলগুলো, শেয়ার ও ক্রেডিট পাতা
tests/                Vitest টেস্ট ও নমুনা PDF
```

## কৃতজ্ঞতা ও লাইসেন্স

- **ansibangla** (MIT), **banglakit/converter** (MIT), **bnbphoneticparser** (MIT), **banglascriptbot** (MIT)
- **PDF.js** (Apache-2.0), **docx** (MIT), **JSZip** (MIT), **Tesseract.js** (Apache-2.0)
- **Tiro Bangla**, **Hind Siliguri**, **Kalpurush** (SIL OFL 1.1)

বিস্তারিত দেখুন [CREDITS.md](CREDITS.md) এবং [LICENSE](LICENSE) (MIT)।

## বাগ রিপোর্ট বা পরামর্শ

Issue বা Pull Request: <https://github.com/ayonroy09/lekho/issues>
