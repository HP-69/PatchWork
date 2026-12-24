export interface Heading {
  level: number;
  title: string;
  /** 1-based line number in the source. */
  line: number;
}

/** Headings written with `#`, ignoring those inside code blocks. */
export function outline(text: string): Heading[] {
  const headings: Heading[] = [];
  let fence: string | null = null;
  for (const [i, line] of text.split("\n").entries()) {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (mark) {
      if (!fence) fence = mark[1];
      else if (mark[1].startsWith(fence) && !mark[2].trim()) fence = null;
      continue;
    }
    const heading = !fence && /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    if (heading && heading[2]) {
      const title = heading[2].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`~]+/g, "");
      headings.push({ level: heading[1].length, title, line: i + 1 });
    }
  }
  return headings;
}
