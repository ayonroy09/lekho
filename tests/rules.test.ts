import { describe, expect, it } from "vitest";
import {
  cellText,
  detectTables,
  findRules,
  gridCells,
  repairTableEmails,
  type GrayImage,
} from "../src/lib/conversion/rules";
import { stripLeaders } from "../src/lib/conversion/text";

/** Draws a page with ruled tables into a grey buffer, the way a scan arrives. */
function ruledPage(options: {
  width?: number;
  height?: number;
  tables?: Array<{ x: number; y: number; width: number; rows: number[]; cols: number[] }>;
  text?: Array<{ x: number; y: number; width: number; height: number }>;
}): GrayImage {
  const width = options.width ?? 800;
  const height = options.height ?? 1000;
  const data = new Uint8Array(width * height).fill(255);
  const ink = (x: number, y: number): void => {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const px = Math.round(x) + dx;
        const py = Math.round(y) + dy;
        if (px >= 0 && py >= 0 && px < width && py < height) data[py * width + px] = 0;
      }
    }
  };
  for (const table of options.tables ?? []) {
    for (const row of table.rows) {
      for (let x = table.x; x <= table.x + table.width; x += 1) ink(x, table.y + row);
    }
    for (const col of table.cols) {
      for (let y = table.y; y <= table.y + table.rows[table.rows.length - 1]; y += 1) ink(table.x + col, y);
    }
  }
  // Letters, not bars: a word is short runs of ink with gaps between them.
  for (const block of options.text ?? []) {
    for (let x = block.x; x < block.x + block.width; x += 7) {
      for (let y = block.y; y < block.y + block.height; y += 1) {
        for (let dx = 0; dx < 4; dx += 1) ink(x + dx, y);
      }
    }
  }
  return { data, width, height };
}

describe("printed rules", () => {
  it("finds a ruled table and its grid", () => {
    const page = ruledPage({
      tables: [{ x: 100, y: 200, width: 400, rows: [0, 40, 80, 120], cols: [0, 150, 400] }],
    });
    const rules = findRules(page);
    expect(rules.horizontal.length).toBe(4);
    expect(rules.vertical.length).toBe(3);

    const tables = detectTables(page, 1);
    expect(tables).toHaveLength(1);
    // A drawn line is three pixels tall, so its centre is within a pixel of where it was drawn.
    const near = (actual: number[]) => actual.map((value) => Math.round(value / 10) * 10);
    expect(near(tables[0].rows)).toEqual([200, 240, 280, 320]);
    expect(near(tables[0].cols)).toEqual([100, 250, 500]);
  });

  it("stitches a rule broken by a slightly skewed scan", () => {
    const page = ruledPage({
      tables: [{ x: 100, y: 200, width: 400, rows: [0, 40, 80, 120], cols: [0, 150, 400] }],
    });
    // Knock a notch out of one horizontal rule, as a light scan and a paper crease do.
    for (let x = 240; x <= 280; x += 1) {
      for (let dy = -1; dy <= 1; dy += 1) page.data[(200 + 40 + dy) * page.width + x] = 255;
    }
    const tables = detectTables(page, 1);
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toHaveLength(4);
  });

  it("does not turn body text into a table", () => {
    const page = ruledPage({
      text: [
        { x: 100, y: 200, width: 400, height: 12 },
        { x: 100, y: 240, width: 380, height: 12 },
        { x: 100, y: 280, width: 420, height: 12 },
      ],
    });
    expect(detectTables(page, 1)).toHaveLength(0);
  });

  it("keeps a tall cell merged and every other row separate", () => {
    const page = ruledPage({
      tables: [{ x: 100, y: 200, width: 400, rows: [0, 40, 80, 120], cols: [0, 150, 400] }],
    });
    const grid = detectTables(page, 1)[0];
    const two = [
      { text: "ঢাকা", x0: 110, x1: 160, top: 210, bottom: 225 },
      { text: "a@b.bd", x0: 270, x1: 330, top: 210, bottom: 225 },
      { text: "a2@b.bd", x0: 270, x1: 340, top: 250, bottom: 265 },
    ];
    // Take the rule out of the first column only: ঢাকা spans two rows, the email column does not.
    for (let x = 100; x <= 250; x += 1) {
      for (let dy = -1; dy <= 1; dy += 1) page.data[(200 + 40 + dy) * page.width + x] = 255;
    }
    const merged = detectTables(page, 1)[0];
    const cells = gridCells(merged ?? grid, two, 1);
    const dhaka = cells.find((cell) => cell.text === "ঢাকা");
    expect(dhaka?.rowSpan).toBe(2);
    // The email column keeps its own rules, so its two addresses stay in two cells.
    const filled = cells.filter((cell) => cell.col === 1 && cell.text);
    expect(filled.map((cell) => cell.text)).toEqual(["a@b.bd", "a2@b.bd"]);
  });
});

describe("cell text", () => {
  it("drops the border marks a printed rule leaves inside a cell", () => {
    expect(cellText(["|", "ঢাকা"])).toBe("ঢাকা");
    expect(cellText(["1", "dhakadiv@dgnm.gov.bd"])).toBe("dhakadiv@dgnm.gov.bd");
    expect(cellText(["রংপুর", "|"])).toBe("রংপুর");
  });

  it("keeps a legitimate single digit in a two-cell row", () => {
    expect(cellText(["১"])).toBe("১");
  });
});

describe("email cells", () => {
  const rows = [
    ["বিভাগ", "ই-মেইল ঠিকানা"],
    ["ঢাকা", "dhakadiv@dgnm gov.bd"],
    ["ঢাকা", "dhakadiv2@dgnm.gov.bd"],
    ["চট্টগ্রাম", "chattogramdiv@dgnm.gov.bd"],
    ["খুলনা", "khulnadiv@dqnm.gov.bd"],
    ["ময়মনসিংহ", "Mymensinghdiv@dgnm.gov.bd"],
  ];

  it("rebuilds the dot a crop read as a space, missing @, or trailing border noise", () => {
    const fixed = repairTableEmails(rows);
    expect(fixed[1][1]).toBe("dhakadiv@dgnm.gov.bd");
    expect(fixed[4][1]).toBe("khulnadiv@dgnm.gov.bd");
    const extra = repairTableEmails([
      ["ঢাকা", "dhakadiv@dgnm.gov.bd"],
      ["চট্টগ্রাম", "chattogramdiv@dgnm.gov.bd —_—‘"],
      ["বরিশাল", "barishaldiv dgnm.gov.bd"],
    ]);
    expect(extra[1][1]).toBe("chattogramdiv@dgnm.gov.bd");
    expect(extra[2][1]).toBe("barishaldiv@dgnm.gov.bd");
  });

  it("lowercases an address and leaves Bengali cells alone", () => {
    const fixed = repairTableEmails(rows);
    expect(fixed[5][1]).toBe("mymensinghdiv@dgnm.gov.bd");
    expect(fixed[0][0]).toBe("বিভাগ");
  });

  it("keeps a different address that is not a near miss", () => {
    const fixed = repairTableEmails([
      ["a@dgnm.gov.bd"],
      ["b@dgnm.gov.bd"],
      ["c@example.com"],
    ]);
    expect(fixed[2][0]).toBe("c@example.com");
  });
});

describe("dotted leaders", () => {
  it("removes fill-in leaders but keeps the words around them", () => {
    expect(stripLeaders("পরিচালক, গণস্বাস্থ্য ---------------")).toBe("পরিচালক, গণস্বাস্থ্য");
    expect(stripLeaders("ঢাকা; ........ ২০২৬")).toBe("ঢাকা; ২০২৬");
    expect(stripLeaders("বিভাগ ------ ঢাকা")).toBe("বিভাগ ঢাকা");
  });

  it("leaves an ordinary sentence untouched", () => {
    const line = "পাঠানো হচ্ছে না। ১-২ দিনের মধ্যে জানানো হবে।";
    expect(stripLeaders(line)).toBe(line);
  });

  it("drops a leader re-read as repeated or dash-numbered crumbs", () => {
    expect(stripLeaders("২৫. কো-অর্ডিনেটর, 22-22-22 eee ee eee eee tee eee nee eee eees;")).toBe("২৫. কো-অর্ডিনেটর,");
    expect(stripLeaders("২৬. নার্সিং সুপারভাইজার, ১১১১০ ১এএ৬ তত তত তত তত তত তত")).toBe("২৬. নার্সিং সুপারভাইজার,");
    expect(stripLeaders("২৭. প্রশাসনিক কর্মকর্তা, নার্সিং ও মিডওয়াইফারি অধিদপ্তর, ঢাকা; +")).toBe(
      "২৭. প্রশাসনিক কর্মকর্তা, নার্সিং ও মিডওয়াইফারি অধিদপ্তর, ঢাকা;",
    );
  });

  it("collapses a doubled separator after an entry number", () => {
    expect(stripLeaders("২৩. . জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস")).toBe(
      "২৩. জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস",
    );
  });

  it("drops a leader read as Bengali glyphs and digits behind the last word", () => {
    expect(stripLeaders("১১. সিভিল সার্জন, 2222-222 - ত তত ততততত তত তত eee eee ete")).toBe(
      "১১. সিভিল সার্জন,",
    );
    expect(stripLeaders("১১. সিভিল সার্জন, 2222-222 - ত তত ততততততত তত তত eee eee ete eect e ane eee ee eens eee!")).toBe(
      "১১. সিভিল সার্জন,",
    );
  });

  it("keeps a repeated real word", () => {
    expect(stripLeaders("না না না")).toBe("না না না");
  });

  it("keeps a real English word at the end of a Bengali line", () => {
    expect(stripLeaders("সকল তথ্য স্পষ্ট ও পাঠযোগ্য PDF আকারে")).toBe("সকল তথ্য স্পষ্ট ও পাঠযোগ্য PDF আকারে");
    expect(stripLeaders("পত্রটি ওয়েবসাইটে প্রকাশের জন্য অনুরোধসহ)।")).toBe("পত্রটি ওয়েবসাইটে প্রকাশের জন্য অনুরোধসহ)।");
  });

  it("drops 3x PSM-6 dotted-leader artifacts and bracketed repeated zeros without eating real text", () => {
    expect(stripLeaders("৩. পরিচালক, মেডিকেল কলেজ হাসপাতাল/বিশেষায়িত হাসপাতাল --১:")).toBe(
      "৩. পরিচালক, মেডিকেল কলেজ হাসপাতাল/বিশেষায়িত হাসপাতাল",
    );
    expect(stripLeaders("১৪. জেলা/উপজেলা একাউন্টস এন্ড ফিন্যান্স অফিসার, ০২০১১১০০২১০০০০০০০০০১০০০০০০]")).toBe(
      "১৪. জেলা/উপজেলা একাউন্টস এন্ড ফিন্যান্স অফিসার,",
    );
    expect(stripLeaders("১৯. অধ্যক্ষ, নার্সিং কলেজ / নার্সিং ইনস্টিটিউট, eeeeeeeeeeeeeee eens")).toBe(
      "১৯. অধ্যক্ষ, নার্সিং কলেজ / নার্সিং ইনস্টিটিউট",
    );
    expect(stripLeaders("২৩. কো-অর্ডিনেটর, eee een cence cece eee erect শত ১")).toBe("২৩. কো-অর্ডিনেটর,");
    expect(
      stripLeaders("১। স্বাস্থ্য সেবা বিভাগের স্মারক নং- ৪৫.০০.০০০০.১৭২.১১.০০০৪.২৫.২১৭, তারিখ:- ০১ সেপ্টেম্বর ২০২৫ খ্রি:"),
    ).toBe("১। স্বাস্থ্য সেবা বিভাগের স্মারক নং- ৪৫.০০.০০০০.১৭২.১১.০০০৪.২৫.২১৭, তারিখ:- ০১ সেপ্টেম্বর ২০২৫ খ্রি:");
    expect(
      stripLeaders(
        "আশ পদ পদ পদ লও শেল আদ আচ আচ আদ আদ সদ আদ পদ পদ পদ পদ আদ পপ পদ পদ পদ জল লও পদ জল পদ লা অভ আদ a আও পদ ও পদ পদ পা পদ লও পল পদ প্‌ জল",
      ),
    ).toBe("");
    expect(stripLeaders("২১. কো-অর্ডিনেটর, আশ পদ পদ পদ লও শেল আদ")).toBe("২১. কো-অর্ডিনেটর,");
    expect(stripLeaders("৩. বিভাগীয় পরিচালক (স্বাস্থ্য) বিভাগ, ০০১১০ এএএএএ০১০০০০০০০০০০৩:")).toBe(
      "৩. বিভাগীয় পরিচালক (স্বাস্থ্য) বিভাগ,",
    );
  });
});
