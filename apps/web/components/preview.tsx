"use client";

import { memo, useMemo, type ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { CodeBlock } from "./code-block";
import { rehypeSourceLines, rehypeTaskOffsets, remarkCallouts } from "@/lib/preview-plugins";
import "katex/dist/katex.min.css";

// Only `$$` starts math, so that prices such as $5 stay as they are.
const remarkPlugins: PluggableList = [
  remarkGfm,
  remarkCallouts,
  [remarkMath, { singleDollarTextMath: false }],
];
const rehypePlugins: PluggableList = [
  rehypeSourceLines,
  rehypeTaskOffsets,
  rehypeKatex,
  rehypeHighlight,
];

type PluggableList = NonNullable<ComponentProps<typeof ReactMarkdown>["remarkPlugins"]>;

/** Raw HTML in the source is shown as text, never rendered, because anyone with the link can edit. */
export const Preview = memo(function Preview({
  text,
  onToggleTask,
}: {
  text: string;
  /** Called with the source offset of the task's list item. */
  onToggleTask: (offset: number) => void;
}) {
  const components = useMemo<Components>(
    () => ({
      pre: ({ node, ...props }) => (
        <CodeBlock {...props} line={node?.properties.dataLine as number | undefined} />
      ),
      input({ node, ...props }) {
        const offset = node?.properties.dataOffset;
        if (typeof offset !== "number") return <input {...props} />;
        return (
          <input
            type="checkbox"
            className="accent-indigo"
            aria-label="Done"
            checked={!!props.checked}
            onChange={() => onToggleTask(offset)}
          />
        );
      },
    }),
    [onToggleTask],
  );
  if (!text.trim()) return <p className="text-muted">The preview appears here as you write.</p>;
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
