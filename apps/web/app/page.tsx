import { Home } from "@/components/home";
import { Logo } from "@/components/logo";
import { Quilt } from "@/components/quilt";

export default function HomePage() {
  return (
    <main>
      <Quilt seed="patchwork" columns={48} rows={4} className="block h-28 w-full sm:h-36" />
      <div className="mx-auto max-w-3xl px-6 py-12">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <h1 className="text-3xl font-semibold tracking-tight">Patchwork</h1>
        </div>
        <p className="mt-4 max-w-[56ch] text-lg text-muted">
          Write Markdown and code with other people. Keep going when the network drops, and
          everyone’s changes are merged when it comes back.
        </p>
        <Home />
      </div>
    </main>
  );
}
