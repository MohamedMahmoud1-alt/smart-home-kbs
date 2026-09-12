"use client";

import { useId } from "react";
import type { DiagnosisReportData, HypothesisResult } from "@/lib/types";

function miniBarColor(cf: number): string {
  const pct = Math.abs(cf) * 100;
  if (cf < 0) return "var(--color-alert)";
  return pct >= 80 ? "var(--color-verdigris)" : pct >= 60 ? "var(--color-amber)" : "var(--color-alert)";
}

/** Shows both confidence models side by side — the whole point of building
 * the Bayesian model was to have a real, independently-computed second
 * opinion visible next to the MYCIN one, not just documented as a gap. */
function DualConfidence({ combinedCf, bayesianCf }: Pick<HypothesisResult, "combinedCf" | "bayesianCf">) {
  const rows: [string, number][] = [
    ["CF", combinedCf],
    ["Bayes", bayesianCf],
  ];
  return (
    <div className="flex shrink-0 flex-col gap-1">
      {rows.map(([label, cf]) => {
        const pct = Math.round(Math.min(1, Math.max(0, Math.abs(cf))) * 100);
        const color = miniBarColor(cf);
        return (
          <div key={label} className="flex items-center gap-1.5">
            <span className="w-9 shrink-0 text-right font-mono text-[9px] uppercase text-ink-soft">{label}</span>
            <div className="h-1.5 w-16 overflow-hidden rounded-sm border border-line bg-paper-dark">
              <div style={{ width: `${pct}%`, backgroundColor: color }} className="h-full" />
            </div>
            <span className="w-9 font-mono text-[11px] tabular-nums" style={{ color }}>
              {cf < 0 ? "−" : ""}
              {pct}%
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function DiagnosisReport({ report }: { report: DiagnosisReportData | null }) {
  const ticketId = useId().replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase();

  return (
    <div className="relative border border-line bg-surface shadow-[0_1px_0_var(--color-line)]">
      <div
        aria-hidden
        className="h-3 w-full"
        style={{
          backgroundImage:
            "radial-gradient(circle at 6px 0, transparent 3px, var(--color-paper) 3.5px)",
          backgroundSize: "12px 6px",
          backgroundPosition: "top",
        }}
      />

      <div className="px-6 py-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg text-ink">Diagnostic ticket</h2>
          <span className="font-mono text-[11px] text-ink-soft">#{ticketId}</span>
        </div>

        {!report && (
          <p className="mt-6 text-[13px] leading-relaxed text-ink-soft">
            Fill in the worksheet and run a diagnosis — the report appears here, including the full
            reasoning trace, not just a final answer.
          </p>
        )}

        {report?.noMatch && (
          <div className="mt-6 border border-dashed border-line bg-paper px-4 py-3 text-[13px] text-ink-soft">
            No rule cleared the 50% certainty threshold for the given input. This can genuinely mean
            &ldquo;no known issue&rdquo; — or that a reading landed exactly on a fuzzy boundary. Either
            way, the engine is not guessing.
          </div>
        )}

        {report && !report.noMatch && (
          <div className="mt-5 flex flex-col gap-6">
            {report.topRecommendation && (
              <section>
                <div className="text-[11px] tracking-wide text-ink-soft">Top recommendation</div>
                <div className="mt-1 flex items-start justify-between gap-4">
                  <p className="font-display text-[17px] leading-snug text-ink">
                    {report.topRecommendation.action}
                  </p>
                  <DualConfidence
                    combinedCf={report.topRecommendation.combinedCf}
                    bayesianCf={report.topRecommendation.bayesianCf}
                  />
                </div>
                <p className="mt-1 text-[12.5px] text-ink-soft">{report.topRecommendation.diagnosis}</p>
              </section>
            )}

            <section>
              <div className="flex items-baseline justify-between">
                <div className="text-[11px] tracking-wide text-ink-soft">
                  All findings ({report.hypotheses.length})
                </div>
                <div className="text-[10.5px] text-ink-soft">
                  <span className="font-mono">CF</span> = MYCIN certainty factor ·{" "}
                  <span className="font-mono">Bayes</span> = naive-Bayes posterior
                </div>
              </div>
              <ul className="mt-2 flex flex-col divide-y divide-line border-t border-b border-line">
                {report.hypotheses.map((h) => (
                  <li key={h.hypothesis} className="py-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] uppercase text-ink-soft">{h.category}</span>
                          <span className="text-[13px] font-medium text-ink">{h.diagnosis}</span>
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-ink-soft">{h.action}</p>
                        <p className="mt-1 font-mono text-[11px] text-ink-soft">
                          via {h.supportingRules.join(" + ")}
                          {h.disconfirmedBy.length > 0 && (
                            <> · weakened by {h.disconfirmedBy.join(", ")}</>
                          )}
                        </p>
                      </div>
                      <DualConfidence combinedCf={h.combinedCf} bayesianCf={h.bayesianCf} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <details className="group">
                <summary className="cursor-pointer text-[12px] text-ink-soft hover:text-ink">
                  Reasoning trace ({report.firedRules.length} rule
                  {report.firedRules.length === 1 ? "" : "s"} fired
                  {report.disconfirmations.length > 0 ? `, ${report.disconfirmations.length} disconfirmed` : ""})
                </summary>
                <div className="mt-2 flex flex-col gap-2 border-l-2 border-line pl-3">
                  {report.firedRules.map((fr, i) => (
                    <div key={i} className="font-mono text-[11px] leading-relaxed text-ink-soft">
                      <span className="text-verdigris">{fr.ruleId}</span> cf={fr.cf.toFixed(2)} lr=
                      {fr.likelihoodRatio.toFixed(2)}
                      <br />
                      {fr.evidence}
                    </div>
                  ))}
                  {report.disconfirmations.map((d, i) => (
                    <div key={`d${i}`} className="font-mono text-[11px] leading-relaxed text-ink-soft">
                      <span className="text-alert">{d.ruleId}</span> cf={d.cf.toFixed(2)} → weakens{" "}
                      {d.hypothesis}
                      <br />
                      {d.evidence}
                    </div>
                  ))}
                </div>
              </details>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
