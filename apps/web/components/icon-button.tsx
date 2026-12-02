import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

/** A button showing only an icon. The label is its accessible name and tooltip. */
export function IconButton({
  icon: Icon,
  label,
  className = "",
  ...props
}: { icon: LucideIcon; label: string } & ComponentProps<"button">) {
  return (
    <button type="button" aria-label={label} title={label} className={`icon-btn ${className}`} {...props}>
      <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}
