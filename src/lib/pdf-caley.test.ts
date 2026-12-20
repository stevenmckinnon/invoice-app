import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FALLBACK_SANS, drawable, fontFor } from "@/lib/pdf-caley";

describe("fontFor", () => {
  it("keeps Satoshi for Latin text, accents and the punctuation it has", () => {
    for (const text of [
      "Triplemania 34",
      "Café Zoë, Łódź · Ørsted – “quoted” £1,200 €50",
      "Line one\nLine two\tTabbed",
      "",
      null,
      undefined,
    ]) {
      assert.equal(fontFor(text), "Satoshi", String(text));
    }
  });

  it("uses Noto Sans for a whole run with Greek, Cyrillic or Vietnamese", () => {
    for (const text of [
      "Αθήνα Παραγωγές",
      "Київ Продакшн",
      "Công ty Sự Kiện Hà Nội",
      // One letter Satoshi lacks moves the whole run, not just that letter
      "Kiện",
      "Acme Ltd, Αθήνα",
    ]) {
      assert.equal(fontFor(text), FALLBACK_SANS, text);
    }
  });

  it("judges the run as drawn, so a lone emoji leaves Latin in Satoshi", () => {
    assert.equal(fontFor("Taxi 😀"), "Satoshi");
    assert.equal(fontFor("東京 Київ"), FALLBACK_SANS);
  });
});

describe("drawable", () => {
  it("leaves every script an embedded font has as it is", () => {
    const text =
      "Αθήνα Παραγωγές · Київ Продакшн · Công ty Sự Kiện Hà Nội\nCafé £5";
    assert.equal(drawable(text), text);
  });

  it("turns CJK and emoji into one question mark each", () => {
    assert.equal(drawable("東京 taxi 😀"), "?? taxi ?");
    // The emoji presentation selector draws nothing
    assert.equal(drawable("Done ✔️"), "Done ?");
    assert.equal(drawable(null), "");
  });
});
