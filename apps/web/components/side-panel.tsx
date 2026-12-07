import { X } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./icon-button";

/** Panel over the right side of the workspace. */
export function SidePanel({
  title,
  label = title,
  onClose,
  children,
  className = "max-w-md",
}: {
  title: string;
  label?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <aside
      className={`no-print absolute inset-y-0 right-0 z-10 flex w-full flex-col border-l border-line bg-sheet shadow-xl ${className}`}
      aria-label={label}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 pr-2 pl-4">
        <h2 className="truncate font-semibold">{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </div>
      {children}
    </aside>
  );
}
