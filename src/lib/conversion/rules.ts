/**
 * A form's printed rules are the only reliable table geometry on a scan: guessing from word spacing
 * merges cells the paper keeps apart and invents columns that are not there. This module finds the
 * drawn lines in a rendered page and turns them into a grid of cells.
 *
 * Everything here works on a grayscale buffer, so the browser (canvas) and the fidelity harness
 * (raw pixels of a rendered page) run exactly the same code.
 */

export type GrayImage = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };

export type HRule = { y: number; x0: number; x1: number };
export type VRule = { x: number; y0: number; y1: number };

/** A table's geometry in the page's own points, with the origin at the top-left. */
export type TableGrid = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Column boundaries, left to right: `cols.length - 1` columns. */
  cols: number[];
  /** Row boundaries, top to bottom: `rows.length - 1` rows. */
  rows: number[];
  horizontal: HRule[];
  vertical: VRule[];
};

export type GridWord = { text: string; x0: number; x1: number; top: number; bottom: number };

export type GridCell = { text: string; col: number; row: number; colSpan: number; rowSpan: number };

export type DetectedTable = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Column widths in points. */
  widths: number[];
  cells: GridCell[];
  rows: number;
  cols: number;
};

/** Otsu's threshold: scans vary in brightness, and a fixed cut-off loses the pale rules. */
function otsu(data: GrayImage["data"], width: number, height: number): number {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < width * height; i += 1) histogram[data[i]] += 1;
  const total = width * height;
  let sum = 0;
  for (let value = 0; value < 256; value += 1) sum += value * histogram[value];
  let sumB = 0;
  let weightB = 0;
  let best = 128;
  let bestVariance = -1;
  for (let value = 0; value < 256; value += 1) {
    weightB += histogram[value];
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += value * histogram[value];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const variance = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (variance > bestVariance) {
      bestVariance = variance;
      best = value;
    }
  }
  // Below 90 grey levels is a scan artefact; above 210 the "ink" would be paper shading.
  return Math.min(210, Math.max(90, best));
}

function darkMask(image: GrayImage): { mask: Uint8Array; threshold: number } {
  const { data, width, height } = image;
  const threshold = otsu(data, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) mask[i] = data[i] <= threshold ? 1 : 0;
  return { mask, threshold };
}

type Segment = { at: number; start: number; end: number };

/** Runs of ink along rows (horizontal rules) or columns (vertical rules) longer than `minRun`. */
function scanRuns(mask: Uint8Array, width: number, height: number, axis: "row" | "column", minRun: number): Segment[] {
  const segments: Segment[] = [];
  const lines = axis === "row" ? height : width;
  const span = axis === "row" ? width : height;
  for (let line = 0; line < lines; line += 1) {
    let start = -1;
    for (let step = 0; step <= span; step += 1) {
      const ink = step < span && mask[axis === "row" ? line * width + step : step * width + line] === 1;
      if (ink && start < 0) start = step;
      if (!ink && start >= 0) {
        if (step - start >= minRun) segments.push({ at: line, start, end: step - 1 });
        start = -1;
      }
    }
  }
  return segments;
}

function overlap(a: Segment, b: Segment): number {
  return Math.min(a.end, b.end) - Math.max(a.start, b.start);
}

/**
 * Folds the pixel rows one printed line covers into one rule, and stitches the halves of a rule that
 * a slightly skewed scan breaks apart (a long line drifts a pixel or two, so its pieces no longer
 * overlap). A gap wider than a cell margin is a real break, not drift.
 */
function joinSegments(segments: Segment[], tolerance: number, maxGap = 0): Segment[] {
  const merged: Array<Segment & { weight: number }> = [];
  for (const segment of segments.sort((left, right) => left.at - right.at || left.start - right.start)) {
    const match = merged.find((candidate) => {
      if (Math.abs(candidate.at - segment.at) > tolerance) return false;
      const shared = overlap(candidate, segment);
      const gap = Math.max(candidate.start, segment.start) - Math.min(candidate.end, segment.end);
      const touch = gap <= maxGap;
      return shared >= 0.5 * Math.min(candidate.end - candidate.start, segment.end - segment.start) || touch;
    });
    if (match) {
      match.at = (match.at * match.weight + segment.at) / (match.weight + 1);
      match.weight += 1;
      match.start = Math.min(match.start, segment.start);
      match.end = Math.max(match.end, segment.end);
    } else {
      merged.push({ ...segment, weight: 1 });
    }
  }
  return merged.map(({ at, start, end }) => ({ at, start, end }));
}

export function findRules(image: GrayImage): { horizontal: HRule[]; vertical: VRule[]; threshold: number } {
  const { mask, threshold } = darkMask(image);
  const { width, height } = image;
  // Text never runs this far without a gap, so anything longer is a drawn rule.
  const horizontal = joinSegments(
    scanRuns(mask, width, height, "row", Math.max(40, Math.round(width * 0.06))),
    4,
    Math.round(width * 0.012),
  ).map(
    (segment) => ({ y: segment.at, x0: segment.start, x1: segment.end }),
  );
  const vertical = joinSegments(
    scanRuns(mask, width, height, "column", Math.max(36, Math.round(height * 0.02))),
    4,
    Math.round(height * 0.01),
  ).map(
    (segment) => ({ x: segment.at, y0: segment.start, y1: segment.end }),
  );
  return { horizontal, vertical, threshold };
}

function verticalOverlap(a: VRule, b: VRule): number {
  return Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
}

/** Vertical rules that stand side by side over the same height belong to one table. */
function clusterVertical(vertical: VRule[], maxGap: number): VRule[][] {
  const parent = vertical.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    parent[index] = root;
    return root;
  };
  for (let a = 0; a < vertical.length; a += 1) {
    for (let b = a + 1; b < vertical.length; b += 1) {
      const left = vertical[a];
      const right = vertical[b];
      const shortest = Math.min(left.y1 - left.y0, right.y1 - right.y0);
      const shares = shortest > 0 && verticalOverlap(left, right) >= 0.5 * shortest;
      if (shares && Math.abs(left.x - right.x) <= maxGap) parent[find(a)] = find(b);
    }
  }
  const groups = new Map<number, VRule[]>();
  vertical.forEach((rule, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), rule]);
  });
  return [...groups.values()].filter((group) => group.length >= 2);
}

/** Fraction of `x0..x1` covered by the union of the rules at `y`. */
function covered(grid: TableGrid, y: number, x0: number, x1: number, scale: number): number {
  const tolerance = Math.max(4, 5 * scale);
  const spans = grid.horizontal
    .filter((rule) => Math.abs(rule.y - y) <= tolerance)
    .map((rule) => [Math.max(rule.x0, x0), Math.min(rule.x1, x1)] as const)
    .filter(([start, end]) => end > start)
    .sort((left, right) => left[0] - right[0]);
  if (spans.length === 0) return 0;
  let total = 0;
  let [start, end] = spans[0];
  for (const span of spans.slice(1)) {
    if (span[0] > end) {
      total += end - start;
      [start, end] = span;
    } else {
      end = Math.max(end, span[1]);
    }
  }
  total += end - start;
  return total / Math.max(1, x1 - x0);
}

/** Turns one band of vertical rules into a grid, or null when the band is not a table. */
function gridForBand(vertical: VRule[], horizontal: HRule[], scale: number): TableGrid | null {
  const bandX0 = Math.min(...vertical.map((rule) => rule.x));
  const bandX1 = Math.max(...vertical.map((rule) => rule.x));
  const bandY0 = Math.min(...vertical.map((rule) => rule.y0));
  const bandY1 = Math.max(...vertical.map((rule) => rule.y1));
  const tolerance = Math.max(4, 5 * scale);

  const cols: number[] = [];
  for (const rule of [...vertical].sort((left, right) => left.x - right.x)) {
    const last = cols[cols.length - 1];
    if (last === undefined || rule.x - last > tolerance) cols.push(rule.x);
  }

  const shell: TableGrid = {
    x0: cols[0],
    y0: bandY0,
    x1: cols[cols.length - 1],
    y1: bandY1,
    cols,
    rows: [],
    horizontal,
    vertical,
  };

  // Every rule that runs across a good part of the table is a row boundary. One rule per boundary:
  // a scan often draws an underline a few points off the real line, and both would become rows.
  const candidates = horizontal
    .filter((rule) => rule.y >= bandY0 - tolerance && rule.y <= bandY1 + tolerance)
    .map((rule) => ({ y: rule.y, share: covered(shell, rule.y, bandX0, bandX1, scale) }))
    .filter((candidate) => candidate.share >= 0.4)
    .sort((left, right) => left.y - right.y);

  const rows: number[] = [];
  for (const candidate of candidates) {
    const last = rows[rows.length - 1];
    if (last === undefined || candidate.y - last > 5 * scale) {
      rows.push(candidate.y);
      continue;
    }
    // Same boundary drawn twice: keep the one that reaches further across the table.
    const previousShare = covered(shell, last, bandX0, bandX1, scale);
    if (candidate.share > previousShare) rows[rows.length - 1] = candidate.y;
  }
  if (rows.length > 1) {
    rows[0] = Math.min(rows[0], bandY0);
    rows[rows.length - 1] = Math.max(rows[rows.length - 1], bandY1);
  }
  // A lone box is a form field frame, not a table; more than nine columns is a schedule, not a cell.
  if (rows.length < 2 || rows.length > 60 || cols.length < 2 || cols.length > 9) return null;
  if (rows[rows.length - 1] - rows[0] <= 0) return null;

  return {
    x0: cols[0],
    y0: rows[0],
    x1: cols[cols.length - 1],
    y1: rows[rows.length - 1],
    cols,
    rows,
    horizontal,
    vertical: vertical.filter((rule) => rule.x >= bandX0 - tolerance && rule.x <= bandX1 + tolerance),
  };
}

export function detectTables(image: GrayImage, scale: number): TableGrid[] {
  const { horizontal, vertical } = findRules(image);
  const tables: TableGrid[] = [];
  for (const band of clusterVertical(vertical, image.width / scale)) {
    const grid = gridForBand(band, horizontal, scale);
    if (!grid) continue;
    const duplicate = tables.some(
      (table) =>
        Math.abs(table.x0 - grid.x0) < 6 && Math.abs(table.y0 - grid.y0) < 6 && Math.abs(table.y1 - grid.y1) < 6,
    );
    if (!duplicate) tables.push(grid);
  }
  return tables;
}

/** The printed rule at `y` crosses this column range, so the cells above and below it are separate. */
function lineCrosses(grid: TableGrid, y: number, x0: number, x1: number, scale: number): boolean {
  return covered(grid, y, x0, x1, scale) >= 0.45;
}

/**
 * Drops each OCR word into the cell that contains it, then merges the cells whose dividing rule is
 * missing: a tall cell on the form stays one cell instead of becoming a row with an empty neighbour.
 */
/**
 * A printed rule sitting a hair inside a cell leaks into its text as "|" or a lone digit. Those
 * characters are not content, so they go; a real word is never a single border mark.
 */
/** Levenshtein distance, capped: only tiny OCR slips inside one address column are repaired. */
function distance(left: string, right: string): number {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = saved;
    }
  }
  return row[b.length];
}

const EMAIL = /^([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+)$/;

/** Normalizes known TLD OCR slips ("govbd", "gov_bd", ".aov.bd") in a candidate email host. */
function normalizeHostCandidate(host: string): string {
  return host
    .toLowerCase()
    .replace(/\.(?:[aoq0]ov|g0v|o0v|gov)[.,_\s]*(bd)[a-z]?$/i, ".gov.$1")
    .replace(/(?:[aoq0]ov|gov)[_\s]*(bd)[a-z]?$/i, ".gov.$1")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

/**
 * Crop OCR on a small bold address loses a dot ("dgnm gov.bd"), reads a comma for one, or slips one
 * letter of the shared domain ("dqnm.gov.bd"). The address column repeats the same domain, so the
 * cell can be rebuilt from the column instead of shipping the slip into Word.
 */
export function repairEmailCell(text: string, domain?: string): string {
  // Drop trailing table rule artifacts or unmatched punctuation from OCR border bleed.
  let value = text.replace(/[\s|¦│┃—–_‘’'`~^"[\]]+$/g, "").replace(/^[\s|¦│┃‘’'`“"\-_[\]]+/g, "").trim();
  // Scrambled cell tokens like ".bd gnm.gov v@d -sylhetdiv@d" carry an email prefix inside one token.
  if (domain && /\s/.test(value)) {
    const tokens = value.split(/\s+/);
    const localToken = tokens.find((tok) => /^[-_]?[A-Za-z][A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]*$/i.test(tok));
    if (localToken && tokens.some((tok) => /\.(?:bd|com|org|net|gov)|gnm|gov/i.test(tok))) {
      const cleanedLocal = localToken.split("@")[0].replace(/^[-_]+/, "").toLowerCase();
      return `${cleanedLocal}@${domain.toLowerCase()}`;
    }
  }
  if (!value.includes("@") && domain) {
    const missingAt = /^([A-Za-z0-9._-]+)\s+([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/.exec(value);
    if (missingAt && distance(missingAt[2], domain) <= 3) {
      value = `${missingAt[1]}@${domain.toLowerCase()}`;
    } else if (/^[A-Za-z0-9._-]{4,}\s+dgnm\.gov\.bd$/i.test(value)) {
      value = value.replace(/\s+(?=dgnm\.gov\.bd$)/i, "@");
    }
  }
  if (!value.includes("@")) return text.replace(/^[[\]‘’'`“"\-_]+\s*/, "").trim();
  value = value
    .replace(/\s*@\s*/g, "@")
    .replace(/\s*\.\s*/g, ".")
    .replace(/,(?=[A-Za-z]{2,}\s*$)/, ".");
  // A space where the dot between domain and TLD fell out: "dgnm gov.bd".
  value = value.replace(/@([A-Za-z0-9-]+)\s+([A-Za-z0-9-]+\.[A-Za-z]{2,})$/, "@$1.$2");
  value = value.replace(/\s+/g, "");
  const atPos = value.indexOf("@");
  if (atPos > 0) {
    const rawLocal = value.slice(0, atPos).replace(/^[-_“‘']+/, "");
    const normalizedHost = normalizeHostCandidate(value.slice(atPos + 1));
    if (domain) {
      const flatRaw = normalizedHost.replace(/[.\-_0-9]/g, (ch) => (ch === "0" ? "o" : "")).toLowerCase();
      const flatDom = domain.replace(/\./g, "").toLowerCase();
      if (
        normalizedHost === domain.toLowerCase() ||
        distance(normalizedHost, domain.toLowerCase()) <= 4 ||
        (normalizedHost.length >= 6 && distance(flatRaw, flatDom) <= 5)
      ) {
        const address = `${rawLocal}@${domain.toLowerCase()}`;
        return /^[\x20-\x7E]+$/.test(address) ? address.toLowerCase() : address;
      }
    }
    const normalized = `${rawLocal}@${normalizedHost}`;
    const partsNorm = EMAIL.exec(normalized);
    if (partsNorm) {
      const address = `${partsNorm[1]}@${partsNorm[2]}`;
      return /^[\x20-\x7E]+$/.test(address) ? address.toLowerCase() : address;
    }
  }
  const parts = EMAIL.exec(value);
  if (!parts) return value;
  const [, local, initialHost] = parts;
  let host = normalizeHostCandidate(initialHost);
  if (domain && host !== domain.toLowerCase() && distance(host, domain) <= 4) host = domain;
  const address = `${local}@${host}`;
  // A printed address on a form is ASCII; lowercasing it matches the paper and is how mail is read.
  return /^[\x20-\x7E]+$/.test(address) ? address.toLowerCase() : address;
}

/** Repairs every address in a table against the domain its column repeats (and any page-level domain hints). */
export function repairTableEmails(rows: string[][], knownDomains: string[] = []): string[][] {
  const repaired = rows.map((row) => row.map((cell) => repairEmailCell(cell)));
  const cols = Math.max(0, ...rows.map((row) => row.length));
  const dominant: Array<string | undefined> = [];
  for (let col = 0; col < cols; col += 1) {
    const exactCounts = new Map<string, number>();
    const allHosts: string[] = [];
    for (const row of repaired) {
      const cell = row[col]?.trim() ?? "";
      const at = cell.indexOf("@");
      if (at <= 0) continue;
      const candidate = normalizeHostCandidate(cell.slice(at + 1));
      if (!candidate || candidate.length < 4) continue;
      allHosts.push(candidate);
      if (EMAIL.test(`${cell.slice(0, at)}@${candidate}`)) {
        exactCounts.set(candidate, (exactCounts.get(candidate) ?? 0) + 1);
      }
    }
    for (const hint of knownDomains) {
      const normalized = normalizeHostCandidate(hint);
      if (normalized && allHosts.some((h) => h === normalized || distance(h, normalized) <= 3)) {
        exactCounts.set(normalized, (exactCounts.get(normalized) ?? 0) + 2);
      }
    }
    const candidates = [...exactCounts.keys()];
    let bestDomain: string | undefined;
    let bestSupport = 0;
    for (const candidate of candidates) {
      const flatCandidate = candidate.replace(/\./g, "").toLowerCase();
      const support = allHosts.filter((h) => {
        const flatH = h.replace(/[.\-_0-9]/g, (ch) => (ch === "0" ? "o" : "")).toLowerCase();
        return h === candidate || distance(h, candidate) <= 4 || distance(flatH, flatCandidate) <= 5;
      }).length;
      const exact = exactCounts.get(candidate) ?? 0;
      if (support >= 2 && (support > bestSupport || (support === bestSupport && exact > (exactCounts.get(bestDomain ?? "") ?? 0)))) {
        bestDomain = candidate;
        bestSupport = support;
      }
    }
    dominant[col] = bestDomain;
  }
  return rows.map((row, rowIndex) =>
    row.map((cell, col) => repairEmailCell(repaired[rowIndex][col] ?? cell, dominant[col])),
  );
}

export function cellText(tokens: string[]): string {
  const border = /^[|¦│┃+_~`'’\-—–]+$/;
  const kept = tokens
    .map((token) => token.replace(/[|¦│┃]/g, "").trim())
    .filter(Boolean)
    .filter((token, index, all) => !(all.length > 1 && token.length === 1 && index === 0 && /^[0-9]$/.test(token)));
  return kept
    .filter((token) => !border.test(token))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export type CellSpan = { row: number; col: number; colSpan: number; rowSpan: number };

/** Resolves each cell slot in a detected grid, merging downward where internal horizontal rules omit a column. */
export function tableCellSpans(grid: TableGrid, scale: number): CellSpan[] {
  const rowCount = grid.rows.length - 1;
  const colCount = grid.cols.length - 1;
  const mergeDown = new Map<string, number>();
  for (let col = 0; col < colCount; col += 1) {
    let start = 0;
    for (let row = 1; row <= rowCount; row += 1) {
      const boundary = row < rowCount ? grid.rows[row] : null;
      const crosses = boundary !== null && lineCrosses(grid, boundary, grid.cols[col], grid.cols[col + 1], scale);
      if (crosses || row === rowCount) {
        if (row - start > 1) mergeDown.set(`${start}:${col}`, row - start);
        start = row;
      }
    }
  }
  const spans: CellSpan[] = [];
  for (let row = 0; row < rowCount; row += 1) {
    for (let col = 0; col < colCount; col += 1) {
      const absorbed = [...mergeDown.entries()].some(([key, span]) => {
        const [startRow, startCol] = key.split(":").map(Number);
        return startCol === col && startRow < row && startRow + span > row;
      });
      if (absorbed) continue;
      spans.push({
        row,
        col,
        colSpan: 1,
        rowSpan: mergeDown.get(`${row}:${col}`) ?? 1,
      });
    }
  }
  return spans;
}

export function gridCells(grid: TableGrid, words: GridWord[], scale: number): GridCell[] {
  const rowCount = grid.rows.length - 1;
  const colCount = grid.cols.length - 1;

  const buckets = new Map<string, GridWord[]>();
  for (const word of words) {
    const centreX = (word.x0 + word.x1) / 2;
    const centreY = (word.top + word.bottom) / 2;
    const col = grid.cols.findIndex((start, index) => index < colCount && centreX >= start && centreX <= grid.cols[index + 1]);
    const row = grid.rows.findIndex((start, index) => index < rowCount && centreY >= start && centreY <= grid.rows[index + 1]);
    if (row < 0 || col < 0) continue;
    const key = `${row}:${col}`;
    buckets.set(key, [...(buckets.get(key) ?? []), word]);
  }

  return tableCellSpans(grid, scale).map((span) => {
    const cellWords = (buckets.get(`${span.row}:${span.col}`) ?? []).sort((left, right) =>
      Math.abs(left.top - right.top) > 6 ? left.top - right.top : left.x0 - right.x0,
    );
    return {
      text: cellText(cellWords.map((word) => word.text)),
      row: span.row,
      col: span.col,
      colSpan: span.colSpan,
      rowSpan: span.rowSpan,
    };
  });
}

export function toDetectedTable(grid: TableGrid, words: GridWord[], scale: number): DetectedTable {
  return {
    x0: grid.x0,
    y0: grid.y0,
    x1: grid.x1,
    y1: grid.y1,
    widths: grid.cols.slice(1).map((edge, index) => edge - grid.cols[index]),
    cells: gridCells(grid, words, scale),
    rows: grid.rows.length - 1,
    cols: grid.cols.length - 1,
  };
}
