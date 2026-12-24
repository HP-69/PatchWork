"use client";

import { randomId } from "@patchwork/sync";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadRecents, type RecentDoc } from "@/lib/local";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function DocumentList() {
  const router = useRouter();
  const [recents, setRecents] = useState<RecentDoc[]>([]);
  // Only the browser knows these, so they load after the first render.
  useEffect(() => setRecents(loadRecents()), []);

  return (
    <>
      <button className="btn btn-primary mt-8 h-10 px-4" onClick={() => router.push(`/d/${randomId()}`)}>
        New document
      </button>
      {recents.length > 0 && (
        <section className="mt-14">
          <h2 className="font-semibold">Opened in this browser</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {recents.map(({ id, title, lang, openedAt }) => (
              <li key={id}>
                <Link
                  className="flex items-baseline gap-4 py-2.5 hover:text-indigo"
                  href={`/d/${id}${lang === "Markdown" ? "" : `?lang=${encodeURIComponent(lang.toLowerCase())}`}`}
                >
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  <span className="text-sm whitespace-nowrap text-muted">
                    {lang}, {date.format(openedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
