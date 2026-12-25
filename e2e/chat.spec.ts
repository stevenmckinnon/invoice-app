import { expect, type Page, test } from "@playwright/test";

import { answerChat, textReply } from "./chat";

/** The chat box on `/chat`. The replies are stand-ins: no model is called. */
const box = (page: Page) =>
  page.getByRole("textbox", { name: "Ask the assistant" });

/** Pastes as an app would, with whatever kinds of content it put there */
const paste = (page: Page, content: { text?: string; image?: boolean }) =>
  box(page).evaluate((element, { text, image }) => {
    const clipboardData = new DataTransfer();
    if (text) clipboardData.setData("text/plain", text);
    if (image) {
      clipboardData.items.add(
        new File([new Uint8Array([1])], "image.png", { type: "image/png" }),
      );
    }
    // False when the page handled it, so the browser won't insert the text
    return element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, content);

test("Enter waits while a reply is still coming", async ({ page }) => {
  let requests = 0;
  let finish = () => {};
  const held = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await answerChat(page, async (n) => {
    requests = n;
    if (n === 1) await held;
    return textReply(`Reply ${n}`);
  });
  await page.goto("/chat");
  await box(page).fill("First question");
  await box(page).press("Enter");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();

  await box(page).fill("Second question");
  await box(page).press("Enter");
  // Still in the box, to send once the reply is done
  await expect(box(page)).toHaveValue("Second question");
  finish();
  await expect(page.getByText("Reply 1")).toBeVisible();
  expect(requests).toBe(1);

  await box(page).press("Enter");
  await expect(page.getByText("Reply 2")).toBeVisible();
  await expect(box(page)).toHaveValue("");
});

test("pasted text is kept when a picture of it comes too", async ({ page }) => {
  await page.goto("/chat");
  await expect(box(page)).toBeVisible();
  // Copying spreadsheet cells puts both on the clipboard
  expect(await paste(page, { text: "Mallard\t525", image: true })).toBe(true);
});

test("a pasted picture says it can't be read", async ({ page }) => {
  await page.goto("/chat");
  await expect(box(page)).toBeVisible();
  await paste(page, { image: true });
  await expect(page.getByText("The assistant can't read files")).toBeVisible();
});
