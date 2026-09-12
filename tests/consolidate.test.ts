import { describe, it, expect } from "vitest";
import { rankHypotheses } from "../src/lib/consolidate";
import type { HypothesisResult } from "../src/lib/types";

function fakeResult(overrides: Partial<HypothesisResult>): HypothesisResult {
  return {
    hypothesis: "h",
    category: "c",
    combinedCf: 0.5,
    bayesianCf: 0.5,
    primaryRuleId: "R",
    salience: 5,
    diagnosis: "d",
    action: "a",
    supportingRules: ["R"],
    disconfirmedBy: [],
    ...overrides,
  };
}

describe("rankHypotheses", () => {
  it("breaks a near-tie in confidence using salience (specificity)", () => {
    const lowSpecificity = fakeResult({ hypothesis: "a", combinedCf: 0.80, salience: 6 });
    const highSpecificity = fakeResult({ hypothesis: "b", combinedCf: 0.81, salience: 8 });

    // 0.81 vs 0.80 is within the tie epsilon -> salience must decide the order,
    // not insertion order or raw CF.
    const ranked = rankHypotheses([lowSpecificity, highSpecificity]);
    expect(ranked[0]!.hypothesis).toBe("b");
  });

  it("still respects a clear, non-tied confidence gap regardless of salience", () => {
    const strongButGeneric = fakeResult({ hypothesis: "a", combinedCf: 0.90, salience: 6 });
    const weakButSpecific = fakeResult({ hypothesis: "b", combinedCf: 0.40, salience: 9 });

    const ranked = rankHypotheses([weakButSpecific, strongButGeneric]);
    expect(ranked[0]!.hypothesis).toBe("a"); // confidence wins when the gap is real
  });

  it("order is deterministic and independent of input array order", () => {
    const x = fakeResult({ hypothesis: "x", combinedCf: 0.70, salience: 6 });
    const y = fakeResult({ hypothesis: "y", combinedCf: 0.705, salience: 9 });

    const a = rankHypotheses([x, y]).map((r) => r.hypothesis);
    const b = rankHypotheses([y, x]).map((r) => r.hypothesis);
    expect(a).toEqual(b);
  });
});
