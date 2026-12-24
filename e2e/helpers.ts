import { randomUUID } from "node:crypto";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";

interface Person {
  page: Page;
  context: BrowserContext;
}

/** `join(path)` opens the page as another person: a separate browser profile. */
export const test = base.extend<{ doc: string; join: (path: string) => Promise<Person> }>({
  doc: async ({}, use) => use(`/d/${randomUUID()}`),
  join: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (path) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 760 } });
      contexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.goto(path);
      await expect(page.getByRole("status")).toHaveText("Synced");
      return { page, context };
    });
    for (const context of contexts) await context.close();
  },
});

export const editor = (page: Page) => page.getByRole("textbox", { name: "Document text" });
export const lines = (page: Page) =>
  editor(page).evaluate((el) =>
    [...el.querySelectorAll(".cm-line")].map((line) => {
      const copy = line.cloneNode(true) as Element;
      for (const caret of copy.querySelectorAll(".remote-caret")) caret.remove();
      return copy.textContent;
    }),
  );
export const expectLines = (page: Page, expected: string[]) =>
  expect.poll(() => lines(page)).toEqual(expected);
