import { describe, expect, it } from "vitest";
import { batchSummary, runQueue, type BatchItem, type BatchHooks } from "@/lib/batch";

const jobs = [
  { id: "a", name: "a.pdf" },
  { id: "b", name: "b.pdf" },
  { id: "c", name: "c.pdf" },
];

function hooks(fail: string | null = null): BatchHooks & { order: string[]; snapshots: BatchItem[][] } {
  const order: string[] = [];
  const snapshots: BatchItem[][] = [];
  return {
    order,
    snapshots,
    onUpdate: (items) => snapshots.push(items),
    convert: async (id, onProgress) => {
      order.push(id);
      onProgress(`পাতা ১/${id}`);
      if (id === fail) throw new Error("OCR ব্যর্থ");
      return { id, pages: 2, words: 100, tables: 1 };
    },
  };
}

describe("runQueue", () => {
  it("converts one file at a time, in order", async () => {
    const spy = hooks();
    const result = await runQueue(jobs, spy);
    expect(spy.order).toEqual(["a", "b", "c"]);
    expect(result.map((item) => item.status)).toEqual(["ready", "ready", "ready"]);
    expect(result[0]).toMatchObject({ pages: 2, words: 100, tables: 1 });
  });

  it("keeps going after one file fails and records why", async () => {
    const spy = hooks("b");
    const result = await runQueue(jobs, spy);
    expect(spy.order).toEqual(["a", "b", "c"]);
    expect(result.map((item) => item.status)).toEqual(["ready", "failed", "ready"]);
    expect(result[1].error).toBe("OCR ব্যর্থ");
  });

  it("reports progress before each file finishes", async () => {
    const spy = hooks();
    await runQueue([{ id: "a", name: "a.pdf" }], spy);
    const first = spy.snapshots[0];
    expect(first[0].status).toBe("queued");
    expect(spy.snapshots.some((snapshot) => snapshot[0].status === "working")).toBe(true);
    expect(spy.snapshots.at(-1)?.[0].status).toBe("ready");
  });
});

describe("batchSummary", () => {
  it("counts finished, ready, pages and failures", async () => {
    const result = await runQueue(jobs, hooks("c"));
    const text = batchSummary(result);
    expect(text).toContain("3/3 শেষ");
    expect(text).toContain("2টি তৈরি");
    expect(text).toContain("1টি ব্যর্থ");
    expect(text).toContain("4 পাতা");
  });

  it("says how many are waiting before anything runs", () => {
    expect(batchSummary([])).toBe("0টি নথি সারিতে আছে।");
  });
});
