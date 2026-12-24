import type { Patch } from "./types";

export interface DiffPart {
  kind: "same" | "add" | "remove";
  lines: string[];
}

/** Above this many table cells, treat the changed middle as one replaced block. */
const MAX_CELLS = 4_000_000;

/** Line diff from `before` to `after`, using a longest common subsequence. */
export function diffLines(before: string, after: string): DiffPart[] {
  const a = before.split("\n");
  const b = after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const parts: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], ...lines: string[]) => {
    if (!lines.length) return;
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.lines = last.lines.concat(lines);
    else parts.push({ kind, lines });
  };

  parts.push(...(start ? [{ kind: "same" as const, lines: a.slice(0, start) }] : []));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  if (midA.length * midB.length > MAX_CELLS) {
    parts.push({ kind: "remove", lines: midA }, { kind: "add", lines: midB });
  } else {
    // lcs[i][j]: longest common subsequence of midA[i..] and midB[j..].
    const width = midB.length + 1;
    const lcs = new Uint32Array((midA.length + 1) * width);
    for (let i = midA.length - 1; i >= 0; i--) {
      for (let j = midB.length - 1; j >= 0; j--) {
        lcs[i * width + j] =
          midA[i] === midB[j]
            ? lcs[(i + 1) * width + j + 1] + 1
            : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < midA.length || j < midB.length) {
      if (i < midA.length && j < midB.length && midA[i] === midB[j]) {
        push("same", midA[i++]);
        j++;
      } else if (
        j === midB.length ||
        (i < midA.length && lcs[(i + 1) * width + j] >= lcs[i * width + j + 1])
      ) {
        push("remove", midA[i++]);
      } else {
        push("add", midB[j++]);
      }
    }
  }
  if (endA < a.length) parts.push({ kind: "same", lines: a.slice(endA) });
  return parts;
}

/**
 * Patches that turn `before` into `after` while leaving unchanged lines alone, so that restoring
 * a version does not disturb cursors or concurrent edits elsewhere in the document.
 */
export function diffToPatches(before: string, after: string): Patch[] {
  const patches: Patch[] = [];
  // Terminate every line, including the last, so each one is a uniform "text\n" unit. The final
  // newline is not in the document, and `clip` below removes it again.
  let index = 0;
  for (const { kind, lines } of diffLines(before, after)) {
    const text = lines.join("\n") + "\n";
    if (kind === "same") {
      index += text.length;
    } else if (kind === "remove") {
      patches.push({ index, remove: text.length, insert: "" });
    } else {
      patches.push({ index, remove: 0, insert: text });
      index += text.length;
    }
  }
  return clip(before, after, patches);
}

function clip(before: string, after: string, patches: Patch[]): Patch[] {
  // Replaying onto "before\n" gives "after\n". If no patch reaches the final newline, the
  // patches are already valid for "before". Otherwise replace the tail in a single step.
  const safe: Patch[] = [];
  let length = before.length + 1;
  for (const [i, patch] of patches.entries()) {
    const touchesEnd = patch.index + patch.remove >= length;
    if (touchesEnd) {
      const current = replay(before, safe);
      const from = Math.min(patch.index, commonPrefix(current, after));
      if (from < current.length || from < after.length) {
        safe.push({ index: from, remove: current.length - from, insert: after.slice(from) });
      }
      return safe;
    }
    safe.push(patches[i]);
    length += patch.insert.length - patch.remove;
  }
  return safe;
}

function replay(text: string, patches: Patch[]): string {
  for (const p of patches) text = text.slice(0, p.index) + p.insert + text.slice(p.index + p.remove);
  return text;
}

function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}
