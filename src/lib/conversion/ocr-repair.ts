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
  [/\bPDS-aa\b/gi, "PDS-এর"],
  [/\)\s*-\s*aa\b/gi, ")-এর"],
  // Same page, same table: the P of PDS comes back as a Bengali চ with a broken bracket.
  [/(?<!\p{L})চু\s*\)\s*9(?!\p{N})/gu, "PDS"],
  [/(?<!\p{L})সাটিফিকেট(?!\p{L})/gu, "সার্টিফিকেট"],
  [/(?<!\p{L})ইনস্মাক্টর(?!\p{L})/gu, "ইনস্ট্রাক্টর"],
  [/(?<!\p{L})হিসার(?!\p{L})/gu, "হিসাব"],
  [/(?<!\p{L})গ্রহনযোগ্য(?!\p{L})/gu, "গ্রহণযোগ্য"],
  [/(?<!\p{L})গ্রহনের(?!\p{L})/gu, "গ্রহণের"],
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
    const match = /^([০-৯0-9]+)\s*(?:[।)]|\.)?\s+/.exec(line);
    if (!match) return null;
    const value = Number(toAscii(match[1]));
    return value >= 1 && value <= 99 ? match : null;
  };
  for (let start = 0; start < lines.length; ) {
    if (!isItem(lines[start])) {
      start += 1;
      continue;
    }
    // One item can wrap onto the next line; the block only ends at a line that is not an item and
    // not that single wrap.
    const items = [start];
    let cursor = start;
    for (;;) {
      let next = cursor + 1;
      let wrapped = 0;
      while (next < lines.length && !isItem(lines[next]) && lines[next].trim() && wrapped < 1) {
        next += 1;
        wrapped += 1;
      }
      if (next >= lines.length || !isItem(lines[next])) break;
      items.push(next);
      cursor = next;
    }
    const end = items[items.length - 1] + 1;
    if (items.length >= 3) {
      const numbers = items.map((line) => Number(toAscii(isItem(lines[line])![1])));
      const consecutive = numbers.every((value, index) => index === 0 || value === numbers[index - 1] + 1);
      if (!consecutive) {
        const first = numbers[0] >= 1 && numbers[0] <= 9 ? numbers[0] : 1;
        items.forEach((line, position) => {
          const digits = String(first + position).replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)]);
          const original = lines[line];
          const replaced = original.replace(/^[০-৯0-9]+/, digits);
          lines[line] = /^[০-৯0-9]+\s*(?:[।)]|\.)/.test(original)
            ? replaced
            : replaced.replace(/^([০-৯0-9]+)\s*/, "$1। ");
        });
      }
    }
    start = end;
  }
  return lines.join("\n");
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
    .replace(/\b(g[o0]v)[.,;\s]*(bd)\b/gi, "gov.bd")
    .replace(/(@[A-Za-z0-9.-]*[A-Za-z0-9])\s*[,;]?\s*(gov\.bd)/gi, "$1.$2")
    .replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]*)\.\s+(bd|com|org|net|gov)\b/gi, "$1.$2")
    .replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]*?)\s*,\s*(gov|com|org|net)\./gi, "$1.$2.");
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
    .map((line) => line.replace(/^\s+|\s+$/g, ""))
    .join("\n");
  return renumberLists(out);
}
