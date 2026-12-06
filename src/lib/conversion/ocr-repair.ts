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
  [/([০-৯0-9]{1,2}\/[০-৯0-9]{1,2}\/[০-৯0-9]{4})\s+sre(?!\p{L})/giu, "$1 খ্রিষ্টাব্দ"],
  [/\b(PDS|PMIS|NID)\s*[-–—]\s*(?:9F|aa|sa)\b/gi, "$1-এর"],
  [/\bPDS\s*[-–—]\s*(?:9|9%|93|94|aa|sa|9F)(?=\s+(?:হালনাগাদ|তথ্য|সংযুক্ত|এ(?!\p{L})))/giu, "PDS-এ"],
  [/\)\s*-\s*aa\b/gi, ")-এর"],
  // Same page, same table: the P of PDS comes back as a Bengali চ/চুগ with a broken bracket.
  [/(?<!\p{L})[চপ]ু?গ?\s*['’]?\)\s*['’]?[39S](?!\p{N})/gu, "PDS"],
  [/(?<!\p{L})71735(?=-এর)/gu, "PDS"],
  [/\bNID\s+(?:08[:.]?0|০৪[:.]?০)\b/gi, "NID Card"],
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
  [/(?<!\p{L})প্রয়োজনায়(?!\p{L})/gu, "প্রয়োজনীয়"],
  [/(?<!\p{L})একাপ্ত(?!\p{L})/gu, "একান্ত"],
  [/(?<!\p{L})বিডাগ(?!\p{L})/gu, "বিভাগ"],
  [/(?<!\p{L})সাটিফিকেট(?!\p{L})/gu, "সার্টিফিকেট"],
  [/(?<!\p{L})ইন(?:স্ম|ন্ম)াক্টর(?!\p{L})/gu, "ইনস্ট্রাক্টর"],
  [/(?<!\p{L})ইনন্টিটিউট(?!\p{L})/gu, "ইনস্টিটিউট"],
  [/(?<!\p{L})হালমাগাদ(?!\p{L})/gu, "হালনাগাদ"],
  [/(?<!\p{L})অধাক্ষ(?!\p{L})/gu, "অধ্যক্ষ"],
  [/(?<!\p{L})অফিসারী(?=[,;।\s]|$)/gu, "অফিসার"],
  [/(?<!\p{L})কো-অর্ডিনেটরী(?=[,;।\s]|$)/gu, "কো-অর্ডিনেটর"],
  [/(?<!\p{L})সম্বিবেশ(?!\p{L})/gu, "সন্নিবেশ"],
  [/(?<!\p{L})(?:সুদ্ভুভাবে|সুষ্ভুভাবে|সৃষ্ভুভাবে)(?!\p{L})/gu, "সুষ্ঠুভাবে"],
  [/(?<!\p{L})পাঠযোগায(?!\p{L})/gu, "পাঠযোগ্য"],
  [/(?<!\p{L})নাসিং(?=[।\s,;:-]|$)/gu, "নার্সিং"],
  [/(?<!\p{L})নালিং(?=[।\s,;:-]|$)/gu, "নার্সিং"],
  [/(?<!\p{L})হাল্পাত্তাল(?=[।\s,;:-]|$)/gu, "হাসপাতাল"],
  [/(?<!\p{L})হাসপাত্তাল(?=[।\s,;:-]|$)/gu, "হাসপাতাল"],
  [/(?<!\p{L})মিউওয়াইফারি(?!\p{L})/gu, "মিডওয়াইফারি"],
  [/(?<!\p{L})স্থাস্থ্য(?!\p{L})/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})স্বাস্থ(?=\s+সেবা)/gu, "স্বাস্থ্য"],
  [/(?<!\p{L})কলাাণ(?!\p{L})/gu, "কল্যাণ"],
  [/(?<!\p{L})অন্যানা(?!\p{L})/gu, "অন্যান্য"],
  [/(?<!\p{L})বাজ্ঞেট(?!\p{L})/gu, "বাজেট"],
  [/(?<!\p{L})আবশি্যিক(?:ভাবে|ৃভাবে|ৃভারবে)(?!\p{L})/gu, "আবশ্যিকভাবে"],
  [/(?<!\p{L})প্রাসঙ্পিক(?!\p{L})/gu, "প্রাসঙ্গিক"],
  [/(?<!\p{L})কর্মকা(?=[,;।\s]|$)/gu, "কর্মকর্তা"],
  [/(?<!\p{L})উপছ্ঞেলা(?!\p{L})/gu, "উপজেলা"],
  [/(?<!\p{L})হিসার(?!\p{L})/gu, "হিসাব"],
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
  [/(?<!\p{L})(?:জ্াতার্থে|জ্যাতার্থে|ডঞাতার্থে|ড্বাতার্থে)(?!\p{L})/gu, "জ্ঞাতার্থে"],
  [/(?<!\p{L})(?:চ139|চ১১৯|ঢা\)৪)(?=-এ(?!\p{L})|-এর(?!\p{L}))/gu, "PDS"],
  [/(?<!\p{L})তত্বাবধায়ক/gu, "তত্ত্বাবধায়ক"],
  [/(?<!\p{L})প্রাসঙ্ণিক(?!\p{L})/gu, "প্রাসঙ্গিক"],
  [/(?<!\p{L})কলেজ্ব(?=[।\s,/;:-]|$)/gu, "কলেজ"],
  [/(?<!\p{L})ইনস্মাস্টর(?!\p{L})/gu, "ইনস্ট্রাক্টর"],
  [/(?<!\p{L})সিডিল(?=\s+সার্জন)/gu, "সিভিল"],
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
  const isItem = (line: string) => {
    const match = /^([০-৯0-9]+)\s*(?:[।.),!:;]+)?\s+\S/.exec(line);
    if (!match) return null;
    const value = Number(toAscii(match[1]));
    return value >= 1 && value <= 99 ? match : null;
  };
  const isBrokenMarker = (line: string) => /^[a-zA-Z]{1,2}[।.),!]\s+\S/.exec(line);
  for (let start = 0; start < lines.length; ) {
    if (!isItem(lines[start])) {
      start += 1;
      continue;
    }
    // One item can wrap onto the next line; the block only ends at a line that is not an item and
    // not that single wrap. However, if a numbered line ending cleanly with `;`/`।` sits right
    // above an unnumbered entry and the line after that resumes numbering (`curr + 2` or higher),
    // the middle line is a list item whose leading number was clipped by OCR.
    const items = [start];
    let cursor = start;
    for (;;) {
      let next = cursor + 1;
      let wrapped = 0;
      const currMatch = isItem(lines[cursor]);
      const currVal = currMatch ? Number(toAscii(currMatch[1])) : -1;
      const endsComplete = /[;।]\s*$/.test(lines[cursor].trim());
      const nextNext = cursor + 2 < lines.length ? isItem(lines[cursor + 2]) : null;
      const nextNextVal = nextNext ? Number(toAscii(nextNext[1])) : -1;
      const clippedNextNumber =
        currVal >= 1 &&
        endsComplete &&
        next < lines.length &&
        !isItem(lines[next]) &&
        !isBrokenMarker(lines[next]) &&
        lines[next].trim().length >= 8 &&
        ((nextNext !== null && nextNextVal >= currVal + 2) ||
          (cursor + 2 < lines.length && isBrokenMarker(lines[cursor + 2]) !== null));
      if (!clippedNextNumber) {
        while (next < lines.length && !isItem(lines[next]) && !isBrokenMarker(lines[next]) && lines[next].trim() && wrapped < 2) {
          next += 1;
          wrapped += 1;
        }
      }
      if (next >= lines.length || (!isItem(lines[next]) && !isBrokenMarker(lines[next]) && !clippedNextNumber)) break;
      items.push(next);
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
      if (!consecutive && firstMatch) {
        const first = numbers[0] >= 1 && numbers[0] <= 9 ? numbers[0] : 1;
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
              : replaced.replace(/^([০-৯0-9]+)\s*/, "$1। ");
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
    .replace(/(?:^|\n)([0-9.%*#?()©®a-zA-Z\s]{1,12})-(?=[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\n|$))/g, (m, prefix: string) => {
      if (!/[0-9.%*#?()©®]/.test(prefix)) return m;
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
  return text.replace(/[0-9০-৯][0-9০-৯.,/:-]*[0-9০-৯]/g, (run) => {
    if (!/[০-৯]/.test(run) || !/[0-9]/.test(run)) return run;
    const latin = run.match(/[0-9]/g) ?? [];
    const lone = latin.length === 1 ? latin[0] : "";
    return run.replace(/[0-9]/g, (digit) => (lone === "8" && digit === "8" ? "৪" : BANGLA_DIGITS[Number(digit)]));
  });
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
