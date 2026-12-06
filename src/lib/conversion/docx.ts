import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  PageBreak,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { Align, ExtractedPage } from "./extract";
import { getBengaliFont, loadBengaliFonts, type BengaliFontId } from "./fonts";
import type { PageFigure } from "./figures";
import type { Block } from "./layout";

const INK = "14201F";
const MUTED = "6B7168";
const RULE = "D8CFC0";
const HALF_POINTS = 2;
const TWIPS = 20;

type FontRef = { ascii: string; hAnsi: string; cs: string; hint: "cs" };

const alignment = (align: Align) =>
  align === "center"
    ? AlignmentType.CENTER
    : align === "right"
      ? AlignmentType.RIGHT
      : align === "justify"
        ? AlignmentType.JUSTIFIED
        : AlignmentType.LEFT;

function clean(text: string) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function makeRun(font: FontRef, text: string, size: number, options: { bold?: boolean; color?: string } = {}) {
  const half = Math.max(12, Math.round(size * HALF_POINTS));
  return new TextRun({
    text: clean(text),
    size: half,
    sizeComplexScript: half,
    bold: options.bold,
    boldComplexScript: options.bold,
    color: options.color ?? INK,
    font,
    language: { value: "bn-BD" },
  });
}

const tableBorder = { style: BorderStyle.SINGLE, size: 4, color: RULE };

export type PageImage = { data: Uint8Array; width: number; height: number };

export async function buildDocx(input: {
  filename: string;
  pages: ExtractedPage[];
  blocksByPage: Block[][];
  title?: string;
  pageImages?: Array<PageImage | undefined>;
  /** Raster figures lifted from each page, placed among the text by their vertical position. */
  figuresByPage?: Array<PageFigure[] | undefined>;
  font?: BengaliFontId;
}): Promise<{ buffer: Blob; paragraphs: number; tables: number; figures: number }> {
  const fontSpec = getBengaliFont(input.font);
  const FONT: FontRef = { ascii: fontSpec.name, hAnsi: fontSpec.name, cs: fontSpec.name, hint: "cs" };
  const run = (text: string, size: number, options: { bold?: boolean; color?: string } = {}) =>
    makeRun(FONT, text, size, options);
  const first = input.pages[0];
  const width = Math.round((first?.width ?? 595) * TWIPS);
  const height = Math.round((first?.height ?? 842) * TWIPS);
  const left = Math.round(Math.min(90, Math.max(36, first?.left ?? 56)) * TWIPS);
  const right = Math.round(Math.min(90, Math.max(36, (first?.width ?? 595) - (first?.right ?? 539))) * TWIPS);
  const printableWidth = Math.max(1440, width - left - right);
  const bodySize = (() => {
    const sizes: number[] = [];
    for (const blocks of input.blocksByPage) {
      for (const block of blocks) if (block.kind === "paragraph") sizes.push(block.size);
    }
    sizes.sort((a, b) => a - b);
    return Math.min(14, Math.max(10.5, sizes[Math.floor(sizes.length / 2)] ?? 11));
  })();

  const children: Array<Paragraph | Table> = [];
  let paragraphs = 0;
  let tables = 0;
  let figures = 0;

  input.blocksByPage.forEach((blocks, pageIndex) => {
    let needsPageBreak = pageIndex > 0;
    const consumePageBreak = () => {
      if (!needsPageBreak) return false;
      needsPageBreak = false;
      return true;
    };
    const ensurePageBreakParagraph = () => {
      if (!needsPageBreak) return;
      needsPageBreak = false;
      children.push(new Paragraph({ spacing: { before: 0, after: 0, line: 20 }, children: [new PageBreak()] }));
      paragraphs += 1;
    };
    const image = input.pageImages?.[pageIndex];
    if (image) {
      const scale = 96 / 72;
      children.push(
        new Paragraph({
          pageBreakBefore: consumePageBreak(),
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: [
            new ImageRun({
              type: "png",
              data: image.data,
              transformation: {
                width: Math.round(image.width * scale),
                height: Math.round(image.height * scale),
              },
            }),
          ],
        }),
      );
      paragraphs += 1;
    }
    // Figures are placed by the text line they sit above: PDF measures y from the page bottom,
    // blocks carry the same y, so each picture goes in front of the first block above it.
    const pending = [...(input.figuresByPage?.[pageIndex] ?? [])].sort((a, b) => b.y - a.y);
    const flushFigures = (limit: number) => {
      while (pending.length > 0 && pending[0].y >= limit) {
        const figure = pending.shift();
        if (!figure) break;
        const scale = 96 / 72;
        children.push(
          new Paragraph({
            pageBreakBefore: consumePageBreak(),
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 120 },
            children: [
              new ImageRun({
                type: "png",
                data: figure.data,
                transformation: {
                  width: Math.max(24, Math.round(figure.width * scale)),
                  height: Math.max(24, Math.round(figure.height * scale)),
                },
              }),
            ],
          }),
        );
        paragraphs += 1;
        figures += 1;
      }
    };
    for (const block of blocks) {
      flushFigures(block.y);
      if (block.kind === "heading") {
        children.push(
          new Paragraph({
            pageBreakBefore: consumePageBreak(),
            alignment: alignment(block.align),
            outlineLevel: block.level === 1 ? 0 : 1,
            keepNext: true,
            spacing: { before: block.level === 1 ? 240 : 180, after: 120 },
            children: [run(block.text, block.level === 1 ? Math.max(block.size, bodySize * 1.4) : block.size, { bold: true })],
          }),
        );
        paragraphs += 1;
      } else if (block.kind === "paragraph") {
        children.push(
          new Paragraph({
            pageBreakBefore: consumePageBreak(),
            alignment: alignment(block.align),
            indent: block.indent > 6 ? { left: Math.round(block.indent * TWIPS) } : undefined,
            spacing: { after: 100, line: 300 },
            children: [run(block.text, block.size || bodySize, { bold: block.bold })],
          }),
        );
        paragraphs += 1;
      } else {
        ensurePageBreakParagraph();
        const columns = Math.max(...block.rows.map((row) => row.length));
        const rawWidths = block.widths.map((cellWidth) => Math.max(240, Math.round(cellWidth * TWIPS)));
        const totalWidth = rawWidths.reduce((sum, cellWidth) => sum + cellWidth, 0);
        const fit = totalWidth > printableWidth ? printableWidth / totalWidth : 1;
        const widths = rawWidths.map((cellWidth) => Math.max(240, Math.floor(cellWidth * fit)));
        const rowCount = block.rows.length;
        // A cell the form drew across rows or columns keeps its span in Word instead of leaving blank twins.
        const spanAt = new Map<string, { rowSpan: number; colSpan: number; covered: boolean }>();
        for (const cell of block.spans ?? []) {
          spanAt.set(`${cell.row}:${cell.col}`, { rowSpan: cell.rowSpan, colSpan: cell.colSpan, covered: false });
          for (let dr = 0; dr < cell.rowSpan; dr += 1) {
            for (let dc = 0; dc < cell.colSpan; dc += 1) {
              if (dr === 0 && dc === 0) continue;
              spanAt.set(`${cell.row + dr}:${cell.col + dc}`, { rowSpan: 1, colSpan: 1, covered: true });
            }
          }
        }
        children.push(
          new Table({
            width: { size: widths.reduce((sum, cellWidth) => sum + cellWidth, 0), type: WidthType.DXA },
            columnWidths: widths,
            rows: block.rows.map(
              (row, rowIndex) =>
                new TableRow({
                  tableHeader: block.header && rowIndex === 0,
                  children: Array.from({ length: columns }, (_, columnIndex) => {
                    const text = row[columnIndex] ?? "";
                    const span = spanAt.get(`${rowIndex}:${columnIndex}`);
                    if (span?.covered) return null;
                    const cellParagraphs = text.split("\n").map(
                      (lineText) =>
                        new Paragraph({
                          spacing: { after: 0 },
                          children: [run(lineText, block.size || bodySize, { bold: block.header && rowIndex === 0 })],
                        }),
                    );
                    return new TableCell({
                      rowSpan: span && span.rowSpan > 1 ? span.rowSpan : undefined,
                      columnSpan: span && span.colSpan > 1 ? span.colSpan : undefined,
                      width: { size: widths[columnIndex] ?? 1200, type: WidthType.DXA },
                      borders: {
                        top: tableBorder,
                        bottom: tableBorder,
                        left: tableBorder,
                        right: tableBorder,
                      },
                      shading: block.header && rowIndex === 0 ? { fill: "F3EEE2" } : undefined,
                      margins: { top: 70, bottom: 70, left: 110, right: 110 },
                      children: cellParagraphs,
                    });
                  }).filter((cell): cell is TableCell => cell !== null),
                }),
            ),
          }),
        );
        children.push(new Paragraph({ spacing: { after: 100 }, children: [run("", 4)] }));
        paragraphs += 1;
        tables += 1;
        void rowCount;
      }
    }
    flushFigures(-Infinity);
    ensurePageBreakParagraph();
  });

  if (children.length === 0) {
    children.push(new Paragraph({ children: [run("", bodySize)] }));
  }

  const fonts = await loadBengaliFonts(fontSpec.id);
  const document = new Document({
    creator: "Lekho (open source)",
    title: input.title ?? input.filename,
    description: "Converted from PDF by Lekho. https://github.com/ayonroy09/lekho",
    ...(fonts
      ? {
          fonts: [
            {
              name: fontSpec.name,
              data: fonts.regular as unknown as Buffer,
              bold: fonts.bold as unknown as Buffer,
            },
          ],
        }
      : {}),
    styles: {
      default: {
        document: {
          run: {
            font: FONT,
            size: Math.round(bodySize * HALF_POINTS),
            sizeComplexScript: Math.round(bodySize * HALF_POINTS),
            color: INK,
            language: { value: "bn-BD" },
          },
          paragraph: { spacing: { after: 100, line: 300 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width, height },
            margin: {
              top: Math.round(56 * TWIPS),
              bottom: Math.round(56 * TWIPS),
              left,
              right,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  run("লেখো দিয়ে রূপান্তরিত  ·  ", 8, { color: MUTED }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 16,
                    sizeComplexScript: 16,
                    color: MUTED,
                    font: FONT,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  // Blob works in the browser and in Node, so the static build has a single code path.
  const buffer = await Packer.toBlob(document);
  return { buffer, paragraphs, tables, figures };
}
