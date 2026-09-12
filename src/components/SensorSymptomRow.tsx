"use client";

import type { SensorSymptomDef } from "@/lib/types";
import { fuzzifySignal, fuzzifyTemperature } from "@/lib/fuzzy";
import { MembershipMeter } from "./MembershipMeter";

interface Props {
  def: SensorSymptomDef;
  value: number;
  onChange: (value: number) => void;
}

export function SensorSymptomRow({ def, value, onChange }: Props) {
  const degrees = def.fuzzySet === "signal" ? fuzzifySignal(value) : fuzzifyTemperature(value);

  return (
    <div className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={def.id} className="text-[13px] text-ink">
          {def.label}
        </label>
        <span className="font-mono text-[13px] text-ink-soft">
          {value}
          {def.unit}
        </span>
      </div>
      <input
        id={def.id}
        type="range"
        min={def.min}
        max={def.max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-copper"
      />
      <MembershipMeter degrees={degrees as unknown as Record<string, number>} />
    </div>
  );
}
