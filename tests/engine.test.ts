import { describe, it, expect } from "vitest";
import { diagnose } from "../src/lib/diagnose";
import type { DiagnoseInput } from "../src/lib/types";

function input(overrides: Partial<DiagnoseInput> & { deviceId: string }): DiagnoseInput {
  return { booleans: {}, sensors: {}, ...overrides };
}

function firedIds(report: ReturnType<typeof diagnose>): string[] {
  return report.firedRules.map((r) => r.ruleId).sort();
}

describe("weak signal", () => {
  it("fires RULE_WEAK_SIGNAL_SENSOR on a clearly weak reading", () => {
    const report = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -90 },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_WEAK_SIGNAL_SENSOR"]);
    expect(report.topRecommendation?.hypothesis).toBe("weak_signal");
  });

  it("boundary: -75dBm is the exact 50/50 weak/fair crossover -> NO rule fires", () => {
    const report = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -75 },
      })
    );
    expect(report.firedRules).toHaveLength(0);
    expect(report.noMatch).toBe(true);
  });

  it("fair-zone signal fires RULE_FAIR_SIGNAL (previously an uncovered gap)", () => {
    const report = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -72 },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_FAIR_SIGNAL"]);
  });
});

describe("RULE_SYNC_ISSUE (missing from the automated suite in the previous version)", () => {
  it("fires when disconnected + strong signal + power on all hold", () => {
    const report = diagnose(
      input({
        deviceId: "smart_lock",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          power_on: { enabled: true, cf: 1.0 },
        },
        sensors: { signal: -40 },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_SYNC_ISSUE"]);
    expect(report.topRecommendation?.hypothesis).toBe("sync_issue");
  });

  it("does NOT fire if power is off instead of on", () => {
    const report = diagnose(
      input({
        deviceId: "smart_lock",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          power_off: { enabled: true, cf: 1.0 },
        },
        sensors: { signal: -40 },
      })
    );
    expect(firedIds(report)).not.toContain("RULE_SYNC_ISSUE");
    expect(firedIds(report)).toContain("RULE_POWER_OFF");
  });
});

describe("corroborating evidence for the SAME hypothesis (the feature that was never actually exercised before)", () => {
  it("combines two independent rules for weak_signal into a higher confidence than either alone", () => {
    const sensorOnly = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -90 },
      })
    );
    const both = diagnose(
      input({
        deviceId: "smart_light",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          user_report_far_from_router: { enabled: true, cf: 0.7 },
        },
        sensors: { signal: -90 },
      })
    );

    expect(firedIds(both)).toEqual(["RULE_WEAK_SIGNAL_SENSOR", "RULE_WEAK_SIGNAL_USER_REPORT"]);
    const sensorOnlyCf = sensorOnly.topRecommendation!.combinedCf;
    const bothCf = both.topRecommendation!.combinedCf;
    expect(bothCf).toBeGreaterThan(sensorOnlyCf);
    expect(both.topRecommendation!.supportingRules.sort()).toEqual([
      "RULE_WEAK_SIGNAL_SENSOR",
      "RULE_WEAK_SIGNAL_USER_REPORT",
    ]);
  });
});

describe("disconfirming evidence", () => {
  it("app reporting 'connected' measurably lowers the weak_signal confidence", () => {
    const withoutDisconfirm = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -90 },
      })
    );
    const withDisconfirm = diagnose(
      input({
        deviceId: "smart_light",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          connectivity_connected: { enabled: true, cf: 0.7 },
        },
        sensors: { signal: -90 },
      })
    );

    const before = withoutDisconfirm.topRecommendation!.combinedCf;
    const after = withDisconfirm.hypotheses.find((h) => h.hypothesis === "weak_signal")!.combinedCf;
    expect(after).toBeLessThan(before);
    expect(withDisconfirm.hypotheses.find((h) => h.hypothesis === "weak_signal")!.disconfirmedBy).toEqual([
      "RULE_CONNECTIVITY_DISCONFIRM",
    ]);
  });

  it("is reachable from realistic UI input (both connectivity checkboxes are independent, not a single mutually-exclusive dropdown)", () => {
    // This is the fix for the v2 bug where the disconfirm rule existed in
    // code but could never actually be triggered through the widget: both
    // "disconnected" and "connected" can now be enabled at once, exactly as
    // the UI allows.
    const report = diagnose(
      input({
        deviceId: "smart_plug",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          connectivity_connected: { enabled: true, cf: 0.7 },
        },
        sensors: { signal: -90 },
      })
    );
    // Disconfirming firings surface as `disconfirmedBy` on the affected
    // hypothesis, not in `firedRules` (which is confirming-rule firings only).
    const weakSignal = report.hypotheses.find((h) => h.hypothesis === "weak_signal");
    expect(weakSignal?.disconfirmedBy).toContain("RULE_CONNECTIVITY_DISCONFIRM");
    // The trace itself must show the disconfirming rule fired, not just its
    // downstream effect on the combined CF.
    expect(report.disconfirmations.map((d) => d.ruleId)).toContain("RULE_CONNECTIVITY_DISCONFIRM");
  });
});

describe("category conflation fix: unrelated hypotheses in the same category stay separate", () => {
  it("gateway_offline and network_congestion are both 'network' category but are never merged into one number", () => {
    const report = diagnose(
      input({
        deviceId: "multiple_devices",
        booleans: {
          gateway_offline: { enabled: true, cf: 0.9 },
          response_slow: { enabled: true, cf: 0.8 },
          devices_affected_multiple: { enabled: true, cf: 0.9 },
        },
      })
    );

    const networkHypotheses = report.hypotheses.filter((h) => h.category === "network");
    expect(networkHypotheses.map((h) => h.hypothesis).sort()).toEqual([
      "gateway_offline",
      "network_congestion",
    ]);
    // Each keeps its own independent confidence rather than one blended number.
    const gateway = networkHypotheses.find((h) => h.hypothesis === "gateway_offline")!;
    const congestion = networkHypotheses.find((h) => h.hypothesis === "network_congestion")!;
    expect(gateway.combinedCf).not.toBeCloseTo(congestion.combinedCf, 2);
  });
});

describe("power / gateway / thermal / congestion", () => {
  it("power off", () => {
    const report = diagnose(input({ deviceId: "smart_plug", booleans: { power_off: { enabled: true, cf: 1.0 } } }));
    expect(firedIds(report)).toEqual(["RULE_POWER_OFF"]);
  });

  it("gateway offline", () => {
    const report = diagnose(input({ deviceId: "multiple_devices", booleans: { gateway_offline: { enabled: true, cf: 0.9 } } }));
    expect(firedIds(report)).toEqual(["RULE_GATEWAY_OFFLINE"]);
  });

  it("overheating vs. firmware hang are discriminated by temperature", () => {
    const overheating = diagnose(
      input({
        deviceId: "smart_camera",
        booleans: { response_unresponsive: { enabled: true, cf: 0.85 } },
        sensors: { temperature: 80 },
      })
    );
    expect(firedIds(overheating)).toEqual(["RULE_OVERHEATING"]);

    const firmwareHang = diagnose(
      input({
        deviceId: "smart_camera",
        booleans: { response_unresponsive: { enabled: true, cf: 0.85 } },
        sensors: { temperature: 25 },
      })
    );
    expect(firedIds(firmwareHang)).toEqual(["RULE_FIRMWARE_HANG"]);
  });

  it("congestion", () => {
    const report = diagnose(
      input({
        deviceId: "multiple_devices",
        booleans: {
          response_slow: { enabled: true, cf: 0.8 },
          devices_affected_multiple: { enabled: true, cf: 0.9 },
        },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_CONGESTION"]);
  });
});

describe("expanded knowledge base (battery / cloud / firmware / hub / ISP / account)", () => {
  it("battery low", () => {
    const report = diagnose(input({ deviceId: "smart_lock", booleans: { battery_low: { enabled: true, cf: 0.8 } } }));
    expect(firedIds(report)).toEqual(["RULE_BATTERY_LOW"]);
  });

  it("battery dead requires both critical level AND unresponsiveness", () => {
    const critOnly = diagnose(input({ deviceId: "smart_lock", booleans: { battery_critical: { enabled: true, cf: 0.9 } } }));
    expect(firedIds(critOnly)).toEqual([]);

    const fires = diagnose(
      input({
        deviceId: "smart_camera",
        booleans: {
          battery_critical: { enabled: true, cf: 0.9 },
          response_unresponsive: { enabled: true, cf: 0.85 },
        },
      })
    );
    expect(firedIds(fires)).toEqual(["RULE_BATTERY_DEAD"]);
  });

  it("cloud service outage", () => {
    const report = diagnose(input({ deviceId: "smart_plug", booleans: { cloud_outage: { enabled: true, cf: 0.85 } } }));
    expect(firedIds(report)).toEqual(["RULE_CLOUD_OUTAGE"]);
  });

  it("firmware update in progress explains unresponsiveness (distinct from overheating/firmware-hang)", () => {
    const report = diagnose(
      input({
        deviceId: "smart_camera",
        booleans: {
          response_unresponsive: { enabled: true, cf: 0.85 },
          firmware_updating: { enabled: true, cf: 0.75 },
        },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_FIRMWARE_UPDATE_STUCK"]);
  });

  it("interference is a SECOND independent path to fair_signal_intermittent, alongside the sensor reading", () => {
    const sensorOnly = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -72 },
      })
    );
    const both = diagnose(
      input({
        deviceId: "smart_light",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          interference_present: { enabled: true, cf: 0.6 },
        },
        sensors: { signal: -72 },
      })
    );
    expect(firedIds(both)).toEqual(["RULE_FAIR_SIGNAL", "RULE_WIFI_INTERFERENCE"]);
    const sensorOnlyResult = sensorOnly.hypotheses.find((h) => h.hypothesis === "fair_signal_intermittent")!;
    const bothResult = both.hypotheses.find((h) => h.hypothesis === "fair_signal_intermittent")!;
    expect(bothResult.combinedCf).toBeGreaterThan(sensorOnlyResult.combinedCf);
  });

  it("hub_overloaded and network_congestion can both fire from response:slow but are never merged", () => {
    const report = diagnose(
      input({
        deviceId: "multiple_devices",
        booleans: {
          response_slow: { enabled: true, cf: 0.8 },
          devices_affected_multiple: { enabled: true, cf: 0.9 },
          device_count_high: { enabled: true, cf: 0.7 },
        },
      })
    );
    const hyps = report.hypotheses.map((h) => h.hypothesis).sort();
    expect(hyps).toEqual(["hub_overloaded", "network_congestion"]);
  });

  it("isp_outage and gateway_offline are discriminated as different root causes", () => {
    const gateway = diagnose(input({ deviceId: "multiple_devices", booleans: { gateway_offline: { enabled: true, cf: 0.9 } } }));
    expect(firedIds(gateway)).toEqual(["RULE_GATEWAY_OFFLINE"]);

    const isp = diagnose(input({ deviceId: "multiple_devices", booleans: { isp_outage: { enabled: true, cf: 0.9 } } }));
    expect(firedIds(isp)).toEqual(["RULE_ISP_OUTAGE"]);
  });

  it("recent account/password change explains unresponsiveness", () => {
    const report = diagnose(
      input({
        deviceId: "smart_plug",
        booleans: {
          response_unresponsive: { enabled: true, cf: 0.85 },
          account_recent_change: { enabled: true, cf: 0.6 },
        },
      })
    );
    expect(firedIds(report)).toEqual(["RULE_ACCOUNT_AUTH_ISSUE"]);
  });
});

describe("Bayesian confidence is computed alongside the MYCIN one", () => {
  it("every hypothesis result carries a bayesianCf in [0, 1], independent of combinedCf", () => {
    const report = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -90 },
      })
    );
    const h = report.topRecommendation!;
    expect(h.bayesianCf).toBeGreaterThanOrEqual(0);
    expect(h.bayesianCf).toBeLessThanOrEqual(1);
    expect(h.bayesianCf).not.toBe(h.combinedCf); // genuinely a different computation
  });

  it("disconfirming evidence lowers bayesianCf too, independently of the MYCIN combinedCf", () => {
    const withoutDisconfirm = diagnose(
      input({
        deviceId: "smart_light",
        booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
        sensors: { signal: -90 },
      })
    );
    const withDisconfirm = diagnose(
      input({
        deviceId: "smart_light",
        booleans: {
          connectivity_disconnected: { enabled: true, cf: 0.9 },
          connectivity_connected: { enabled: true, cf: 0.7 },
        },
        sensors: { signal: -90 },
      })
    );
    const before = withoutDisconfirm.topRecommendation!.bayesianCf;
    const after = withDisconfirm.hypotheses.find((h) => h.hypothesis === "weak_signal")!.bayesianCf;
    expect(after).toBeLessThan(before);
  });
});

describe("input validation", () => {
  it("throws a clear error for an unknown device id", () => {
    expect(() => diagnose(input({ deviceId: "toaster_3000" }))).toThrow(/Unknown device id "toaster_3000"/);
  });

  it("throws a clear error for an unknown boolean symptom id", () => {
    expect(() =>
      diagnose(input({ deviceId: "smart_light", booleans: { not_a_real_symptom: { enabled: true, cf: 0.9 } } }))
    ).toThrow(/Unknown boolean symptom id "not_a_real_symptom"/);
  });
});
