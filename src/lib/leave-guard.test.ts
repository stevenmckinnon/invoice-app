import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type LinkClick, leavingHref } from "@/lib/leave-guard";

const here = "https://caley.app/invoices/new?hold=h1";
const click = (over: Partial<LinkClick> = {}): LinkClick => ({
  href: "https://caley.app/dashboard",
  button: 0,
  modified: false,
  defaultPrevented: false,
  ...over,
});

describe("which link clicks leave the editor", () => {
  it("catches an in-app link", () => {
    assert.equal(leavingHref(click(), here), "/dashboard");
    assert.equal(
      leavingHref(click({ href: "/invoices?status=draft#top" }), here),
      "/invoices?status=draft#top",
    );
  });

  it("treats another query on the same path as leaving", () => {
    assert.equal(leavingHref(click({ href: "/invoices/new" }), here), "/invoices/new");
  });

  it("lets through what doesn't replace this page", () => {
    assert.equal(leavingHref(click({ target: "_blank" }), here), null);
    assert.equal(leavingHref(click({ modified: true }), here), null);
    assert.equal(leavingHref(click({ button: 1 }), here), null);
    assert.equal(leavingHref(click({ download: true }), here), null);
    assert.equal(leavingHref(click({ defaultPrevented: true }), here), null);
    assert.equal(
      leavingHref(click({ href: "/invoices/new?hold=h1#days" }), here),
      null,
    );
  });

  it("leaves another site to the browser's own prompt", () => {
    assert.equal(leavingHref(click({ href: "https://example.com/" }), here), null);
  });
});
