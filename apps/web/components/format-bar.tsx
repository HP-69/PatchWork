"use client";

import type { StateCommand } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Info,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Sigma,
  SquareCode,
  Strikethrough,
  Table,
  type LucideIcon,
} from "lucide-react";
import { insertLink, insertSnippet, SNIPPETS, toggleBlock, toggleInline } from "@/lib/formatting";
import { IconButton } from "./icon-button";

const GROUPS: [icon: LucideIcon, label: string, command: StateCommand][][] = [
  [
    [Heading1, "Large heading", toggleBlock("h1")],
    [Heading2, "Section heading", toggleBlock("h2")],
  ],
  [
    [Bold, "Bold", toggleInline("**")],
    [Italic, "Italic", toggleInline("*")],
    [Strikethrough, "Strikethrough", toggleInline("~~")],
    [Code, "Inline code", toggleInline("`")],
    [Link, "Insert link", insertLink],
  ],
  [
    [List, "Bulleted list", toggleBlock("bullet")],
    [ListOrdered, "Numbered list", toggleBlock("number")],
    [ListChecks, "Checklist", toggleBlock("task")],
    [Quote, "Quotation", toggleBlock("quote")],
  ],
  [
    [Info, "Note", insertSnippet(SNIPPETS.note)],
    [SquareCode, "Code block", insertSnippet(SNIPPETS.code)],
    [Table, "Table", insertSnippet(SNIPPETS.table)],
    [Sigma, "Math formula", insertSnippet(SNIPPETS.math)],
  ],
];

export function FormatBar({ view }: { view: EditorView | null }) {
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="no-print flex shrink-0 items-center overflow-x-auto border-b border-line bg-sheet px-2 py-1"
    >
      {GROUPS.map((group, i) => (
        <div key={i} className="flex not-first:ml-1.5 not-first:border-l not-first:border-line not-first:pl-1.5">
          {group.map(([icon, label, command]) => (
            <IconButton
              key={label}
              icon={icon}
              label={label}
              // Keep the editor's selection, which taking the focus would hide.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (!view) return;
                command(view);
                view.focus();
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
