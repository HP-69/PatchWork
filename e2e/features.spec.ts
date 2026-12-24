import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { editor, expectLines, test } from "./helpers";

test("formatting works from the toolbar, the keyboard and slash commands", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.type("word");
  await page.keyboard.press("Shift+Home");
  await page.getByRole("button", { name: "Bold" }).click();
  await expectLines(page, ["**word**"]);
  await page.keyboard.press("ControlOrMeta+b");
  await expectLines(page, ["word"]);

  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/tas");
  await expect(page.getByRole("option", { name: /\/task/ })).toBeVisible();
  await page.waitForTimeout(100); // completions ignore Enter for 75 ms after they appear
  await page.keyboard.press("Enter");
  await page.keyboard.type("buy tea");
  await expectLines(page, ["word", "- [ ] buy tea"]);
});

test("a task checked in the preview changes the text for everyone", async ({ doc, join }) => {
  const [ana, bo] = await Promise.all([join(doc), join(doc)]);
  await editor(ana.page).click();
  await ana.page.keyboard.type("- [ ] ship");
  await bo.page.getByRole("checkbox", { name: "Done" }).click();
  await expectLines(ana.page, ["- [x] ship"]);
  await expect(ana.page.getByRole("checkbox", { name: "Done" })).toBeChecked();
});

test("the preview renders math and callouts", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.insertText("> [!TIP]\n> Try it\n\n$$x^2$$ costs $5 or $6");
  await expect(page.locator(".callout-tip .callout-title")).toHaveText("Tip");
  await expect(page.locator(".katex")).toHaveCount(1);
  await expect(page.locator(".prose")).toContainText("costs $5 or $6");
});

test("commands can be found and run from the keyboard", async ({ doc, join }) => {
  const { page } = await join(doc);
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("python");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Language")).toHaveValue("Python");
  await expect(page).toHaveURL(/lang=python/);

  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await page.getByLabel("Theme").selectOption("dark");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("reactions, authorship and following", async ({ doc, join }) => {
  const [ana, bo] = await Promise.all([join(doc), join(doc)]);
  await editor(ana.page).click();
  await ana.page.keyboard.insertText("line\n".repeat(120));
  await ana.page.keyboard.type("the end");
  await expect(bo.page.locator(".cm-line").first()).toHaveText("line");

  await ana.page.getByRole("button", { name: "React" }).click();
  await ana.page.getByRole("button", { name: "Send 🎉" }).click();
  await expect(bo.page.locator(".reaction")).toContainText("🎉");

  // Lines far outside the view are not rendered at all.
  await expect(editor(bo.page).getByText("the end")).toHaveCount(0);
  await bo.page.getByRole("button", { name: /^Follow / }).click();
  await expect(editor(bo.page).getByText("the end")).toBeInViewport();

  await bo.page.getByRole("button", { name: "Show who wrote what" }).click();
  await expect(editor(bo.page).locator("span[title]", { hasText: "the end" })).toBeVisible();
});

test("the history can be replayed", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.type("abc");
  await page.keyboard.press("Backspace");
  await expect(page.getByRole("status")).toHaveText("Synced");
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Replay history" }).click();
  const dialog = page.getByRole("dialog", { name: "Replay" });
  await expect(dialog.getByText("4 of 4")).toBeVisible();
  await expect(dialog.locator("pre")).toHaveText("ab");
  await dialog.getByRole("slider").fill("3");
  await expect(dialog.locator("pre")).toHaveText("abc");
});

test("the outline jumps to a heading", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.insertText(`# Start\n${"text\n\n".repeat(80)}## Far away\n`);
  await page.keyboard.press("ControlOrMeta+Home");
  await page.getByRole("button", { name: "Outline" }).click();
  await page.getByRole("button", { name: "Far away" }).click();
  await expect(editor(page).getByText("## Far away")).toBeInViewport();
  // The preview follows.
  await expect(page.locator(".prose h2")).toBeInViewport();
});

test("documents can be exported, duplicated and focused on", async ({ doc, join }) => {
  const { page } = await join(doc);
  await editor(page).click();
  await page.keyboard.insertText("# My plan\n\n- [x] done\n");
  await expect(page.locator(".prose h1")).toHaveText("My plan");
  const choose = async (name: string) => {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name }).click();
  };
  const save = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), choose(name)]);
    return { name: file.suggestedFilename(), text: await readFile(await file.path(), "utf8") };
  };
  expect(await save("Download file")).toEqual({ name: "my-plan.md", text: "# My plan\n\n- [x] done\n" });
  const html = await save("Export as web page");
  expect(html.name).toBe("my-plan.html");
  expect(html.text).toContain("<h1>My plan</h1>");
  expect(html.text).not.toContain("<button");

  await choose("Focus mode");
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  await expect(page.getByRole("banner")).toBeHidden();
  await page.getByRole("button", { name: "Leave focus mode" }).click();
  await expect(page.getByRole("banner")).toBeVisible();

  await choose("Duplicate");
  await expect(page).not.toHaveURL(new RegExp(doc));
  await expect(page.locator(".prose h1")).toHaveText("My plan");
});

test("the home page starts documents and remembers them", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Meeting notes/ }).click();
  await expect(page.locator(".prose h1")).toHaveText("Meeting notes");
  await page.getByRole("link", { name: "All documents" }).click();
  await expect(page.getByRole("link", { name: /Meeting notes/ })).toBeVisible();

  await page.getByLabel("Open a file").setInputFiles({
    name: "pic.png",
    mimeType: "image/png",
    buffer: Buffer.from([0x89, 0x50, 0xff, 0xfe]),
  });
  await expect(page.getByTestId("toasts")).toContainText("does not look like a text file");
  await page.getByLabel("Open a file").setInputFiles({
    name: "main.go",
    mimeType: "text/plain",
    buffer: Buffer.from("package main\r\n"),
  });
  await expect(page.getByLabel("Language")).toHaveValue("Go");
  await expectLines(page, ["package main", ""]);

  await page.getByRole("link", { name: "All documents" }).click();
  await page.getByRole("button", { name: "Remove Meeting notes from this list" }).click();
  await expect(page.getByRole("link", { name: /Meeting notes/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /package main/ })).toBeVisible();
});
