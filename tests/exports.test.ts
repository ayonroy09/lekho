import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { decodeShare, encodeShare, fileStem, SHARE_LIMIT, toEpub, toMarkdown } from "@/lib/exports";

const doc = {
  name: "বার্ষিক প্রতিবেদন.pdf",
  pages: [
    { pageNumber: 1, text: "প্রথম অনুচ্ছেদ।\nদ্বিতীয় লাইন।" },
    { pageNumber: 2, text: "দ্বিতীয় পাতার লেখা <বিশেষ> & চিহ্ন।" },
  ],
};

describe("toMarkdown", () => {
  it("writes one heading per page and keeps the paragraphs", () => {
    const md = toMarkdown(doc);
    expect(md.startsWith("# বার্ষিক প্রতিবেদন")).toBe(true);
    expect(md).toContain("## পাতা 1");
    expect(md).toContain("প্রথম অনুচ্ছেদ।\n\nদ্বিতীয় লাইন।");
    expect(md).toContain("## পাতা 2");
  });

  it("drops the .pdf suffix and unsafe filename characters", () => {
    expect(fileStem("a/b:c?.pdf")).toBe("a-b-c-");
  });
});

describe("toEpub", () => {
  it("is a zip whose first entry is an uncompressed mimetype", async () => {
    const blob = await toEpub(doc);
    expect(blob.type).toBe("application/epub+zip");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const text = new TextDecoder().decode(bytes.slice(0, 120));
    expect(text).toContain("mimetype");
    expect(text).toContain("application/epub+zip");
  });

  it("carries the package, nav and one chapter per page with escaped text", async () => {
    const zip = await JSZip.loadAsync(new Uint8Array(await (await toEpub(doc)).arrayBuffer()));
    expect(zip.file("META-INF/container.xml")).not.toBeNull();
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain("<dc:language>bn</dc:language>");
    expect(opf).toContain('properties="nav"');
    const page2 = await zip.file("OEBPS/page-2.xhtml")!.async("string");
    expect(page2).toContain("&lt;বিশেষ&gt; &amp; চিহ্ন");
    expect(page2).not.toContain("<বিশেষ>");
  });
});

describe("share link", () => {
  it("round-trips the name and every page", async () => {
    const payload = await encodeShare(doc);
    expect(payload.startsWith("z.")).toBe(true);
    const back = await decodeShare(payload);
    expect(back.name).toBe("বার্ষিক প্রতিবেদন");
    expect(back.pages).toEqual(doc.pages);
  });

  it("compresses Bangla text well below the raw JSON size", async () => {
    const page = { pageNumber: 1, text: "বাংলা লেখা। ".repeat(400) };
    const payload = await encodeShare({ name: "বড়", pages: [page] });
    expect(payload.length).toBeLessThan(JSON.stringify(page.text).length / 2);
    expect(payload.length).toBeLessThan(SHARE_LIMIT);
  });

  it("rejects a payload that is not a document", async () => {
    const bad = `u.${Buffer.from('{"x":1}').toString("base64url")}`;
    await expect(decodeShare(bad)).rejects.toThrow(/পড়া যায়নি/);
  });
});
