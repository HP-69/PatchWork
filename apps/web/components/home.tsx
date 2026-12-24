"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { createDraft } from "@/lib/drafts";
import { TEMPLATES } from "@/lib/templates";
import { RecentDocs } from "./recent-docs";

export function Home() {
  const router = useRouter();
  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2">
        <button className="btn btn-primary h-10 px-4" onClick={() => router.push(createDraft(""))}>
          <Plus size={16} aria-hidden="true" />
          New document
        </button>
      </div>

      <h2 className="mt-10 font-semibold">Start from a template</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-3">
        {TEMPLATES.map(({ name, description, text }) => (
          <li key={name}>
            <button
              className="h-full w-full rounded-lg border border-line bg-sheet px-4 py-3 text-left transition-colors hover:border-indigo"
              onClick={() => router.push(createDraft(text))}
            >
              <span className="block font-medium">{name}</span>
              <span className="mt-0.5 block text-sm text-muted">{description}</span>
            </button>
          </li>
        ))}
      </ul>

      <RecentDocs />
    </>
  );
}
