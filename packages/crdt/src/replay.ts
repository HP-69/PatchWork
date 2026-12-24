import { applyPatches, TextDoc } from "./doc";
import type { Op, Patch } from "./types";

const KEYFRAME_EVERY = 500;

/** Steps through a document's log, giving the text after any number of operations. */
export class Replay {
  private patches: Patch[][] = [];
  /** Full text after every `KEYFRAME_EVERY` steps, so that jumping around stays quick. */
  private keyframes: string[] = [""];

  /** `ops` must be in an order in which they can be applied, such as the server's log. */
  constructor(ops: Op[]) {
    const doc = new TextDoc("replay");
    for (const op of ops) {
      this.patches.push(doc.apply([op]).patches);
      if (this.patches.length % KEYFRAME_EVERY === 0) this.keyframes.push(doc.toString());
    }
  }

  get length(): number {
    return this.patches.length;
  }

  textAt(step: number): string {
    const key = Math.floor(step / KEYFRAME_EVERY);
    return applyPatches(this.keyframes[key], this.patches.slice(key * KEYFRAME_EVERY, step).flat());
  }

  /** Offset where the given step changed the text. */
  positionAt(step: number): number {
    for (let i = step - 1; i >= 0; i--) {
      const patch = this.patches[i][0];
      if (patch) return patch.index + patch.insert.length;
    }
    return 0;
  }
}
