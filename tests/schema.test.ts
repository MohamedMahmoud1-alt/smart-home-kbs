import { describe, it, expect } from "vitest";
import { KnowledgeBaseSchema, DeviceConfigSchema } from "../src/lib/types";

describe("KnowledgeBaseSchema", () => {
  it("rejects a confirming rule with no hypothesis", () => {
    const bad = {
      rules: [
        {
          id: "RULE_X",
          hypothesis: null,
          category: "power",
          kind: "confirming",
          combo: ["power:off"],
          diagnosis: "d",
          action: "a",
          baseCf: 0.9,
          evidenceLabel: "e",
        },
      ],
    };
    expect(KnowledgeBaseSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a malformed condition string", () => {
    const bad = {
      rules: [
        {
          id: "RULE_X",
          hypothesis: "h",
          category: "power",
          kind: "confirming",
          combo: ["power-off"], // missing the ':'
          diagnosis: "d",
          action: "a",
          baseCf: 0.9,
          evidenceLabel: "e",
        },
      ],
    };
    expect(KnowledgeBaseSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects baseCf outside [0, 1]", () => {
    const bad = {
      rules: [
        {
          id: "RULE_X",
          hypothesis: "h",
          category: "power",
          kind: "confirming",
          combo: ["power:off"],
          diagnosis: "d",
          action: "a",
          baseCf: 1.5,
          evidenceLabel: "e",
        },
      ],
    };
    expect(KnowledgeBaseSchema.safeParse(bad).success).toBe(false);
  });
});

describe("DeviceConfigSchema", () => {
  it("rejects a device referencing an unknown boolean symptom", () => {
    const bad = {
      devices: [
        {
          id: "d1",
          label: "D1",
          icon: "x",
          description: "desc",
          booleanSymptoms: ["does_not_exist"],
          sensorSymptoms: [],
        },
      ],
      booleanSymptoms: [{ id: "power_off", type: "power", value: "off", label: "l", defaultCf: 0.9 }],
      sensorSymptoms: [],
    };
    const result = DeviceConfigSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]!.message).toMatch(/unknown boolean symptom "does_not_exist"/);
    }
  });
});
