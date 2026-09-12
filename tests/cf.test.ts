import { describe, it, expect } from "vitest";
import { combineCf, combineAllCf } from "../src/lib/cf";

describe("combineCf", () => {
  it("combines two confirming CFs upward, never exceeding 1", () => {
    const result = combineCf(0.6, 0.7);
    expect(result).toBeCloseTo(0.6 + 0.7 * (1 - 0.6), 6);
    expect(result).toBeLessThanOrEqual(1);
  });

  it("combines two disconfirming CFs downward, never below -1", () => {
    const result = combineCf(-0.6, -0.7);
    expect(result).toBeCloseTo(-0.6 + -0.7 * (1 + -0.6), 6);
    expect(result).toBeGreaterThanOrEqual(-1);
  });

  it("mixed-sign evidence partially cancels", () => {
    const result = combineCf(0.8, -0.5);
    expect(result).toBeCloseTo((0.8 - 0.5) / (1 - Math.min(0.8, 0.5)), 6);
    expect(result).toBeLessThan(0.8); // disconfirming evidence measurably reduces it
  });

  it("is commutative", () => {
    expect(combineCf(0.4, 0.9)).toBeCloseTo(combineCf(0.9, 0.4), 10);
  });

  it("combining with 0 (no evidence) is a no-op", () => {
    expect(combineCf(0.73, 0)).toBeCloseTo(0.73, 10);
  });
});

describe("combineAllCf", () => {
  it("folds a list of confirming CFs", () => {
    const result = combineAllCf([0.5, 0.5, 0.5]);
    expect(result).toBeCloseTo(combineCf(combineCf(combineCf(0, 0.5), 0.5), 0.5), 6);
  });

  it("returns 0 for an empty list", () => {
    expect(combineAllCf([])).toBe(0);
  });
});
