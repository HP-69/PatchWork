import { randomUUID } from "node:crypto";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";

interface Person {
  page: Page;
  context: BrowserContext;
}

/** `join(path)` opens the page as another person: a separate browser profile. */
const test = base.extend<{ doc: string; join: (path: string) => Promise<Person> }>({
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

const editor = (page: Page) => page.getByRole("textbox", { name: "Document text" });
const lines = (page: Page) =>
  editor(page).evaluate((el) =>
    [...el.querySelectorAll(".cm-line")].map((line) => {
      const copy = line.cloneNode(true) as Element;
      for (const caret of copy.querySelectorAll(".remote-caret")) caret.remove();
      return copy.textContent;
    }),
  );
const expectLines = (page: Page, expected: string[]) =>
  expect.poll(() => lines(page)).toEqual(expected);

/** Number of unconfirmed ops in the browser's own storage. */
const storedOps = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("patchwork");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const count = open.result.transaction("outbox").objectStore("outbox").count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      }),
  );

test("two people write together and see each other", async ({ doc, join }) => {
  const [ana, bo] = await Promise.all([join(doc), join(doc)]);
  await editor(ana.page).click();
  await ana.page.keyboard.type("# Plan\n**bold** move");
  await expect(bo.page.getByRole("heading", { name: "Plan", level: 1 }).last()).toBeVisible();
  await expect(bo.page.locator(".prose strong")).toHaveText("bold");
  await expect(bo.page.locator(".remote-caret")).toHaveCount(1);

  await editor(bo.page).click();
  await bo.page.keyboard.press("ControlOrMeta+End");
  await bo.page.keyboard.type("!");
  await expectLines(ana.page, ["# Plan", "**bold** move!"]);
  await expect(ana.page.getByRole("list", { name: "Also here" }).getByRole("listitem")).toHaveCount(1);
  await bo.context.close();
  await expect(ana.page.locator(".remote-caret")).toHaveCount(0);
});

test("edits made while both people are offline merge", async ({ doc, join }) => {
  const [ana, bo] = await Promise.all([join(doc), join(doc)]);
  await editor(ana.page).click();
  await ana.page.keyboard.type("top\nbottom");
  await expectLines(bo.page, ["top", "bottom"]);

  await ana.context.setOffline(true);
  await bo.page.getByRole("button", { name: "Work offline" }).click();
  await expect(ana.page.getByRole("status")).toHaveText("Offline");
  await ana.page.keyboard.type(" from Ana");
  await editor(bo.page).click();
  await bo.page.keyboard.press("ControlOrMeta+Home");
  await bo.page.keyboard.type("Bo says: ");
  await expect(ana.page.getByRole("status")).toHaveText("Offline, 9 unsynced changes");
  await expectLines(bo.page, ["Bo says: top", "bottom"]);

  await ana.context.setOffline(false);
  await bo.page.getByRole("button", { name: "Go online" }).click();
  for (const { page } of [ana, bo]) {
    await expectLines(page, ["Bo says: top", "bottom from Ana"]);
    await expect(page.getByRole("status")).toHaveText("Synced");
  }
});

test("a page reloaded without a network keeps its text and syncs later", async ({ doc, join }) => {
  const ana = await join(doc);
  await ana.page.waitForFunction(async (path) => !!(await caches.match(path)), doc);
  await ana.page.reload();
  await expect(ana.page.getByRole("status")).toHaveText("Synced");

  await ana.context.setOffline(true);
  await editor(ana.page).click();
  await ana.page.keyboard.type("written on a plane");
  await expect.poll(() => storedOps(ana.page)).toBe(18);
  await ana.page.reload();
  await expectLines(ana.page, ["written on a plane"]);
  await expect(ana.page.getByRole("status")).toContainText("18 unsynced changes");

  await ana.context.setOffline(false);
  await expect(ana.page.getByRole("status")).toHaveText("Synced", { timeout: 20_000 });
  const bo = await join(doc);
  await expectLines(bo.page, ["written on a plane"]);
});

test("undo leaves other people's text alone", async ({ doc, join }) => {
  const [ana, bo] = await Promise.all([join(doc), join(doc)]);
  await editor(ana.page).click();
  await ana.page.keyboard.type("ana");
  await expectLines(bo.page, ["ana"]);
  await editor(bo.page).click();
  await bo.page.keyboard.press("ControlOrMeta+End");
  await bo.page.keyboard.type(" bo");
  await expectLines(ana.page, ["ana bo"]);
  await ana.page.keyboard.press("ControlOrMeta+z");
  await expectLines(bo.page, [" bo"]);
  await ana.page.keyboard.press("ControlOrMeta+Shift+z");
  await expectLines(bo.page, ["ana bo"]);
});

test("a saved version can be compared and restored", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.type("keep\nold line");
  await page.getByRole("button", { name: "Versions" }).click();
  await page.getByLabel("Version name").fill("First draft");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByRole("button", { name: /First draft/ })).toBeVisible();

  await editor(page).click({ position: { x: 100, y: 30 } });
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" changed");
  await expectLines(page, ["keep", "old line changed"]);
  await page.getByRole("button", { name: /First draft/ }).click();
  await expect(page.getByText("− old line changed")).toBeVisible();
  await page.getByRole("button", { name: "Restore this version" }).click();
  await expectLines(page, ["keep", "old line"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expectLines(page, ["keep", "old line changed"]);
});

test("HTML in a document is not run", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.type("hi <img src=x onerror=alert(1)> [x](javascript:alert(1))");
  await expect(page.locator(".prose")).toContainText("hi");
  await expect(page.locator(".prose img")).toHaveCount(0);
  await expect(page.locator(".prose a[href^=javascript]")).toHaveCount(0);
});

test("code documents have highlighting and no preview", async ({ doc, join }) => {
  const { page } = await join(`${doc}?lang=typescript`);
  await expect(page.getByLabel("Language")).toHaveValue("TypeScript");
  await expect(page.getByRole("region", { name: "Preview" })).toHaveCount(0);
  await editor(page).click();
  await page.keyboard.type("const x = 1;");
  await expect(page.locator(".cm-line span", { hasText: "const" })).toBeVisible();
});
