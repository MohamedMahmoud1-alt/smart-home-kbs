import { describe, it, expect } from "vitest";
import { fuzzifySignal, fuzzifyTemperature, fuzzyPartition } from "../src/lib/fuzzy";

describe("fuzzyPartition", () => {
  it("sums to 1.0 across the whole domain", () => {
    for (let x = -120; x <= -10; x += 1) {
      const { low, mid, high } = fuzzyPartition(x, -85, -65, -45);
      expect(low + mid + high).toBeCloseTo(1.0, 6);
    }
  });

  it("rejects out-of-order breakpoints", () => {
    expect(() => fuzzyPartition(0, 10, 5, 20)).toThrow();
  });
});

describe("fuzzifySignal", () => {
  it("is fully 'weak' far below the low breakpoint", () => {
    expect(fuzzifySignal(-95)).toEqual({ weak: 1, fair: 0, strong: 0 });
  });

  it("is fully 'strong' far above the high breakpoint", () => {
    expect(fuzzifySignal(-35)).toEqual({ weak: 0, fair: 0, strong: 1 });
  });

  it("is exactly 50/50 weak/fair at the -75dBm crossover", () => {
    const m = fuzzifySignal(-75);
    expect(m.weak).toBeCloseTo(0.5, 4);
    expect(m.fair).toBeCloseTo(0.5, 4);
    expect(m.strong).toBe(0);
  });

  it("is exactly 50/50 fair/strong at the -55dBm crossover", () => {
    const m = fuzzifySignal(-55);
    expect(m.fair).toBeCloseTo(0.5, 4);
    expect(m.strong).toBeCloseTo(0.5, 4);
  });
});

describe("fuzzifyTemperature", () => {
  it("is fully 'normal' at 20C", () => {
    expect(fuzzifyTemperature(20)).toEqual({ normal: 1, warm: 0, high: 0 });
  });

  it("is fully 'high' at 90C", () => {
    expect(fuzzifyTemperature(90)).toEqual({ normal: 0, warm: 0, high: 1 });
  });

  it("peaks 'warm' at the midpoint (55C)", () => {
    const m = fuzzifyTemperature(55);
    expect(m.warm).toBe(1);
    expect(m.normal).toBe(0);
    expect(m.high).toBe(0);
  });
});
