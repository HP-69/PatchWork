"use client";

import { Columns2, Eye, PencilLine } from "lucide-react";
import { updateSettings, useSettings, type Settings } from "@/lib/settings";
import { IconButton } from "./icon-button";

const VIEWS: { view: Settings["view"]; label: string; icon: typeof Eye; className?: string }[] = [
  { view: "write", label: "Editor only", icon: PencilLine },
  { view: "split", label: "Editor and preview", icon: Columns2, className: "max-md:hidden" },
  { view: "preview", label: "Preview only", icon: Eye },
];

export function ViewSwitch() {
  const settings = useSettings();
  return (
    <div role="group" aria-label="View" className="flex rounded-lg border border-line p-px">
      {VIEWS.map(({ view, label, icon, className }) => (
        <IconButton
          key={view}
          icon={icon}
          label={label}
          className={`h-7 ${className ?? ""}`}
          aria-pressed={settings.view === view}
          onClick={() => updateSettings({ view })}
        />
      ))}
    </div>
  );
}
