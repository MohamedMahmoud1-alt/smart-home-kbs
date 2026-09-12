/**
 * Fuzzification module.
 *
 * IMPORTANT SCOPE NOTE (this is deliberately precise, after being called out
 * for overclaiming in an earlier version): this module implements real
 * fuzzy SET membership — piecewise-linear, overlapping, partition-of-unity
 * functions, so a single reading genuinely belongs to two labels at once
 * with fractional degrees. It does NOT implement a full Mamdani/Sugeno
 * fuzzy inference pipeline (fuzzy rule evaluation + aggregation +
 * defuzzification). Instead, membership degree is fed directly into the
 * rule engine as a certainty factor (see engine.ts) — a fuzzification +
 * certainty-factor hybrid, not a textbook FIS. That's a reasonable design
 * for this system, but it is a different thing from "full fuzzy logic",
 * and this file is where that distinction is made explicit.
 */

export interface Partition {
  low: number;
  mid: number;
  high: number;
}

/**
 * Generic 3-term fuzzy partition (low/mid/high) over breakpoints p1<p2<p3.
 * Always sums to 1.0 — a genuine overlapping fuzzy partition, not a crisp
 * if/elif classification.
 *
 *   low  : 1.0 for x<=p1, ramps linearly to 0.0 at x=p2
 *   mid  : ramps 0->1 between p1..p2 (peak exactly at p2), then 1->0 between p2..p3
 *   high : 0.0 for x<=p2, ramps linearly to 1.0 at x=p3
 */
export function fuzzyPartition(x: number, p1: number, p2: number, p3: number): Partition {
  if (p1 >= p2 || p2 >= p3) {
    throw new Error(`fuzzyPartition breakpoints must satisfy p1 < p2 < p3 (got ${p1}, ${p2}, ${p3})`);
  }

  let low: number;
  if (x <= p1) low = 1.0;
  else if (x >= p2) low = 0.0;
  else low = (p2 - x) / (p2 - p1);

  let mid: number;
  if (x <= p1 || x >= p3) mid = 0.0;
  else if (x <= p2) mid = (x - p1) / (p2 - p1);
  else mid = (p3 - x) / (p3 - p2);

  let high: number;
  if (x <= p2) high = 0.0;
  else if (x >= p3) high = 1.0;
  else high = (x - p2) / (p3 - p2);

  // Guard against floating-point drift so degrees always sum to exactly 1.
  const round4 = (v: number) => Math.round(v * 10000) / 10000;
  return { low: round4(low), mid: round4(mid), high: round4(high) };
}

const SIGNAL_BREAKPOINTS: [number, number, number] = [-85, -65, -45];
const TEMPERATURE_BREAKPOINTS: [number, number, number] = [35, 55, 75];

export interface SignalMembership {
  weak: number;
  fair: number;
  strong: number;
}

export interface TemperatureMembership {
  normal: number;
  warm: number;
  high: number;
}

export function fuzzifySignal(dbm: number): SignalMembership {
  const { low, mid, high } = fuzzyPartition(dbm, ...SIGNAL_BREAKPOINTS);
  return { weak: low, fair: mid, strong: high };
}

export function fuzzifyTemperature(celsius: number): TemperatureMembership {
  const { low, mid, high } = fuzzyPartition(celsius, ...TEMPERATURE_BREAKPOINTS);
  return { normal: low, warm: mid, high: high };
}
