import Link from "next/link";
import { Quilt } from "@/components/quilt";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
      <Quilt seed="lost" className="size-20 rounded-lg" />
      <h1 className="text-2xl font-semibold">There is no page here</h1>
      <p className="max-w-[40ch] text-muted">Check that the whole link was copied.</p>
      <Link href="/" className="btn btn-primary">
        Go to your documents
      </Link>
    </main>
  );
}
