import { randomId } from "@patchwork/sync";

const key = (docId: string) => `patchwork:draft:${docId}`;

/** Text for a document that does not exist yet. Returns the address to open. */
export function createDraft(text: string, language = "Markdown"): string {
  const docId = randomId();
  sessionStorage.setItem(key(docId), text);
  const query = language === "Markdown" ? "" : `?lang=${encodeURIComponent(language.toLowerCase())}`;
  return `/d/${docId}${query}`;
}

/** The starting text for a document, given out once. */
export function takeDraft(docId: string): string | null {
  try {
    const text = sessionStorage.getItem(key(docId));
    sessionStorage.removeItem(key(docId));
    return text;
  } catch {
    return null;
  }
}
