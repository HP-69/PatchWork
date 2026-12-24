import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { expect, test } from "vitest";
import remarkGfm from "remark-gfm";
import { rehypeTaskOffsets, remarkCallouts, toggleTask } from "../lib/preview-plugins";

const render = (text: string, props: ComponentProps<typeof ReactMarkdown> = {}) =>
  renderToStaticMarkup(<ReactMarkdown {...props}>{text}</ReactMarkdown>);

test("checkboxes know which source line to change", () => {
  const text = "# Hi\n\n- [ ] one\n  1. [x] nested\n\n- [ ] loose";
  const html = render(text, { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeTaskOffsets] });
  const offsets = [...html.matchAll(/data-offset="(\d+)"/g)].map((m) => Number(m[1]));
  expect(offsets).toEqual([text.indexOf("- [ ] one"), text.indexOf("1. [x]"), text.indexOf("- [ ] loose")]);
  const change = toggleTask(text, offsets[1])!;
  expect(text.slice(0, change.from) + change.insert + text.slice(change.to)).toContain("1. [ ] nested");
  expect(toggleTask(text, 0)).toBeNull();
});

test("callouts get a title and lose their marker", () => {
  const html = render("> [!WARNING]\n> Mind the gap", { remarkPlugins: [remarkCallouts] });
  expect(html).toContain('<blockquote class="callout callout-warning">');
  expect(html).toContain('<p class="callout-title">Warning</p>');
  expect(html).toContain("<p>Mind the gap</p>");
  expect(render("> [!HUH]\n> x", { remarkPlugins: [remarkCallouts] })).not.toContain("callout");
});
