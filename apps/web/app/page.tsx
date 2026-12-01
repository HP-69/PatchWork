import { DocumentList } from "@/components/document-list";
import { Logo } from "@/components/logo";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 sm:py-24">
      <Logo size={56} />
      <h1 className="mt-6 text-4xl font-semibold tracking-tight">Patchwork</h1>
      <p className="mt-3 max-w-[52ch] text-lg text-muted">
        Write Markdown and code with other people. Keep going when the network drops, and everyone’s
        changes are merged when it comes back.
      </p>
      <DocumentList />
    </main>
  );
}
