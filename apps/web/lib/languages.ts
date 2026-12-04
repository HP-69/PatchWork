import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import type { Extension } from "@codemirror/state";
import { markdownExtras } from "./markdown-extras";

export const LANGUAGES = [
  "Markdown",
  "TypeScript",
  "JavaScript",
  "Python",
  "Go",
  "Rust",
  "Java",
  "C++",
  "SQL",
  "HTML",
  "CSS",
  "JSON",
  "YAML",
  "Shell",
];

export const parseLanguage = (value: unknown): string =>
  LANGUAGES.find((l) => typeof value === "string" && l.toLowerCase() === value.toLowerCase()) ??
  "Markdown";

export async function loadLanguage(name: string): Promise<Extension> {
  if (name === "Markdown") {
    return [markdown({ base: markdownLanguage, codeLanguages: languages }), markdownExtras];
  }
  return (await LanguageDescription.matchLanguageName(languages, name)?.load()) ?? [];
}
