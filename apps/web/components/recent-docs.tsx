"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadRecents, type RecentDoc } from "@/lib/local";
import { Quilt } from "./quilt";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function RecentDocs() {
  const [docs, setDocs] = useState<RecentDoc[]>([]);
  // Only the browser knows these, so they load after the first render.
  useEffect(() => setDocs(loadRecents()), []);
  if (!docs.length) return null;

  return (
    <section className="mt-10">
      <h2 className="font-semibold">Opened in this browser</h2>
      <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-sheet">
        {docs.map(({ id, title, lang, openedAt }) => (
          <li key={id} className="flex items-center gap-2 pr-2">
            <Link
              className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 hover:text-indigo"
              href={`/d/${id}${lang === "Markdown" ? "" : `?lang=${encodeURIComponent(lang.toLowerCase())}`}`}
            >
              <Quilt seed={id} className="size-8 shrink-0 rounded" />
              <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
              <span className="text-sm whitespace-nowrap text-muted">
                {lang}, {date.format(openedAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
