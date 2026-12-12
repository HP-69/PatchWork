"use client";

import { Copy } from "lucide-react";
import { useRef, type ComponentProps } from "react";
import { copyText } from "@/lib/clipboard";
import { IconButton } from "./icon-button";

export function CodeBlock({ line, ...props }: ComponentProps<"pre"> & { line?: number }) {
  const ref = useRef<HTMLPreElement>(null);
  return (
    <div className="group relative" data-line={line}>
      <pre ref={ref} {...props} />
      <IconButton
        icon={Copy}
        label="Copy code"
        className="absolute top-1.5 right-1.5 bg-paper opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        onClick={() => void copyText(ref.current?.textContent ?? "", "Code copied")}
      />
    </div>
  );
}
