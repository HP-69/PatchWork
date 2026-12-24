import { isDocId } from "@patchwork/sync";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { parseLanguage } from "@/lib/languages";

export default async function DocumentPage({ params, searchParams }: PageProps<"/d/[id]">) {
  const { id } = await params;
  if (!isDocId(id)) notFound();
  return <Workspace docId={id} initialLanguage={parseLanguage((await searchParams).lang)} />;
}
