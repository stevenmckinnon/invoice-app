/**
 * The PDF's file name goes into a header, and a header can only carry
 * Latin-1: one em dash or emoji in a job name or the user's name used to make
 * every PDF of theirs fail with a 500 (A3-01).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { asciiFilename, contentDisposition } from "@/lib/content-disposition";

/** What Node checks before it sends a header: nothing above U+00FF */
const isLatin1 = (value: string) => /^[\u0000-\u00ff]*$/.test(value);

/** Reads filename* back the way a browser does */
const decodedName = (header: string) => {
  const match = header.match(/filename\*=UTF-8''([^;]+)$/);
  assert.ok(match, header);
  return decodeURIComponent(match[1]);
};

const fallbackName = (header: string) => {
  const match = header.match(/filename="([^"]*)"/);
  assert.ok(match, header);
  return match[1];
};

describe("contentDisposition", () => {
  const names = [
    "20261201 Day 1 — Day 2 Vic Tim INV-1.pdf",
    "20261201 Premiere 🎬 Steve INV-2.pdf",
    "20261201 Łódź Live Łukasz Dvořák INV-3.pdf",
    "20261201 日本ツアー 王 INV-4.pdf",
    '20261201 The "Big" Show INV-5.pdf',
    "20261201 Back\\slash INV-6.pdf",
  ];

  for (const name of names) {
    it(`builds a header Node will send for ${JSON.stringify(name)}`, () => {
      const header = contentDisposition(name);

      assert.ok(isLatin1(header), header);
      // Pure ASCII, in fact, so nothing in between can mangle it
      assert.match(header, /^[\x20-\x7e]+$/);
      assert.equal(decodedName(header), name);
      assert.match(header, /^inline; filename="/);
    });
  }

  it("keeps quotes and backslashes out of the quoted fallback", () => {
    const fallback = fallbackName(
      contentDisposition('The "Big" Show \\ Tour.pdf'),
    );

    assert.doesNotMatch(fallback, /["\\]/);
    assert.equal(fallback, "The Big Show Tour.pdf");
  });

  it("turns a newline into a space, so it can't split the header", () => {
    const header = contentDisposition("Line one\nLine two\r\n.pdf");

    assert.doesNotMatch(header, /[\r\n]/);
    assert.equal(decodedName(header), "Line one Line two .pdf");
    assert.equal(fallbackName(header), "Line one Line two .pdf");
  });

  it("gives an ASCII fallback that reads like the name", () => {
    assert.equal(
      asciiFilename("Łódź Live Łukasz Dvořák"),
      "Lodz Live Lukasz Dvorak",
    );
    assert.equal(asciiFilename("Day 1 — Day 2"), "Day 1 - Day 2");
    assert.equal(asciiFilename("Premiere 🎬"), "Premiere _");
    assert.equal(asciiFilename("日本ツアー.pdf"), "_____.pdf");
  });

  it("encodes the characters RFC 5987 reserves", () => {
    const header = contentDisposition("Rock 'n' roll (live)*.pdf");

    assert.match(
      header,
      /filename\*=UTF-8''Rock%20%27n%27%20roll%20%28live%29%2A\.pdf$/,
    );
    assert.equal(decodedName(header), "Rock 'n' roll (live)*.pdf");
  });

  it("never leaves the name empty", () => {
    assert.equal(fallbackName(contentDisposition("\n")), "download");
    assert.equal(decodedName(contentDisposition("")), "download");
  });

  it("can ask for a download instead", () => {
    assert.match(contentDisposition("a.pdf", "attachment"), /^attachment; /);
  });
});
