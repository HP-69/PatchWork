"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Modal built on the native element, which handles focus, Escape and the backdrop. */
export function Dialog({
  title,
  onClose,
  children,
  hideTitle = false,
  className = "max-w-md",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  hideTitle?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`m-auto w-[calc(100%-2rem)] rounded-xl border border-line bg-sheet p-0 text-ink shadow-2xl backdrop:bg-black/40 ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      {!hideTitle && (
        <div className="flex items-center justify-between border-b border-line py-2.5 pr-2.5 pl-4">
          <h2 className="font-semibold">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      )}
      {children}
    </dialog>
  );
}
