import { applySafeFixes as applySafeIssues, proofread, type Issue } from "./proofing";

const BENGALI_LETTER = /[\u0985-\u09B9\u09CE\u09DC-\u09DF]/;
const VOWEL_SIGN = /[\u09BE-\u09CD\u09D7\u09E2\u09E3]/;

export type { Issue, IssueKind } from "./proofing";
export { proofread, applyIssue, issueStats, suggestWords } from "./proofing";

/** The shape the older proof panel and the tools page already render. */
export type Finding = { rule: string; message: string; excerpt: string; index: number; fix?: string };

/**
 * Rule-based checks, not a dictionary: every rule here is a sequence Unicode Bengali cannot legally
 * produce, so a hit is a real defect from a bad conversion rather than a spelling opinion.
 */
export function checkText(text: string): Finding[] {
  return proofread(text).map((issue) => ({
    rule: issue.rule,
    message: issue.message,
    index: issue.index,
    excerpt: text.slice(Math.max(0, issue.index - 8), issue.index + Math.max(issue.length, 6) + 6),
    fix: issue.after ?? undefined,
  }));
}

export function applySafeFixes(text: string, issues?: Issue[]): string {
  return applySafeIssues(text, issues);
}

export type TextStats = {
  characters: number;
  charactersNoSpace: number;
  words: number;
  sentences: number;
  paragraphs: number;
  banglaRatio: number;
};

export function textStats(text: string): TextStats {
  const characters = [...text].length;
  const charactersNoSpace = [...text.replace(/\s/g, "")].length;
  const bangla = [...text].filter((char) => BENGALI_LETTER.test(char) || VOWEL_SIGN.test(char)).length;
  return {
    characters,
    charactersNoSpace,
    words: text.split(/\s+/).filter(Boolean).length,
    sentences: (text.match(/[।.!?]+/g) ?? []).length,
    paragraphs: text.split(/\n{1,}/).filter((line) => line.trim()).length,
    banglaRatio: charactersNoSpace ? Math.round((bangla / charactersNoSpace) * 100) : 0,
  };
}
