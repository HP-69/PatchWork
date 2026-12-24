"use client";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { remarkCallouts } from "@/lib/preview-plugins";

/** Raw HTML in the source is shown as text, never rendered, because anyone with the link can edit. */
export const Preview = memo(function Preview({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-muted">The preview appears here as you write.</p>;
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkCallouts]} rehypePlugins={[rehypeHighlight]}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
