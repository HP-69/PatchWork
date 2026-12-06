import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { expect, test } from "vitest";
import { remarkCallouts } from "../lib/preview-plugins";

const render = (text: string, props: ComponentProps<typeof ReactMarkdown> = {}) =>
  renderToStaticMarkup(<ReactMarkdown {...props}>{text}</ReactMarkdown>);

test("callouts get a title and lose their marker", () => {
  const html = render("> [!WARNING]\n> Mind the gap", { remarkPlugins: [remarkCallouts] });
  expect(html).toContain('<blockquote class="callout callout-warning">');
  expect(html).toContain('<p class="callout-title">Warning</p>');
  expect(html).toContain("<p>Mind the gap</p>");
  expect(render("> [!HUH]\n> x", { remarkPlugins: [remarkCallouts] })).not.toContain("callout");
});
