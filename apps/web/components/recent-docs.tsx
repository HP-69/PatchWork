"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { filterCommands } from "@/lib/filter-commands";
import { forgetDoc, loadRecents, type RecentDoc } from "@/lib/local";
import { IconButton } from "./icon-button";
import { Quilt } from "./quilt";
import { toast } from "./toast";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function RecentDocs() {
  const [docs, setDocs] = useState<RecentDoc[]>([]);
  // Only the browser knows these, so they load after the first render.
  useEffect(() => setDocs(loadRecents()), []);
  const [query, setQuery] = useState("");
  const shown = filterCommands(
    docs.map((doc) => ({ ...doc, label: `${doc.title} ${doc.lang}` })),
    query,
  );
  if (!docs.length) return null;

  return (
    <section className="mt-10">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold">Opened in this browser</h2>
        {docs.length > 5 && (
          <input
            type="search"
            className="field"
            placeholder="Search titles"
            aria-label="Search titles"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
      </div>
      {!shown.length && <p className="mt-3 text-sm text-muted">No title matches that.</p>}
      <ul className="mt-3 divide-y divide-line rounded-lg border-line bg-sheet not-empty:border">
        {shown.map(({ id, title, lang, openedAt }) => (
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
            <IconButton
              icon={X}
              label={`Remove ${title} from this list`}
              onClick={() => {
                setDocs(forgetDoc(id));
                toast("Removed from this list. Its link still works.");
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
