import { describe, expect, it } from "vitest";
import { tablesOnCanvas } from "../src/lib/conversion/ocr";

/**
 * The table reader crops the rendered page with a canvas. This stands in for one: a page image with
 * a ruled box on it, so the crop path is exercised without a browser.
 */
function fakeCanvas(width: number, height: number) {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const set = (x: number, y: number, value: number) => {
    const at = (y * width + x) * 4;
    pixels[at] = value;
    pixels[at + 1] = value;
    pixels[at + 2] = value;
    pixels[at + 3] = 255;
  };
  const canvas = { width, height } as unknown as HTMLCanvasElement;
  Object.assign(canvas, {
    getContext: () => ({
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: pixels, width: w, height: h }),
      drawImage: () => undefined,
    }),
  });
  return { canvas, set, pixels };
}

describe("tablesOnCanvas", () => {
  it("crops each drawn table and reads its cells from the crop", async () => {
    const width = 800;
    const height = 1000;
    const page = fakeCanvas(width, height);
    // One ruled box: two columns, three rows, drawn at the render scale of 2.
    const left = 200;
    const top = 400;
    const right = 700;
    const bottom = 640;
    for (let x = left; x <= right; x += 1) {
      for (const y of [top, 480, 560, bottom]) page.set(x, y, 0);
    }
    for (const x of [left, 400, right]) {
      for (let y = top; y <= bottom; y += 1) page.set(x, y, 0);
    }

    // The crop read reports words in its own coordinates, as Tesseract does for a cropped canvas.
    const crop = { x: left - 4, y: top - 4 };
    const word = (text: string, x0: number, y0: number, x1: number, y1: number) => ({
      text,
      bbox: { x0: x0 - crop.x, y0: y0 - crop.y, x1: x1 - crop.x, y1: y1 - crop.y },
    });
    const cropData = {
      confidence: 90,
      lines: [
        {
          text: "",
          bbox: { x0: 0, y0: 0, x1: 10, y1: 10 },
          words: [
            word("ঢাকা", 220, 420, 300, 450),
            word("dhaka@dgnm.gov.bd", 430, 420, 620, 450),
            word("খুলনা", 220, 500, 300, 530),
            word("khulna@dgnm.gov.bd", 430, 500, 620, 530),
          ],
        },
      ],
    };

    const tables = await tablesOnCanvas(
      page.canvas,
      { confidence: 80, lines: [] },
      async () => cropData,
      () => page.canvas,
    );

    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toBe(3);
    expect(tables[0].cols).toBe(2);
    // Words from the whole page still land in the right cells; the crop only adds a closer read.
    const texts = tables[0].cells.map((cell) => cell.text);
    expect(texts).toContain("ঢাকা");
    expect(texts).toContain("dhaka@dgnm.gov.bd");
    expect(texts).toContain("khulna@dgnm.gov.bd");
  });

  it("returns nothing for a page without rules", async () => {
    const page = fakeCanvas(400, 400);
    const tables = await tablesOnCanvas(page.canvas, { confidence: 80, lines: [] }, async () => ({}));
    expect(tables).toHaveLength(0);
  });
});
