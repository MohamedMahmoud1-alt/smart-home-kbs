interface MembershipMeterProps {
  degrees: Record<string, number>;
}

const LABEL_COLOR: Record<string, string> = {
  weak: "var(--color-alert)",
  fair: "var(--color-amber)",
  strong: "var(--color-verdigris)",
  normal: "var(--color-verdigris)",
  warm: "var(--color-amber)",
  high: "var(--color-alert)",
};

export function MembershipMeter({ degrees }: MembershipMeterProps) {
  const entries = Object.entries(degrees).filter(([, v]) => v > 0);

  return (
    <div className="mt-1.5 flex flex-col gap-1">
      <div className="flex h-2 w-full overflow-hidden rounded-sm border border-line">
        {entries.map(([label, value]) => (
          <div
            key={label}
            style={{ width: `${value * 100}%`, backgroundColor: LABEL_COLOR[label] ?? "var(--color-ink-soft)" }}
            title={`${label}: ${(value * 100).toFixed(0)}%`}
          />
        ))}
      </div>
      <div className="font-mono text-[11px] text-ink-soft">
        {entries.map(([label, value], i) => (
          <span key={label}>
            {i > 0 && " · "}
            {label} {(value * 100).toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  );
}
