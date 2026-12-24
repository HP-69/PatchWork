"use client";

import { Plus, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { createDraft } from "@/lib/drafts";
import { languageOf } from "@/lib/export";
import { TEMPLATES } from "@/lib/templates";
import { RecentDocs } from "./recent-docs";
import { toast } from "./toast";

const MAX_FILE_BYTES = 500_000;

export function Home() {
  const router = useRouter();
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return toast("That file is too large. The limit is 500 KB.");
    try {
      // `fatal` rejects images and other files that are not text.
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      router.push(createDraft(text.replace(/\r\n?/g, "\n"), languageOf(file.name)));
    } catch {
      toast("That does not look like a text file.");
    }
  };

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2">
        <button className="btn btn-primary h-10 px-4" onClick={() => router.push(createDraft(""))}>
          <Plus size={16} aria-hidden="true" />
          New document
        </button>
        <label className="btn h-10 cursor-pointer px-4 focus-within:outline-2 focus-within:outline-indigo">
          <Upload size={16} aria-hidden="true" />
          Open a file
          <input
            type="file"
            className="sr-only"
            onChange={(event) => void openFile(event.target.files?.[0])}
          />
        </label>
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
