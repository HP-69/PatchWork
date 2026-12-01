import type { User } from "@patchwork/sync";

/** Colors dark enough for white label text. */
export const COLORS = [
  "#2f6fb3",
  "#b0413e",
  "#3f7a4b",
  "#8a4fa3",
  "#a8620f",
  "#17777d",
  "#b83b76",
  "#5a5fc0",
];

const ADJECTIVES = ["Quiet", "Brisk", "Amber", "Mossy", "Lucky", "Plucky", "Velvet", "Sunny"];
const ANIMALS = ["Otter", "Heron", "Badger", "Wren", "Lynx", "Finch", "Marten", "Hare"];

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** Reading storage throws when a browser blocks it, and old values may not parse. */
function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // These are conveniences, and the app works without them.
  }
}

export function loadUser(): User {
  const saved = read<User>("patchwork:user");
  if (saved?.name && saved.color) return saved;
  const user = { name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color: pick(COLORS) };
  saveUser(user);
  return user;
}

export const saveUser = (user: User): void => write("patchwork:user", user);

export interface RecentDoc {
  id: string;
  title: string;
  lang: string;
  openedAt: number;
}

export const loadRecents = (): RecentDoc[] => read<RecentDoc[]>("patchwork:recents") ?? [];

export function rememberDoc(doc: Omit<RecentDoc, "openedAt">): void {
  const others = loadRecents().filter((d) => d.id !== doc.id);
  write("patchwork:recents", [{ ...doc, openedAt: Date.now() }, ...others].slice(0, 20));
}

/** The first line with text in it, without Markdown heading marks. */
export function titleOf(text: string): string {
  const line = text.match(/^.*\S.*$/m)?.[0] ?? "";
  return line.replace(/^\s*#+\s*/, "").trim().slice(0, 80) || "Untitled";
}

export function syncUrl(): string {
  const { protocol, hostname } = window.location;
  const scheme = protocol === "https:" ? "wss" : "ws";
  return process.env.NEXT_PUBLIC_WS_URL || `${scheme}://${hostname}:4000`;
}
