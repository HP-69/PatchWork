"use client";

import type { ReactNode } from "react";
import { updateSettings, useSettings, type Settings } from "@/lib/settings";
import { Dialog } from "./dialog";

const THEMES: { value: Settings["theme"]; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex min-h-11 items-center justify-between gap-4 text-sm">
    {label}
    {children}
  </label>
);

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useSettings();
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="divide-y divide-line px-4 py-1">
        <Row label="Theme">
          <select
            className="field"
            value={settings.theme}
            onChange={(e) => updateSettings({ theme: e.target.value as Settings["theme"] })}
          >
            {THEMES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Row>
        <Row label={`Editor text size (${settings.fontSize} px)`}>
          <input
            type="range"
            className="w-36 accent-indigo"
            min={12}
            max={22}
            value={settings.fontSize}
            onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
          />
        </Row>
        <Row label="Wrap long lines">
          <input
            type="checkbox"
            className="size-4 accent-indigo"
            checked={settings.wrapLines}
            onChange={(e) => updateSettings({ wrapLines: e.target.checked })}
          />
        </Row>
        <Row label="Scroll the preview with the editor">
          <input
            type="checkbox"
            className="size-4 accent-indigo"
            checked={settings.syncScroll}
            onChange={(e) => updateSettings({ syncScroll: e.target.checked })}
          />
        </Row>
      </div>
    </Dialog>
  );
}
