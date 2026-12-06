/**
 * Post-OCR repairs for printed Bengali office documents.
 *
 * Tesseract on a 144 dpi scan reads most of a government letter correctly but trips on the same
 * handful of shapes every time: matras that lose their consonant (স্থলাভিষি্ত), ? for :, a short
 * word whose ending collapses (জনা for জন্য), Latin noise soot from a ruled table, and an email
 * whose dot became a comma. Each rule below is evidence-based: it exists because a real scan of a
 * ministry circular produced exactly that read. Nothing here guesses at meaning.
 */

const wordFixes: Array<[RegExp, string]> = [
  [/স্থলাভিষি্ত/g, "স্থলাভিষিক্ত"],
  [/(?<!\p{L})তীদের(?!\p{L})/gu, "তাদের"],
  [/(?<!\p{L})জনা(?!\p{L})/gu, "জন্য"],
  [/(?<!\p{L})প্রমানক(?!\p{L})/gu, "প্রমাণক"],
  [/(?<!\p{L})প্রসঙ্গো(?!\p{L})/gu, "প্রসঙ্গে"],
  [/(?<!\p{L})লক্ষ(?= নার্সিং)/gu, "লক্ষ্য"],
  [/(?<!\p{L})পাঠঘোগা(?!\p{L})/gu, "পাঠযোগ্য"],
  [/(?<!\p{L})অনাথায়(?!\p{L})/gu, "অন্যথায়"],
  [/(?<!\p{L})গ্রহনযোগা(?!\p{L})/gu, "গ্রহণযোগ্য"],
  [/(?<!\p{L})অন্যন্য(?!\p{L})/gu, "অন্যান্য"],
  [/(?<!\p{L})তথোর(?!\p{L})/gu, "তথ্যের"],
  [/তথা হালনাগাদ/g, "তথ্য হালনাগাদ"],
  [/তারিখ\?/g, "তারিখ:"],
  [/(?<!\p{L})(বিষয়|সূত্র)\?/gu, "$1:"],
  [/\u09F0/g, "র"],
  [/([০-৯0-9]{1,2}\/[০-৯0-9]{1,2}\/[০-৯0-9]{4})\s+sre(?!\p{L})/giu, "$1 খ্রিষ্টাব্দ"],
  [/\b(PDS|PMIS|NID)\s*[-–—]\s*(?:9F|aa|sa)\b/gi, "$1-এর"],
  [/\bPDS\s*[-–—]\s*(?:9|9%|93|94|aa|sa|9F)(?=\s+(?:হালনাগাদ|তথ্য|সংযুক্ত|এ(?!\p{L})))/giu, "PDS-এ"],
  [/\)\s*-\s*aa\b/gi, ")-এর"],
  // Same page, same table: the P of PDS comes back as a Bengali চ/চুগ with a broken bracket.
  [/(?<!\p{L})[চপ]ু?গ?\s*['’]?\)\s*['’]?[39S]{1,2}(?!\p{N})/gu, "PDS"],
  [/(?<!\p{L})71735(?=-এর)/gu, "PDS"],
  [/(?<!\p{L})(?:NID|সা)\s+(?:08[:.]?0|০৪[:.]?০)(?!\p{L})/giu, "NID Card"],
  [/সংযুক্ত করতে হবে-\s*ঙ\s+(?=নাম)/gu, "সংযুক্ত করতে হবে-\n• "],
  [/এব["”']\s*9\s+ক্ষেত্রে/g, "এবং এ ক্ষেত্রে"],
  [/(?<!\p{L})জঞাতার্থে/gu, "জ্ঞাতার্থে"],
  [/(?<!\p{L})জাতার্থে/gu, "জ্ঞাতার্থে"],
  [/(?<!\p{L})তত্ত্রাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})তদ্ত্াবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})তদত্ত্বাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})তন্ত্বাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})তত্তাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})তন্ত্রাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})প্পপরিচালক/gu, "উপপরিচালক"],
  [/(?<!\p{L})(?:প্রয়োজনায়|প্রয়োজন্য)(?!\p{L})/gu, "প্রয়োজনীয়"],
  [/(?<!\p{L})একাপ্ত(?!\p{L})/gu, "একান্ত"],
  [/(?<!\p{L})বিডাগ(?!\p{L})/gu, "বিভাগ"],
  [/(?<!\p{L})সাটিফিকেট(?!\p{L})/gu, "সার্টিফিকেট"],
  [/(?<!\p{L})(?:ইন(?:স্ম|ন্ম)াক্টর|ইনস্টাক্টর)(?!\p{L})/gu, "ইনস্ট্রাক্টর"],
  [/(?<!\p{L})(?:ইনস্মাস্থর|ইনস্মাস্টর)(?=[।\s,;:-]|$)/gu, "ইনস্ট্রাক্টর"],
  [/(?<!\p{L})ইনচাজ(?=[।\s,;:-]|$)/gu, "ইনচার্জ"],
  [/(?<!\p{L})ইনন্টিটিউট(?!\p{L})/gu, "ইনস্টিটিউট"],
  [/(?<!\p{L})(?:হালমগাগাদ|হালমগাদ|হালমাগাদ|হালগাগাদ)(?!\p{L})/gu, "হালনাগাদ"],
  [/(?<!\p{L})অধাক্ষ(?!\p{L})/gu, "অধ্যক্ষ"],
  [/(?<!\p{L})অফিসারী(?=[,;।\s]|$)/gu, "অফিসার"],
  [/(?<!\p{L})অফ্কিস(?=[।\s,;:-]|$)/gu, "অফিস"],
  [/(?<!\p{L})কো-অর্ডিনেটরী(?=[,;।\s]|$)/gu, "কো-অর্ডিনেটর"],
  [/(?<!\p{L})সম্বিবেশ(?!\p{L})/gu, "সন্নিবেশ"],
  [/(?<!\p{L})সাম্ববরেশ(?=[।\s,;:-]|$)/gu, "সন্নিবেশ"],
  [/(?<!\p{L})(?:সুদ্ভুভাবে|সুষ্ভুভাবে|সৃষ্ভুভাবে)(?!\p{L})/gu, "সুষ্ঠুভাবে"],
  [/(?<!\p{L})পাঠযোগায(?!\p{L})/gu, "পাঠযোগ্য"],
  [/(?<!\p{L})(?:নাসিং|নালিং|নাপিং|নারি)(?=[।\s,;:-]|$)/gu, "নার্সিং"],
  [/(?<!\p{L})(?:হাল্পাত্তাল|হাসপাত্তাল)(?=[।\s,;:-]|$)/gu, "হাসপাতাল"],
  [/(?<!\p{L})(?:মিউওয়াইফারি|শিডওয়াইফারি)(?!\p{L})/gu, "মিডওয়াইফারি"],
  [/(?<!\p{L})অধিপ্টর(?=[।\s,;:-]|$)/gu, "অধিদপ্তর"],
  [/(?<!\p{L})(?:স্থাস্থ্য|স্রাস্থ্য)(?!\p{L})/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})স্বাস্থ(?=\s+সেবা)/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})কলাাণ(?!\p{L})/gu, "কল্যাণ"],
  [/(?<!\p{L})সচিব্যালয়(?=[।\s,;:-]|$)/gu, "সচিবালয়"],
  [/(?<!\p{L})অন্যানা(?!\p{L})/gu, "অন্যান্য"],
  [/(?<!\p{L})বাজ্ঞেট(?!\p{L})/gu, "বাজেট"],
  [/(?<!\p{L})(?:আবশি্যিক|আবাশ্যক)(?:ভাবে|ৃভাবে|ৃভারবে|ভারে)(?!\p{L})/gu, "আবশ্যিকভাবে"],
  [/(?<!\p{L})প্রাসঙ্পিক(?!\p{L})/gu, "প্রাসঙ্গিক"],
  [/(?<!\p{L})(?:কর্মকা|কর্মকতা)(?=[,;।\s]|$)/gu, "কর্মকর্তা"],
  [/(?<!\p{L})উপছ্ঞেলা(?!\p{L})/gu, "উপজেলা"],
  [/(?<!\p{L})হিসার(?=\s+রক্ষণ|$)/gu, "হিসাব"],
  [/(?<!\p{L})পিএমআইএসা(?=\)|[।\s,;:-]|$)/gu, "পিএমআইএস"],
  [/(?<!\p{L})উপলেবা(?=[।\s,;:-]|\p{L}|$)/gu, "উপসেবা"],
  [/(?<!\p{L})(?:তন্বাবধায়ক|তদ্বাবধায়ক|তন্তবাবধায়[কূ]?|তন্ত[া]?[রৰ]ধায়স?ক|তত্ত[া]?[রৰ]ধায়স?ক|তদ্তাবধায়ক)/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})লেবা(?=\s+তত্ত্বাবধায়ক)/gu, "সেবা"],
  [/(?<!\p{L})(?:নিয়ন্কের|নিয়নকের|নিয়ন্তকের|নিয়ন্তবকের)(?=[।\s,;:-]|$)/gu, "নিয়ন্ত্রকের"],
  [/(?<!\p{L})(?:নিষীক্ষা|নিরীক্ষ)(?=\s+ও\s+হিসাব)/gu, "নিরীক্ষা"],
  [/(?<!\p{L})হৃবে(?=[।\s,;:-]|$)/gu, "হবে"],
  // 144 dpi table crops and 216 dpi full-page passes clip narrow vowel signs/subscript dots inside division names.
  [/(?<![\p{L}])[চঢ]ট্?ট?গাম(?![\p{L}])/gu, "চট্টগ্রাম"],
  [/(?<![\p{L}])ববিশাল(?![\p{L}])/gu, "বরিশাল"],
  [/(?<![\p{L}])খ[লয]না(?![\p{L}])/gu, "খুলনা"],
  [/(?<![\p{L}])মযমনসিং[তহ](?![\p{L}])/gu, "ময়মনসিংহ"],
  [/(?<![\p{L}])রংপর(?![\p{L}])/gu, "রংপুর"],
  [/(?<![\p{L}])সিল্ট(?![\p{L}])/gu, "সিলেট"],
  // Normalize U+09F7 (৷) at Bengali sentence end back to U+0964 (।).
  [/(?<=[\u0980-\u09FF])৷(?=\s|$)/gu, "।"],
  [/(?<!\p{L})গ্রহনযোগ্য(?!\p{L})/gu, "গ্রহণযোগ্য"],
  [/(?<!\p{L})প্রহনযোগ্য(?!\p{L})/gu, "গ্রহণযোগ্য"],
  [/(?<!\p{L})গ্রহনের(?!\p{L})/gu, "গ্রহণের"],
  [/(?<!\p{L})(?:জ্াতার্থে|জ্যাতার্থে|ডঞাতার্থে|ড্বাতার্থে|ছাতাথে)(?!\p{L})/gu, "জ্ঞাতার্থে"],
  [/(?<!\p{L})কাযাথে(?=[।\s,;:-]|$)/gu, "কার্যার্থে"],
  [/(?<!\p{L})চু?[০-৯0-9)]{2,4}[39S]?(?=-এ(?!\p{L})|-এর(?!\p{L}))/gu, "PDS"],
  [/(?<!\p{L})(?:সিডিল|সিদ্জিল|সিদ্ভিল|লিঁ?ডিল)(?=\s+(?:সার্জন|সাম্ধন|সা[জঞ]্?[জধ]ন))/gu, "সিভিল"],
  [/(?<!\p{L})(?:সাম্ধন|সা[জঞ]্?[জধ]ন)(?=[।\s,;:-]|$)/gu, "সার্জন"],
  [/(?<!\p{L})ঢা\)৪(?=-এ(?!\p{L})|-এর(?!\p{L}))/gu, "PDS"],
  [/(?<!\p{L})ঢ[০-৯0-9)]{2,4}(?=-এ(?!\p{L})|-এর(?!\p{L}))/gu, "PDS"],
  [/(?<!\p{L})(?:তত্বাবধায়ক|তন্তাবধায়ক)/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})প্রাসঙ্ণিক(?!\p{L})/gu, "প্রাসঙ্গিক"],
  [/(?<!\p{L})কলেজ্ব(?=[।\s,/;:-]|$)/gu, "কলেজ"],
  [/(?<!\p{L})নাস(?=\s*,?\s*সিভিল)/gu, "নার্স"],
  [/(?<!\p{L})পতটি(?=[)\]}।\s,;:-]|$)/gu, "পত্রটি"],
  [/(?<!\p{L})নার্সিং\s+মিডওয়াইফারি(?=\s+অধিদপ্তর)/gu, "নার্সিং ও মিডওয়াইফারি"],
  [/\((পিএমআইএস)\s*,/gu, "($1),"],
  [/(?<!\p{L})মাতৃত্ককালীন(?!\p{L})/gu, "মাতৃত্বকালীন"],
  [/(?<!\p{L})দায়িত(?=\s+প্রদানে)/gu, "দায়িত্ব"],
  [/[\u09C1\u09C2]{2}(?=\p{Script=Bengali})/gu, "\u09C2"],
  [/(^|\n)\s*TS\s*[:;-]+\s*(?=[১-৯০-৯]\s*[।.)])/gm, "$1সূত্র: "],
  [/(?<=[\u0980-\u09FF]),:/gu, ","],
  // Photocopy / CamScanner scans (2020/2025 circulars) merge thin counters in the same administrative roots.
  [/(?<!\p{L})(?:গণগ্রঘাত্ত্রী|গণপ্রছাত্ত্রী|গণ্্রতাতত্রী|গণপ্রত্াতত্ী|গণপ্রজাতম্ী)(?!\p{L})/gu, "গণপ্রজাতন্ত্রী"],
  [/(?<!\p{L})(?:মধ্্ণাগ্য|মধ্ুণাল্য|মন্্রণালয়|মল্ণালয়|ম্রণালয়|মন্রণালয়|ম্্রণালয়|মস্্রণালয়)(?=[।\s,;:-]|$)/gu, "মন্ত্রণালয়"],
  [/(?<!\p{L})(?:বিদ্তাগ|বিভাগা)(?=[।\s,;:-]|$)/gu, "বিভাগ"],
  [/(?<!\p{L})বিতাধীয়(?=\s+পরিচালক)/gu, "বিভাগীয়"],
  [/(?<!\p{L})ডিত্তিতে(?!\p{L})/gu, "ভিত্তিতে"],
  [/(?<!\p{L})সংক্রাপ্ত(?=[।\s,;:-]|$)/gu, "সংক্রান্ত"],
  [/(?<!\p{L})পিঁডিএস(?=[।\s,;:-]|$)/gu, "পিডিএস"],
  [/(?<!\p{L})হালনাগাদ[পপুূ]{1,2}র্বক(?!\p{L})/gu, "হালনাগাদপূর্বক"],
  [/(?<!\p{L})(?:নার্মিং|নার্গিং|লাঙ্গিং|নাস্গিং|দা্িং|নার্িং|লার্গিং)(?=[।\s,;:-]|$)/gu, "নার্সিং"],
  [/(?<!\p{L})(?:মিঙওয়াইফারি|মিদওয়াইফারি|মিতওয়াইফারি|গমিঙওয়াইফারি|সিডওয়াইফারি|গসিডওয়াইফারি|গিতওয়াইফারি|মিডওয়াটই্যারি|মিংওযইকাি)(?=[।\s,;:-]|$)/gu, "মিডওয়াইফারি"],
  [/(?<!\p{L})(?:অধিদষ্তর|অবিদষ্তর|অমিদষ্তর|অবধিদষ্তর|জবিদষ্র়|অধিদ্দ্বর|অধিদপ্তয়)(?=[।\s,;:-]|$)/gu, "অধিদপ্তর"],
  [/(?<!\p{L})(?:জবিদষ্র়ের|অধিদপ্তরেয্ন|অধিদপ্তরের)(?=[।\s,;:-]|$)/gu, "অধিদপ্তরের"],
  [/(?<!\p{L})(?:অগাধিত্যার|অগ্রাধিফায়|অগ্রািফায়|অগাধিকার)(?=[।\s,;:-]|$)/gu, "অগ্রাধিকার"],
  [/(?<!\p{L})পরিমার্ডন(?!\p{L})/gu, "পরিমার্জন"],
  [/(?<!\p{L})(?:দুর্ণম|দুর্দম)(?=\s+এলাকা)/gu, "দুর্গম"],
  [/(?<!\p{L})(?:সুপায়ভাইজার|সুপারভাইছায়|সুগারভাইছার|সুপায়তাইজার)(?=[।\s,/;:-]|$)/gu, "সুপারভাইজার"],
  [/(?<!\p{L})(?:সুগারভাইছায়গণ|সুপায়ভাইছারগণ)(?!\p{L})/gu, "সুপারভাইজারগণ"],
  [/(?<!\p{L})(?:পয়বততী|পরবতী)(?=\s+[০-৯0-9])/gu, "পরবর্তী"],
  [/(?<!\p{L})আবেদনফারী(?=[।\s,;:-]|$)/gu, "আবেদনকারী"],
  [/(?<!\p{L})আবেদনফারীর(?=[।\s,;:-]|$)/gu, "আবেদনকারীর"],
  [/(?<!\p{L})(?:করত্েে|ফরত্েে|ফায়তে)(?=\s+পার)/gu, "করতে"],
  [/\(\s*(?:050|0510|0570|০৫০|0S0)\s*\)/g, "(OSD)"],
  [/\bwww\.\s*(?:lisd|isd)\.gov\.bd\b/gi, "www.hsd.gov.bd"],
  [/\bwww\.denm\.gov\.bd\b/gi, "www.dgnm.gov.bd"],
  [/(?<=হাসপাতাল)\]স্বাস্থ্য/g, "/স্বাস্থ্য"],
  [/(?<=[\u0980-\u09FF][।;])\s+(?:[A-Za-z]{1,4}["”']?)\s*$/gm, ""],
  [/^\s*(?:[I(\[{]?\s*CS\s*[)\]}]?\s*)?CamScanner\s*$/gim, ""],
  [/(^|\n)([০-৯0-9]+[।.,]\s*)জনার(?=\s|$)/gm, "$1$2জনাব"],
  [/(?<!\p{L})বাধ্য(?=\s+ও\s+পরিবার)/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})(?:সচিবাপয়|সচিবাপ্য|সটিবালয়|সচিবাণ্য)(?=[।\s,;:-]|$)/gu, "সচিবালয়"],
  [/(?<!\p{L})স্বাধ্য(?=\s+সেবা)/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})বদপি(?=[।\s,/;:-]|$)/gu, "বদলি"],
  [/(?<!\p{L})(?:গরিবায়|গরিরার)(?=\s+কল্যাণ)/gu, "পরিবার"],
  [/(?<!\p{L})সিত্তিল(?=\s+সার্জন)/gu, "সিভিল"],
  [/(?<!\p{L})তয়াবধায়ক(?=[।\s,;:-]|$)/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})(?:কাউলিল|কাউল্িল)(?=[।\s,;:-]|$)/gu, "কাউন্সিল"],
  [/(?<!\p{L})(?:খ্রিন্টান্দ|খি”টাগ|খ্রিস্টান্দ|খ্রিস্টাগ|খ্রিন্টাগদ)(?=[।\s,;:-]|$)/gu, "খ্রিষ্টাব্দ"],
  [/(?<!\p{L})যুগ্সচিব(?!\p{L})/gu, "যুগ্মসচিব"],
];

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * A numbered scope reads ১। ২। ৩। ৪। ৫।; OCR turns ৩ into "ত" and ৪ into "81". When a block of
 * three or more numbered lines is out of sequence, the numbers are renumbered from the first one.
 * Lines keep their own delimiter, and a block that is already consecutive is left alone.
 */
function renumberLists(text: string): string {
  const lines = text.split("\n");
  const toAscii = (digits: string) =>
    digits.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
  const isItem = (line: string, expectedNext?: number) => {
    const delimited = /^([০-৯0-9]+)\s*[।.),!:]+\s+\S/.exec(line);
    if (delimited) {
      const value = Number(toAscii(delimited[1]));
      return value >= 1 && value <= 99 ? delimited : null;
    }
    if (expectedNext !== undefined) {
      const bare = /^([০-৯0-9]+)\s+(?!\()\S/.exec(line);
      if (bare && Number(toAscii(bare[1])) === expectedNext) return bare;
    }
    return null;
  };
  const isBrokenMarker = (line: string) => /^[a-zA-Z]{1,2}[।.),!]\s+\S/.exec(line);
  for (let start = 0; start < lines.length; ) {
    if (!isItem(lines[start])) {
      start += 1;
      continue;
    }
    // One item can wrap onto the next line; the block only ends at a line that is not an item and
    // not that single wrap. However, if 1..3 unnumbered entries sit between a list item (even one
    // with a broken marker like "so,") and a resuming item whose number equals currVal + 1 + k,
    // every one of those k lines is a list item whose leading number was clipped by OCR.
    const items = [start];
    const firstItemMatch = isItem(lines[start]);
    const itemVals = [firstItemMatch ? Number(toAscii(firstItemMatch[1])) : -1];
    let cursor = start;
    for (;;) {
      let next = cursor + 1;
      let wrapped = 0;
      const currMatch = isItem(lines[cursor]);
      const lastInferred = itemVals[itemVals.length - 1];
      const currVal = currMatch ? Number(toAscii(currMatch[1])) : lastInferred;
      let clippedGap = 0;
      if (currVal >= 1) {
        for (let k = 1; k <= 3 && cursor + k + 1 < lines.length; k += 1) {
          const spanOk = Array.from({ length: k }, (_, idx) => lines[cursor + 1 + idx]).every(
            (gapLine) =>
              gapLine.trim().length >= 8 &&
              !isItem(gapLine, currVal + 1) &&
              !isBrokenMarker(gapLine),
          );
          if (!spanOk) break;
          const after = isItem(lines[cursor + 1 + k]);
          const afterVal = after ? Number(toAscii(after[1])) : -1;
          if (afterVal === currVal + 1 + k) {
            clippedGap = k;
            break;
          }
          if (k === 1) {
            const endsComplete = /[;।]\s*$/.test(lines[cursor].trim());
            if (endsComplete && (afterVal >= currVal + 2 || isBrokenMarker(lines[cursor + 2]) !== null)) {
              clippedGap = 1;
              break;
            }
          }
        }
      }
      if (clippedGap > 0) {
        for (let add = 1; add <= clippedGap; add += 1) {
          items.push(cursor + add);
          itemVals.push(currVal + add);
        }
        cursor = cursor + clippedGap;
        continue;
      }
      const expectNext = currVal >= 1 ? currVal + 1 : undefined;
      while (next < lines.length && !isItem(lines[next], expectNext) && !isBrokenMarker(lines[next]) && lines[next].trim() && wrapped < 2) {
        next += 1;
        wrapped += 1;
      }
      if (next >= lines.length || (!isItem(lines[next], expectNext) && !isBrokenMarker(lines[next]))) break;
      const nextMatch = isItem(lines[next], expectNext);
      const nextVal = nextMatch ? Number(toAscii(nextMatch[1])) : currVal >= 1 ? currVal + 1 : -1;
      items.push(next);
      itemVals.push(nextVal);
      cursor = next;
    }
    const end = items[items.length - 1] + 1;
    if (items.length >= 3) {
      const firstMatch = isItem(lines[items[0]]);
      const numbers = items.map((line) => {
        const m = isItem(lines[line]);
        return m ? Number(toAscii(m[1])) : -1;
      });
      const consecutive = numbers.every((value, index) => value >= 1 && (index === 0 || value === numbers[index - 1] + 1));
      const allStrictlyIncreasingSmallGaps =
        items.length >= 8 &&
        numbers[0] >= 1 &&
        numbers.slice(0, 4).every((value, idx) => value >= 1 && (idx === 0 || value === numbers[idx - 1] + 1)) &&
        numbers.every((value, idx) => value >= 1 && (idx === 0 || (value > numbers[idx - 1] && value - numbers[idx - 1] <= 4)));
      if (!consecutive && !allStrictlyIncreasingSmallGaps && firstMatch) {
        const continuationStart =
          numbers[0] >= 10 &&
          numbers[0] <= 99 &&
          numbers.filter((n, idx) => n >= numbers[0] && Math.abs(n - (numbers[0] + idx)) <= 3).length >= Math.ceil(numbers.length / 2);
        const first = numbers[0] >= 1 && (numbers[0] <= 9 || continuationStart) ? numbers[0] : 1;
        const firstDelim = /^[০-৯0-9]+\s*\./.test(lines[items[0]]) ? "." : "।";
        items.forEach((line, position) => {
          const digits = String(first + position).replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)]);
          const original = lines[line].replace(/^([০-৯0-9]+)\s*,/, "$1.").replace(/^([০-৯0-9a-zA-Z]+)\s*[!)]/, "$1।");
          if (/^(?:[০-৯0-9]+|[a-zA-Z]{1,2}[।.),!])/.test(original)) {
            const replaced = original
              .replace(/^[০-৯0-9a-zA-Z]+/, digits)
              .replace(/^([০-৯0-9]+)\s*([।.])\s*[।৷,;:]+\s*(?=\S)/u, "$1$2 ")
              .replace(/^([০-৯0-9]+)\s*[।৷]{2,}/u, "$1।");
            lines[line] = /^[০-৯0-9]+\s*(?:[।.)]|\.)/.test(original)
              ? replaced
              : replaced.replace(/^([০-৯0-9]+)\s*[।.,)!\s]*/, `$1${firstDelim} `);
          } else {
            lines[line] = `${digits}${firstDelim} ${original}`;
          }
        });
      }
    }
    start = end;
  }
  return lines
    .map((line) =>
      line
        .replace(/^([০-৯0-9]+)\s*([।.])\s*[।৷,;:]+\s*(?=\S)/u, "$1$2 ")
        .replace(/^([০-৯0-9]+)\s*[।৷]{2,}/u, "$1।"),
    )
    .join("\n");
}

/** A token that is neither a Bengali word, a Latin word, a number, nor an address. */
const junkToken = /\S+/g;

function isSoot(token: string): boolean {
  if (token === "•" || /^[+\-–—=/&%]$/.test(token)) return false;
  return !/[\p{L}\p{N}@]/u.test(token);
}

/** A table row reads "ঢাকা beats —_| dhakadiv@dgnm.gov.bd": the Latin word is scan soot, the address is not. */
function stripStrayLatin(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (!/@[^\s]*\s*$/.test(line) || /[:;]/.test(line)) return line;
      return line
        .split(/\s+/)
        .filter((token) => {
          if (/@|^https?:/i.test(token)) return true;
          if (!/^[a-z]{4,}$/.test(token)) return true;
          return false;
        })
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    })
    .join("\n");
}

function fixGovEmails(text: string): string {
  return text
    .replace(/\b(www\.[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:gov|com|org|edu|net))\s+(bd)\b/gi, "$1.$2")
    .replace(/\b(g[o0]v)[.,;\s]*(bd)\b/gi, "gov.bd")
    .replace(/(@[A-Za-z0-9.-]*[A-Za-z0-9])\s*[,;]?\s*(gov\.bd)/gi, "$1.$2")
    .replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]*)\.\s+(bd|com|org|net|gov)\b/gi, "$1.$2")
    .replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]*?)\s*,\s*(gov|com|org|net)\./gi, "$1.$2.")
    .replace(/(?:^|\n)ই[- ]?মেইল[-–—\s]*[0-9.%*#?()©®=/a-zA-Z\s]{1,14}-(?=[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+)/gi, (m) =>
      `${m.startsWith("\n") ? "\n" : ""}ই-মেইল: `,
    )
    .replace(/(?:^|\n)([0-9.%*#?()©®=a-zA-Z\s]{1,12})-(?=[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\n|$))/g, (m, prefix: string) => {
      if (!/[0-9.%*#?()©®=]/.test(prefix)) return m;
      const lead = m.startsWith("\n") ? "\n" : "";
      return `${lead}ই-মেইল: `;
    });
}

/** Table rules print as barred boxes; OCR turns the bars into stray marks and brackets. */
function fixTableNoise(text: string): string {
  return text
    .replace(/^\s*[©®*•·]\s*/gm, "• ")
    .replace(/[[]\s*(?=\p{Script=Bengali})/gu, "")
    .replace(/\s*[|¦]\s*/g, " ")
    .replace(junkToken, (token) => (isSoot(token) ? " " : token))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([।,;:!?])/g, "$1");
}

/**
 * A dotted leader fills the gap before an office's phone or address and OCR returns it as a run of
 * dashes, dots and bars. Keep the text before the leader and its closing punctuation.
 */
function stripLeaderTail(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      line.replace(/[\s,;:]*[-–—_·.|]{3,}[\s\-–—_·.|:,;]*([;।])?\s*$/u, (tail: string, end?: string) =>
        end ?? (/[;।]/u.test(tail) ? ";" : ""),
      ),
    )
    .join("\n");
}

/**
 * A registration number prints as ৪৫.০৩.০০০০…; a pass can return "8৫.০৩" and "0৭" with the odd
 * ASCII digit inside a Bengali number. A digit run that already uses Bengali digits keeps them all,
 * and the Bengali ৪ — a glyph that looks like an 8 — is the usual Latin digit left in such a run.
 */
function fixMixedDigitRuns(text: string): string {
  const fixedDigits = text
    // Clean random Latin noise before a segmented Bengali registration/memo number ("AL~ ৪৫.০৩...").
    .replace(/^(?:[A-Za-z]{1,4}[~.|¦:-]{0,2})\s+(?=[০-৯0-9]{2}[.,][০-৯0-9]{2})/gm, "নং- ")
    .replace(/[0-9০-৯][0-9০-৯.,/:-]*[0-9০-৯]/g, (run) => {
      if (!/[০-৯]/.test(run) || !/[0-9]/.test(run)) return run;
      const latin = run.match(/[0-9]/g) ?? [];
      const lone = latin.length === 1 ? latin[0] : "";
      return run.replace(/[0-9]/g, (digit) => (lone === "8" && digit === "8" ? "৪" : BANGLA_DIGITS[Number(digit)]));
    });
  // Clean doubled separators inside long segmented registration numbers (",." -> ".") and trailing ",২৬-".
  return fixedDigits
    .replace(/(?<=[০-৯]{2})[.,]{2,}(?=[০-৯]{2})/g, ".")
    .replace(/(?<=[০-৯]{3}),(?=[০-৯]{2}[-–—])/g, ".");
}

export function repairOcrText(text: string): string {
  if (!text) return text;
  let out = fixGovEmails(text);
  // Before the noise filter: a leader token holds no letters, so the filter would take its closing
  // ";" with it.
  out = stripLeaderTail(out);
  for (const [pattern, replacement] of wordFixes) out = out.replace(pattern, replacement);
  out = fixTableNoise(out);
  out = stripStrayLatin(fixMixedDigitRuns(out));
  out = out
    .split("\n")
    .map((line) => line.replace(/^\s+|\s+$/g, "").replace(/^([০-৯0-9]+)\s*।{2,}/u, "$1।"))
    .join("\n");
  return renumberLists(out);
}
