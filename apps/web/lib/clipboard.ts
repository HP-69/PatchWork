import { toast } from "@/components/toast";

export async function copyText(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Could not copy. Your browser blocked access to the clipboard.");
  }
}
