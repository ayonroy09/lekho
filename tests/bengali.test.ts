import { describe, expect, it } from "vitest";
import { convertBijoy } from "@/lib/conversion/bijoy";
import { isGarbledBengali, scoreBengali } from "@/lib/conversion/bengali";

describe("scoreBengali", () => {
  it("accepts real Bengali prose", () => {
    const text =
      "গণপ্রজাতন্ত্রী বাংলাদেশ সরকারের নাসিং ও মিডওয়াইফারি অধিদপ্তর এই স্মারক ও তারিখের স্থলাভিষিক্ত হয়েছে। " +
      "একই স্মারক ও তারিখের ভিত্তিতে সবাইকে জানানো যাচ্ছে যে, প্রশিক্ষণ কার্যক্রম শুরু হবে।";
    expect(scoreBengali(text).garbled).toBe(false);
  });

  it("accepts text repaired from Bijoy", () => {
    const repaired = convertBijoy(
      "Dfq cv‡k av‡bi kx‡l †ewóZ cvwb‡Z fvmgvb RvZxq dzj kvcjv| Zvi gv_vq cvUMv‡Qi ci¯úi mshy³ wZbwU cvZv Ges Dfh cv‡k `ywU K‡i ZviKv|",
    );
    expect(scoreBengali(repaired).garbled).toBe(false);
  });

  it("rejects a glyph-soup layer that only looks like Bengali", () => {
    // The text layer of a real scanned notice: ANSI glyph codes that repair into shaped nonsense.
    const soup = convertBijoy(
      "jdm   ss?E   !q+aa.  rrc6rq6l   n(ftin   -Fr.  nfir   s   iise{ffi   q1rrign  P{l!la.   fi.,.Ns!  www.donm.oov.Dd  +.&,r",
    );
    expect(isGarbledBengali(soup)).toBe(true);
  });

  it("does not judge short text", () => {
    expect(isGarbledBengali("লফস ংং")).toBe(false);
  });
});
