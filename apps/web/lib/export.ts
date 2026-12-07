const EXTENSIONS: Record<string, string> = {
  Markdown: "md",
  TypeScript: "ts",
  JavaScript: "js",
  Python: "py",
  Go: "go",
  Rust: "rs",
  Java: "java",
  "C++": "cpp",
  SQL: "sql",
  HTML: "html",
  CSS: "css",
  JSON: "json",
  YAML: "yml",
  Shell: "sh",
};

export function fileName(title: string, language: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "untitled"}.${EXTENSIONS[language] ?? "txt"}`;
}

/** The language for an opened file, going by its extension. */
export function languageOf(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase();
  const found = Object.entries(EXTENSIONS).find(([, e]) => e === extension);
  return found?.[0] ?? ({ yaml: "YAML", tsx: "TypeScript", jsx: "JavaScript", bash: "Shell" }[extension ?? ""] ?? "Markdown");
}

export function download(name: string, content: string, type = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PAGE_STYLE = `body{max-width:44rem;margin:3rem auto;padding:0 1rem;font:1rem/1.65 system-ui,sans-serif;color:#1d2530}
pre{background:#f6f7f4;padding:1em;overflow-x:auto;border-radius:6px}code{font-family:ui-monospace,monospace;font-size:.9em}
blockquote{margin-left:0;padding-left:1em;border-left:3px solid #c5cac5}.callout-title{font-weight:650}
table{border-collapse:collapse}td,th{border:1px solid #dce0dc;padding:.4em .75em}img{max-width:100%}
.contains-task-list{list-style:none;padding-left:0}`;

/** Standalone page made from the rendered preview, without the app's controls. */
export function toHtmlPage(title: string, rendered: Element): string {
  const body = rendered.cloneNode(true) as Element;
  body.querySelectorAll("button, .katex-html").forEach((el) => el.remove()); // MathML remains
  body.querySelectorAll("input").forEach((el) => {
    el.toggleAttribute("checked", el.checked);
    el.setAttribute("disabled", "");
  });
  for (const el of body.querySelectorAll("[data-line], [data-offset]")) {
    el.removeAttribute("data-line");
    el.removeAttribute("data-offset");
  }
  const heading = document.createElement("title");
  heading.textContent = title;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
${heading.outerHTML}
<style>${PAGE_STYLE}</style>
</head>
<body>
${body.innerHTML}
</body>
</html>
`;
}
