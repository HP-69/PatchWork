import type { EditorView } from "@codemirror/view";
import { useEffect, type RefObject } from "react";

/** Keep the preview at the same place in the document as the top of the editor. */
export function useScrollSync(
  editor: EditorView | null,
  preview: RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  useEffect(() => {
    if (!editor || !enabled) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      const pane = preview.current;
      if (!pane) return;
      const { scrollTop } = editor.scrollDOM;
      const block = editor.lineBlockAtHeight(scrollTop);
      const within = block.height ? (scrollTop - block.top) / block.height : 0;
      const line = editor.state.doc.lineAt(block.from).number + Math.max(0, within);

      // Go to the same fraction of the way between the blocks around that line.
      const paneTop = pane.getBoundingClientRect().top - pane.scrollTop;
      let [beforeLine, beforeTop] = [1, 0];
      for (const el of pane.querySelectorAll<HTMLElement>("[data-line]")) {
        const elLine = Number(el.dataset.line);
        const top = el.getBoundingClientRect().top - paneTop - 20;
        if (elLine > line) {
          const share = (line - beforeLine) / (elLine - beforeLine);
          pane.scrollTop = beforeTop + (top - beforeTop) * share;
          return;
        }
        [beforeLine, beforeTop] = [elLine, line <= 1 ? 0 : top];
      }
      pane.scrollTop = beforeTop;
    };
    const onScroll = () => void (frame ||= requestAnimationFrame(sync));
    editor.scrollDOM.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      editor.scrollDOM.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [editor, preview, enabled]);
}
