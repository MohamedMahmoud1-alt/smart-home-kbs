"use client";

import type { BooleanSymptomDef } from "@/lib/types";

interface Props {
  def: BooleanSymptomDef;
  enabled: boolean;
  cf: number;
  onToggle: (enabled: boolean) => void;
  onCfChange: (cf: number) => void;
}

export function BooleanSymptomRow({ def, enabled, cf, onToggle, onCfChange }: Props) {
  return (
    <div className="flex items-center gap-3 py-2">
      <input
        id={def.id}
        type="checkbox"
        checked={enabled}
        onChange={(e) => onToggle(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-copper"
      />
      <label htmlFor={def.id} className="flex-1 text-[13px] text-ink">
        {def.label}
      </label>
      <input
        type="range"
        min={0.51}
        max={1}
        step={0.01}
        value={cf}
        disabled={!enabled}
        onChange={(e) => onCfChange(Number(e.target.value))}
        aria-label={`Certainty for: ${def.label}`}
        className="w-24 accent-copper disabled:opacity-30"
      />
      <span className="w-10 shrink-0 text-right font-mono text-[12px] text-ink-soft">
        {enabled ? `${Math.round(cf * 100)}%` : "—"}
      </span>
    </div>
  );
}
