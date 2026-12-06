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
