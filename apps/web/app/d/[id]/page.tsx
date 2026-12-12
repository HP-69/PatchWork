import { isDocId } from "@patchwork/sync";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { parseLanguage } from "@/lib/languages";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DocumentPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isDocId(id)) notFound();
  return <Workspace docId={id} initialLanguage={parseLanguage((await searchParams).lang)} />;
}
