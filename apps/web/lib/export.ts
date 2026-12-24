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
