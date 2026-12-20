/**
 * A `Content-Disposition` header for a file name that can hold anything a
 * person typed: an em dash, an emoji, Łódź, 日本ツアー, quotes or a newline.
 *
 * HTTP header values are Latin-1 bytes, and Node refuses to send anything
 * above U+00FF, so a raw name made the PDF route throw (A3-01). Per RFC 6266
 * and RFC 5987 the header carries two names: an ASCII-only fallback in
 * `filename="…"` for old clients, and the real name, percent-encoded as
 * UTF-8, in `filename*=UTF-8''…`, which every current browser prefers.
 */

/** The name with accents dropped and anything not plain printable ASCII replaced */
export const asciiFilename = (name: string) =>
  name
    // "Łódź" → "Lodz": split accents off their letters, then drop them.
    // Ł and ł don't decompose, so they're mapped by hand.
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Ł/g, "L")
    .replace(/ł/g, "l")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    // Quotes and backslashes would end or escape the quoted string; control
    // characters (a newline) would split the header
    .replace(/["\\]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    // One "_" per character, an emoji included (u: by code point)
    .replace(/[^\x20-\x7e]/gu, "_")
    .replace(/\s+/g, " ")
    .trim() || "download";

/** RFC 5987 percent-encoding: encodeURIComponent leaves a few it mustn't */
const encodeRfc5987 = (value: string) =>
  encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export const contentDisposition = (
  name: string,
  type: "inline" | "attachment" = "inline",
) => {
  // Control characters never belong in a file name, even an encoded one
  const clean = name
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${type}; filename="${asciiFilename(clean)}"; filename*=UTF-8''${encodeRfc5987(clean || "download")}`;
};
