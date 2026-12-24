import type { User } from "@patchwork/sync";
import { readLocal, writeLocal } from "./storage";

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

export function loadUser(): User {
  const saved = readLocal<User>("patchwork:user");
  if (saved?.name && saved.color) return saved;
  const user = { name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color: pick(COLORS) };
  saveUser(user);
  return user;
}

export const saveUser = (user: User): void => writeLocal("patchwork:user", user);

export interface RecentDoc {
  id: string;
  title: string;
  lang: string;
  openedAt: number;
}

export const loadRecents = (): RecentDoc[] => readLocal<RecentDoc[]>("patchwork:recents") ?? [];

export function rememberDoc(doc: Omit<RecentDoc, "openedAt">): void {
  const others = loadRecents().filter((d) => d.id !== doc.id);
  writeLocal("patchwork:recents", [{ ...doc, openedAt: Date.now() }, ...others].slice(0, 20));
}


/** The first line with text in it, without Markdown heading marks. */
export function titleOf(text: string): string {
  const line = text.match(/^.*\S.*$/m)?.[0] ?? "";
  return line.replace(/^\s*#+\s*/, "").trim().slice(0, 80) || "Untitled";
}

export function syncUrl(): string {
  const { protocol, hostname } = window.location;
  const scheme = protocol === "https:" ? "wss" : "ws";
  return process.env.NEXT_PUBLIC_WS_URL || `${scheme}://${hostname}:${process.env.NEXT_PUBLIC_WS_PORT}`;
}

/** Remove a document from this browser's list. The document itself stays. */
export function forgetDoc(id: string): RecentDoc[] {
  const rest = loadRecents().filter((doc) => doc.id !== id);
  writeLocal("patchwork:recents", rest);
  return rest;
}
