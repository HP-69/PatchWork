import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import { visit } from "unist-util-visit";

const TITLES: Record<string, string> = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
};

/** GitHub-style callouts: a quotation whose first line is `[!NOTE]` or similar. */
export function remarkCallouts() {
  return (tree: MdastRoot) => {
    visit(tree, "blockquote", (quote) => {
      const paragraph = quote.children[0];
      const text = paragraph?.type === "paragraph" ? paragraph.children[0] : null;
      if (paragraph?.type !== "paragraph" || text?.type !== "text") return;
      const match = /^\[!(\w+)\][ \t]*(?:\n|$)/.exec(text.value);
      const title = match && TITLES[match[1]];
      if (!title) return;
      text.value = text.value.slice(match[0].length);
      if (!text.value) paragraph.children.shift();
      if (!paragraph.children.length) quote.children.shift();
      quote.children.unshift({
        type: "paragraph",
        data: { hProperties: { className: ["callout-title"] } },
        children: [{ type: "text", value: title }],
      });
      quote.data = { hProperties: { className: ["callout", `callout-${title.toLowerCase()}`] } };
    });
  };
}

/** Tell each checkbox where its list item starts in the source, so that it can be toggled. */
export function rehypeTaskOffsets() {
  return (tree: HastRoot) => {
    visit(tree, "element", (item) => {
      const offset = item.position?.start.offset;
      if (item.tagName !== "li" || offset === undefined) return;
      // The checkbox is the first thing in the item, or in its first paragraph.
      const first = item.children.find((child) => child.type === "element");
      const box =
        first?.tagName === "p" ? first.children.find((child) => child.type === "element") : first;
      if (box?.tagName === "input") box.properties.dataOffset = offset;
    });
  };
}

/** The change that checks or unchecks the task at `offset`, if there is one there. */
export function toggleTask(text: string, offset: number) {
  const match = /^(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(text.slice(offset, offset + 40));
  if (!match) return null;
  const at = offset + match[0].length - 2;
  return { from: at, to: at + 1, insert: match[1] === " " ? "x" : " " };
}

/** Mark top-level blocks with their source line, for keeping the two panes in step. */
export function rehypeSourceLines() {
  return (tree: HastRoot) => {
    for (const child of tree.children) {
      if (child.type === "element" && child.position) {
        child.properties.dataLine = child.position.start.line;
      }
    }
  };
}
