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

const LIST_PREFIX = /^([•●▪◦*\-–—]|\(?[0-9০-৯]+[.)])\s+/;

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
  if (Math.abs(first.y - second.y) > Math.max(first.size, second.size) * 3) return false;
  const left = lettersOf(first.text);
  const right = lettersOf(second.text);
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
export function drawnTableBlock(table: DetectedTable, size: number): TableBlock {
  const rows = Array.from({ length: table.rows }, () => Array.from({ length: table.cols }, () => ""));
  for (const cell of table.cells) {
    if (cell.row < rows.length && cell.col < table.cols) rows[cell.row][cell.col] = cell.text;
  }
  const repaired = repairTableEmails(rows);
  const headerRow = repaired[0] ?? [];
  const average = headerRow.length ? headerRow.join("").length / headerRow.length : 0;
  return {
    kind: "table",
    rows: repaired,
    widths: table.widths,
    header: rows.length >= 3 && average <= 30,
    size,
    y: size,
    spans: table.cells,
    cols: table.cols,
  };
}

export function buildBlocks(page: ExtractedPage): { blocks: Block[]; tables: number } {
  const lines = page.lines;
  const body = bodySize(lines);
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
        header: rows.length >= 3 && averageCellLength <= 30,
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

  // A drawn table is placed by the page position it occupied, and its own lines are not re-read
  // as paragraphs: that is what kept the cells turning into loose columns of text.
  const bands = drawn
    .map((table) => ({
      block: drawnTableBlock(table, body),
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
    // Keeping only the first is what stops the Word file repeating an entry.
    if (previousKept && sameRead(previousKept, line)) continue;
    previousKept = line;

    const ratio = line.size / body;
    const headingLevel: 1 | 2 | null =
      line.text.length <= 110 && ratio >= 1.45 ? 1 : line.text.length <= 110 && ratio >= 1.16 ? 2 : null;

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

    const previousLine = index > 0 ? lines[index - 1] : null;
    const previousUsed = tables.has(index - 1);
    const indent = Math.max(0, Math.round(line.x0 - page.left));
    const list = LIST_PREFIX.test(line.text);
    const isNew =
      !paragraph ||
      previousUsed ||
      !previousLine ||
      paragraph.align !== (line.align === "justify" ? "left" : line.align) ||
      list ||
      Math.abs(indent - paragraph.indent) > body * 1.6 ||
      previousLine.y - line.y > Math.max(previousLine.size, line.size) * 1.6 ||
      (/[।!?]$/.test(previousLine.text) && previousLine.text.length < 40);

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
      const joinsWithoutSpace = /-$/.test(paragraph.text) && /^[a-z]/.test(line.text);
      paragraph.text = joinsWithoutSpace
        ? `${paragraph.text.slice(0, -1)}${line.text}`
        : `${paragraph.text} ${line.text}`;
      paragraph.text = paragraph.text.replace(/\s+/g, " ").trim();
    }
  }
  flush();
  pushTablesAbove(-Infinity);

  return { blocks, tables: tables.size + drawn.length };
}
