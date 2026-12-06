import type { Align, ExtractedPage, TextLine } from "./extract";
import type { DetectedTable, GridCell } from "./rules";
import { repairTableEmails } from "./rules";

export type HeadingBlock = { kind: "heading"; text: string; level: 1 | 2; align: Align; size: number; y: number };
export type ParagraphBlock = {
  kind: "paragraph";
  text: string;
  align: Align;
  size: number;
  indent: number;
  bold: boolean;
  list: boolean;
  y: number;
};
export type TableBlock = {
  kind: "table";
  rows: string[][];
  widths: number[];
  header: boolean;
  size: number;
  y: number;
  /** Cells as the paper drew them; a cell with rowSpan 2 is merged, not an empty neighbour. */
  spans?: GridCell[];
  cols?: number;
};
export type Block = HeadingBlock | ParagraphBlock | TableBlock;

const LIST_PREFIX = /^([•●▪◦*\-–—]|\(?[0-9০-৯]+[.)।৷])\s+/;

function bodySize(lines: TextLine[]): number {
  const buckets = new Map<number, number>();
  for (const line of lines) {
    const key = Math.round(line.size * 2) / 2;
    buckets.set(key, (buckets.get(key) ?? 0) + line.text.length);
  }
  let best = 10;
  let weight = -1;
  for (const [size, count] of buckets) {
    if (count > weight) {
      best = size;
      weight = count;
    }
  }
  return best;
}

function isRowCandidate(line: TextLine): boolean {
  if (LIST_PREFIX.test(line.text)) return false;
  if (line.cells.length < 2 || line.cells.length > 7) return false;
  if (line.text.length < 3 || line.text.length > 220) return false;
  return line.cells.every((cell) => cell.text.length <= 90);
}

function compatibleRow(first: TextLine, next: TextLine): boolean {
  if (next.cells.length !== first.cells.length) return false;
  return first.cells.every((cell, index) => Math.abs(cell.x0 - next.cells[index].x0) <= 20);
}

/** Letters only, so a duplicate that picked up a stray dot or a leader still compares equal. */
function lettersOf(text: string): string {
  // A Bengali line with a stray Latin leader crumb ("whole", "eees") is still the same printed line,
  // so compare the Bengali letters when there are enough of them to identify the line.
  const bengali = text.match(/[\u0980-\u09FF]/g);
  if (bengali && bengali.length >= 6) return bengali.join("").toLowerCase();
  return text.replace(/[^\u0980-\u09FFa-zA-Z]/g, "").toLowerCase();
}

/**
 * Whether two lines are the same printed line read twice. Faint print makes the second read differ by
 * a letter or a trailing mark, so the comparison is on the opening run of letters, not the whole text.
 */
function sameRead(first: TextLine, second: TextLine): boolean {
  const gap = Math.abs(first.y - second.y);
  if (gap > Math.max(first.size, second.size) * 3) return false;
  const left = lettersOf(first.text);
  const right = lettersOf(second.text);
  if (
    left.length >= 5 &&
    right.length >= 5 &&
    (left.startsWith(right) || right.startsWith(left)) &&
    !LIST_PREFIX.test(first.text) &&
    !LIST_PREFIX.test(second.text)
  ) {
    const headerLimit =
      first.text.length <= 36 && second.text.length <= 36
        ? Math.max(first.size, second.size) * 3.2
        : Math.max(first.size, second.size) * 1.6;
    if (gap <= headerLimit) return true;
  }
  const alnum = (t: string) => t.replace(/[^\u0980-\u09FF০-৯0-9]/g, "");
  const aAl = alnum(first.text);
  const bAl = alnum(second.text);
  if (
    gap <= Math.max(first.size, second.size) * 2.2 &&
    aAl.length >= 8 &&
    bAl.length >= 8 &&
    !LIST_PREFIX.test(first.text) &&
    !LIST_PREFIX.test(second.text)
  ) {
    if (aAl.includes(bAl) || bAl.includes(aAl)) return true;
    const dateRe = /[০-৯0-9]{1,2}\/[০-৯0-9]{1,2}\/[০-৯0-9]{2,4}/;
    const aDate = dateRe.exec(first.text)?.[0];
    const bDate = dateRe.exec(second.text)?.[0];
    if (aDate && aDate === bDate && first.text.length < second.text.length * 0.65) return true;
  }
  if (left.length < 12 || right.length < 12) return false;
  if (left === right) return true;
  if (Math.min(left.length, right.length) / Math.max(left.length, right.length) < 0.9) return false;
  // Faint print costs a letter here and there ("হালনাগাদ" for "হালমাগাদ"), so two reads of one line
  // are compared by how few edits separate them rather than by an exact match.
  return editsWithin(left, right, 4);
}

/** Whether two strings are at most `limit` single-character insertions, deletions or swaps apart. */
function editsWithin(first: string, second: string, limit: number): boolean {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let row = 1; row <= first.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= second.length; column += 1) {
      const swap = first[row - 1] === second[column - 1] ? 0 : 1;
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + swap);
    }
    previous = current;
  }
  return previous[second.length] <= limit;
}

/** Turns a table found by its printed rules into a block, keeping merged cells merged. */
export function drawnTableBlock(
  table: DetectedTable,
  size: number,
  pageHeight = 842,
  knownDomains: string[] = [],
): TableBlock {
  const rows = Array.from({ length: table.rows }, () => Array.from({ length: table.cols }, () => ""));
  for (const cell of table.cells) {
    if (cell.row < rows.length && cell.col < table.cols) rows[cell.row][cell.col] = cell.text;
  }
  const normalized = rows.map((row) =>
    row.map((cell, ci) => {
      const nextCell = row[ci + 1] ?? "";
      if (cell === "সিলেটে" && /sylhet/i.test(nextCell)) return "সিলেট";
      return cell;
    }),
  );
  const repaired = repairTableEmails(normalized, knownDomains);
  const headerRow = repaired[0] ?? [];
  const average = headerRow.length ? headerRow.join("").length / headerRow.length : 0;
  return {
    kind: "table",
    rows: repaired,
    widths: table.widths,
    header: rows.length >= 3 && average <= 30,
    size,
    y: pageHeight - table.y0,
    spans: table.cells,
    cols: table.cols,
  };
}

export function buildBlocks(page: ExtractedPage): { blocks: Block[]; tables: number } {
  const lines = page.lines;
  const body = bodySize(lines);
  const steps = lines
    .slice(1)
    .map((line, i) => lines[i].y - line.y)
    .filter((step) => step > body * 0.8 && step < body * 2.8)
    .sort((a, b) => a - b);
  const medianStep = steps.length > 0 ? steps[Math.floor(steps.length / 2)] : body * 1.45;
  const blocks: Block[] = [];
  const tables = new Map<number, { end: number; block: TableBlock }>();
  const drawn = (page.tables ?? []).filter((table) => table.cells.some((cell) => cell.text));

  for (let index = 0; index < lines.length && drawn.length === 0; index += 1) {
    if (!isRowCandidate(lines[index])) continue;
    const run = [index];
    let cursor = index + 1;
    while (cursor < lines.length && isRowCandidate(lines[cursor])) {
      const previous = lines[run[run.length - 1]];
      const candidate = lines[cursor];
      const gap = previous.y - candidate.y;
      if (!compatibleRow(lines[run[0]], candidate) || gap > Math.max(previous.size, candidate.size) * 3.4) break;
      run.push(cursor);
      cursor += 1;
    }
    if (run.length < 2) continue;

    const rows = run.map((lineIndex) => lines[lineIndex].cells.map((cell) => cell.text));
    const first = lines[run[0]];
    const isLetterheadMarginFalseTable =
      run.length === 2 &&
      rows.some((r) => /^(?:www\.|https?:)/i.test(r[0].trim())) &&
      first.y > page.height * 0.68 &&
      rows.every((r) => r.slice(1).every((c) => !/@/.test(c) && (c.match(/[\u0980-\u09FF]/g)?.length ?? 0) < 2));
    if (isLetterheadMarginFalseTable) continue;
    const starts = first.cells.map((cell) => cell.x0);
    const lastCell = first.cells[first.cells.length - 1];
    const spansPage = starts[0] - page.left <= 14;
    const tableRight = spansPage ? page.right : Math.max(lastCell.x1, ...first.cells.map((cell) => cell.x1)) + 18;
    const edges = [...starts, Math.max(tableRight, lastCell.x1 + 12)];
    const widths = edges.slice(1).map((edge, i) => Math.max(24, edge - edges[i]));
    const averageCellLength = rows[0].reduce((sum, cell) => sum + cell.length, 0) / rows[0].length;

    tables.set(index, {
      end: run[run.length - 1],
      block: {
        kind: "table",
        rows,
        widths,
        header: rows.length >= 2 && averageCellLength <= 26,
        size: first.size,
        y: first.y,
      },
    });
    index = run[run.length - 1];
  }

  let paragraph: ParagraphBlock | null = null;
  let previousKept: TextLine | null = null;
  const flush = () => {
    if (paragraph) blocks.push(paragraph);
    paragraph = null;
  };

  const pageDomains: string[] = [];
  for (const l of lines) {
    for (const m of l.text.matchAll(/(?:@|www\.)([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/gi)) {
      pageDomains.push(m[1].toLowerCase());
    }
  }
  // A drawn table is placed by the page position it occupied, and its own lines are not re-read
  // as paragraphs: that is what kept the cells turning into loose columns of text.
  const bands = drawn
    .map((table) => ({
      block: drawnTableBlock(table, body, page.height, pageDomains),
      top: page.height - table.y0,
      bottom: page.height - table.y1,
    }))
    .sort((left, right) => right.top - left.top);
  const pending = [...bands];
  const insideBand = (line: TextLine) => bands.some((band) => line.y > band.bottom - 2 && line.y < band.top + 2);

  const pushTablesAbove = (y: number) => {
    while (pending.length > 0 && pending[0].top >= y) {
      flush();
      blocks.push(pending.shift()!.block);
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    pushTablesAbove(lines[index].y);
    const table = tables.get(index);
    if (table) {
      flush();
      blocks.push(table.block);
      index = table.end;
      continue;
    }

    const line = lines[index];
    if (insideBand(line)) continue;
    if (line.text.trim().length === 0) continue;
    // Two passes over one page can print the same line twice: the second read sits on the first.
    // Keeping only the read with more Bengali content prevents duplicate lines and drops trailing Latin crumbs.
    if (previousKept && sameRead(previousKept, line)) {
      const bnCount = (t: string) => (t.match(/[\u0980-\u09FF]/g) ?? []).length;
      if (paragraph && bnCount(line.text) > bnCount(previousKept.text) + 1) {
        paragraph.text = paragraph.text.endsWith(previousKept.text)
          ? `${paragraph.text.slice(0, -previousKept.text.length)}${line.text}`
          : paragraph.text;
        previousKept = line;
      } else if (!paragraph && blocks.length > 0) {
        const prevBlock = blocks[blocks.length - 1];
        if (
          prevBlock.kind === "paragraph" &&
          prevBlock.text === previousKept.text &&
          line.text.length > previousKept.text.length
        ) {
          prevBlock.text = line.text;
          previousKept = line;
        }
      }
      continue;
    }
    const prevKeptForGap = previousKept;
    previousKept = line;

    const ratio = line.size / body;
    const nonOcrHeading = page.source !== "ocr";
    const ocrHeadingBlocked =
      !nonOcrHeading &&
      (LIST_PREFIX.test(line.text) ||
        /^(?:নং|স্মারক|তারিখ|সূত্র|ই[- ]?মেইল)\s*[-–—:ঃ]/i.test(line.text) ||
        /[।৷,;:\-–—]$/.test(line.text) ||
        line.text.length > 48 ||
        (prevKeptForGap !== null && !/[।৷!?:ঃ]$/.test(prevKeptForGap.text) && prevKeptForGap.text.length >= 34));
    const headingLevel: 1 | 2 | null =
      !ocrHeadingBlocked && line.text.length <= 110 && ratio >= (nonOcrHeading ? 1.45 : 1.55)
        ? 1
        : !ocrHeadingBlocked && line.text.length <= 110 && ratio >= (nonOcrHeading ? 1.16 : 1.28)
          ? 2
          : null;

    if (headingLevel) {
      flush();
      const previous = blocks[blocks.length - 1];
      if (
        previous?.kind === "heading" &&
        previous.level === headingLevel &&
        previous.size === line.size &&
        previous.align === line.align
      ) {
        previous.text = `${previous.text} ${line.text}`;
      } else {
        blocks.push({ kind: "heading", text: line.text, level: headingLevel, align: line.align, size: line.size, y: line.y });
      }
      continue;
    }

    const previousLine = prevKeptForGap ?? (index > 0 ? lines[index - 1] : null);
    const previousUsed = tables.has(index - 1);
    const indent = Math.max(0, Math.round(line.x0 - page.left));
    const list = LIST_PREFIX.test(line.text);
    const sameFlowAlign = (a: Align, b: Align) => (a === "justify" ? "left" : a) === (b === "justify" ? "left" : b);
    const endsTerminal = previousLine ? /[।৷!?:ঃ]\s*$/.test(previousLine.text) : false;
    const endsListItem = previousLine ? /;\s*$/.test(previousLine.text) : false;
    const shortPrevHeader =
      previousLine !== null && previousLine.text.length < 34 && !/[,;:\-–—]$/.test(previousLine.text);
    const shortPrevSentence = previousLine
      ? endsListItem || (endsTerminal && previousLine.text.length < 75)
      : false;
    const lineGap = previousLine ? previousLine.y - line.y : 0;
    const closeLimit = endsTerminal
      ? Math.max(previousLine!.size, line.size) * 1.55
      : Math.max(Math.max(previousLine?.size ?? body, line.size) * 2.25, medianStep * 1.38);
    const closeLine = previousLine ? lineGap <= closeLimit : false;
    const sameMarginOrHanging =
      paragraph !== null &&
      (Math.abs(indent - paragraph.indent) <= body * 1.8 || (indent > paragraph.indent && indent - paragraph.indent <= body * 3.8 && !shortPrevSentence));
    const isNew =
      !paragraph ||
      previousUsed ||
      !previousLine ||
      !sameFlowAlign(paragraph.align, line.align) ||
      list ||
      !closeLine ||
      !sameMarginOrHanging ||
      shortPrevHeader ||
      shortPrevSentence;

    if (isNew) {
      flush();
      paragraph = {
        kind: "paragraph",
        text: line.text,
        align: line.align,
        size: body,
        indent,
        bold: line.bold,
        list,
        y: line.y,
      };
    } else if (paragraph) {
      const joinsEnglishHyphen = /-$/.test(paragraph.text) && /^[a-z]/.test(line.text);
      const joinsBanglaHyphen = /[\u0980-\u09FF]-$/.test(paragraph.text) && /^[\u0980-\u09FF]/.test(line.text);
      paragraph.text = joinsEnglishHyphen
        ? `${paragraph.text.slice(0, -1)}${line.text}`
        : joinsBanglaHyphen
          ? `${paragraph.text}${line.text}`
          : `${paragraph.text} ${line.text}`;
      paragraph.text = paragraph.text.replace(/\s+/g, " ").trim();
    }
  }
  flush();
  pushTablesAbove(-Infinity);

  return { blocks, tables: tables.size + drawn.length };
}
