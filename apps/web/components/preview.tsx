"use client";

import { memo, type ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { remarkCallouts } from "@/lib/preview-plugins";
import "katex/dist/katex.min.css";

// Only `$$` starts math, so that prices such as $5 stay as they are.
const remarkPlugins: PluggableList = [
  remarkGfm,
  remarkCallouts,
  [remarkMath, { singleDollarTextMath: false }],
];
const rehypePlugins: PluggableList = [rehypeKatex, rehypeHighlight];

type PluggableList = NonNullable<ComponentProps<typeof ReactMarkdown>["remarkPlugins"]>;

/** Raw HTML in the source is shown as text, never rendered, because anyone with the link can edit. */
export const Preview = memo(function Preview({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-muted">The preview appears here as you write.</p>;
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
