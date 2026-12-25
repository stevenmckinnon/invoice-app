/**
 * better-auth serves the session, name and photo URL included, from a signed
 * cookie for up to five minutes. Changing either has to refresh that cookie,
 * or the page goes on showing the old one.
 *
 * Needs a database, like authz.test.ts: set `TEST_DATABASE_URL`.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";
import sharp from "sharp";

import { needsDatabase } from "@/test-support/database";
import { signUp } from "@/test-support/sign-up";

let requestHeaders = new Headers();

const load = async () => {
  mock.module("next/headers", {
    namedExports: { headers: async () => requestHeaders },
  });
  const [{ prisma }, { auth }, route, profileRoute] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/auth"),
    import("@/app/api/profile/photo/route"),
    import("@/app/api/profile/route"),
  ]);
  return { prisma, auth, route, profileRoute };
};

/** What the browser's cookie jar holds after a response */
const withCookies = (cookie: string, headers: Headers) => {
  const jar = new Map(
    cookie.split("; ").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at), pair.slice(at + 1)] as const;
    }),
  );
  for (const set of headers.getSetCookie()) {
    const pair = set.split(";")[0];
    const at = pair.indexOf("=");
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
};

describe("the profile and the session cookie", needsDatabase, () => {
  let mod: Awaited<ReturnType<typeof load>>;

  before(async () => {
    mod = await load();
  });

  after(async () => {
    await mod.prisma.user.deleteMany({
      where: { email: { startsWith: "photo-" } },
    });
    await mod.prisma.$disconnect();
  });

  it("shows a new photo, and its removal, on the next page", async () => {
    let { cookie } = await signUp(mod.auth, "photo");
    const shownImage = async () =>
      (await mod.auth.api.getSession({ headers: new Headers({ cookie }) }))
        ?.user.image ?? null;
    assert.equal(await shownImage(), null);

    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#888" },
    })
      .png()
      .toBuffer();
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array(png)], "me.png", { type: "image/png" }),
    );
    requestHeaders = new Headers({ cookie });
    const uploaded = await mod.route.POST(
      new NextRequest("http://localhost/api/profile/photo", {
        method: "POST",
        body: form,
      }),
    );
    assert.equal(uploaded.status, 200);
    cookie = withCookies(cookie, uploaded.headers);
    assert.equal(await shownImage(), (await uploaded.json()).image);

    requestHeaders = new Headers({ cookie });
    const removed = await mod.route.DELETE();
    assert.equal(removed.status, 200);
    cookie = withCookies(cookie, removed.headers);
    assert.equal(await shownImage(), null);
  });
  it("shows a changed name on the next page", async () => {
    let { cookie } = await signUp(mod.auth, "photo-name");
    requestHeaders = new Headers({ cookie });
    const saved = await mod.profileRoute.PUT(
      new NextRequest("http://localhost/api/profile", {
        method: "PUT",
        body: JSON.stringify({ firstName: "New", lastName: "Name" }),
      }),
    );
    assert.equal(saved.status, 200);
    cookie = withCookies(cookie, saved.headers);
    const session = await mod.auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    assert.equal(session?.user.name, "New Name");
  });
});
