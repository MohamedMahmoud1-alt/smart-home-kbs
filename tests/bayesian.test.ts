import { describe, it, expect } from "vitest";
import { logOdds, oddsToProbability, bayesianPosterior } from "../src/lib/bayesian";

describe("logOdds / oddsToProbability", () => {
  it("are inverses of each other", () => {
    for (const p of [0.01, 0.1, 0.3, 0.5, 0.7, 0.9, 0.99]) {
      expect(oddsToProbability(logOdds(p))).toBeCloseTo(p, 8);
    }
  });

  it("logOdds(0.5) is exactly 0", () => {
    expect(logOdds(0.5)).toBeCloseTo(0, 10);
  });

  it("rejects probabilities outside the open interval (0, 1)", () => {
    expect(() => logOdds(0)).toThrow();
    expect(() => logOdds(1)).toThrow();
    expect(() => logOdds(-0.1)).toThrow();
    expect(() => logOdds(1.1)).toThrow();
  });
});

describe("bayesianPosterior", () => {
  it("with no evidence, returns exactly the prior", () => {
    expect(bayesianPosterior(0.12, [])).toBeCloseTo(0.12, 10);
  });

  it("matches a hand-computed posterior for one full-weight piece of evidence", () => {
    // prior 0.1, likelihood ratio 9, full-strength evidence (weight 1)
    const prior = 0.1;
    const lr = 9;
    const expectedLogOdds = logOdds(prior) + 1 * Math.log(lr);
    const expected = oddsToProbability(expectedLogOdds);
    expect(bayesianPosterior(prior, [{ weight: 1, likelihoodRatio: lr }])).toBeCloseTo(expected, 10);
  });

  it("strong confirming evidence increases probability well above the prior", () => {
    const posterior = bayesianPosterior(0.1, [{ weight: 1, likelihoodRatio: 19 }]);
    expect(posterior).toBeGreaterThan(0.5);
  });

  it("a likelihood ratio < 1 (disconfirming) decreases probability below the prior", () => {
    const withoutDisconfirm = bayesianPosterior(0.15, [{ weight: 1, likelihoodRatio: 9 }]);
    const withDisconfirm = bayesianPosterior(0.15, [
      { weight: 1, likelihoodRatio: 9 },
      { weight: 1, likelihoodRatio: 0.1 },
    ]);
    expect(withDisconfirm).toBeLessThan(withoutDisconfirm);
  });

  it("partial evidence weight (fuzzy CF < 1) dampens the update relative to full weight", () => {
    const fullWeight = bayesianPosterior(0.1, [{ weight: 1.0, likelihoodRatio: 9 }]);
    const halfWeight = bayesianPosterior(0.1, [{ weight: 0.5, likelihoodRatio: 9 }]);
    expect(halfWeight).toBeGreaterThan(0.1); // still moves the needle
    expect(halfWeight).toBeLessThan(fullWeight); // but less than full-strength evidence
  });

  it("weight 0 evidence has no effect at all", () => {
    const prior = 0.2;
    expect(bayesianPosterior(prior, [{ weight: 0, likelihoodRatio: 50 }])).toBeCloseTo(prior, 10);
  });

  it("multiple independent confirming pieces of evidence compound (log-odds add)", () => {
    const one = bayesianPosterior(0.1, [{ weight: 1, likelihoodRatio: 3 }]);
    const two = bayesianPosterior(0.1, [
      { weight: 1, likelihoodRatio: 3 },
      { weight: 1, likelihoodRatio: 3 },
    ]);
    expect(two).toBeGreaterThan(one);
  });

  it("rejects a prior of exactly 0 or 1", () => {
    expect(() => bayesianPosterior(0, [])).toThrow();
    expect(() => bayesianPosterior(1, [])).toThrow();
  });
});
