/**
 * The cookie page says it lists everything the web app keeps in the browser.
 * This finds every key the code writes and looks for it on the page.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { it } from "node:test";

const SRC = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, SRC), "utf8");

it("the cookie page lists every key kept in browser storage", () => {
  const files = (readdirSync(SRC, { recursive: true }) as string[])
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .filter((file) => !file.startsWith("generated/"))
    .filter((file) => /\b(local|session)Storage\b/.test(read(file)));
  const keys = new Set(
    files.flatMap((file) =>
      [...read(file).matchAll(/KEY(?:_PREFIX)? = "(caley-[a-z-]+)[:"]/g)].map((m) => m[1]),
    ),
  );
  assert.ok(keys.size >= 5, `found ${[...keys].join(", ")}`);

  const page = read("app/cookies/page.tsx");
  for (const key of keys) assert.ok(page.includes(`"${key}`), key);
});
