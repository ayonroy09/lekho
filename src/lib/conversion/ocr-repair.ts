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
  [/(?<!\S)তীদের(?!\S)/g, "তাদের"],
  [/(?<!\S)জনা(?!\S)/g, "জন্য"],
  [/(?<!\S)প্রমানক(?!\S)/g, "প্রমাণক"],
  [/(?<!\S)প্রসঙ্গো(?!\S)/g, "প্রসঙ্গে"],
  [/\bলক্ষ(?= নার্সিং)/g, "লক্ষ্য"],
  [/তারিখ\?/g, "তারিখ:"],
  [/\bPDS-aa\b/gi, "PDS-এর"],
  [/\)\s*-\s*aa\b/gi, ")-এর"],
  [/\b209-এর\b/g, "PDS-এর"],
];

/** A token that is neither a Bengali word, a Latin word, a number, nor an address. */
const junkToken = /\S+/g;

function isSoot(token: string): boolean {
  if (token === "•") return false;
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

export function repairOcrText(text: string): string {
  if (!text) return text;
  let out = fixGovEmails(text);
  for (const [pattern, replacement] of wordFixes) out = out.replace(pattern, replacement);
  out = fixTableNoise(out);
  out = stripStrayLatin(out);
  return out
    .split("\n")
    .map((line) => line.replace(/^\s+|\s+$/g, ""))
    .join("\n");
}
