import { z } from "zod";

/**
 * A single observed fact fed into the engine. `cf` (certainty factor) is a
 * degree of belief in [0, 1] — for fuzzified sensor readings this IS the
 * membership degree; for user-declared symptoms it's how sure the user is.
 */
export interface Symptom {
  type: string;
  value: string;
  cf: number;
  /** Human-readable note on where this fact came from — shown in the trace. */
  source: string;
}

// ---------------------------------------------------------------------------
// Knowledge base schema (data/knowledge-base.json)
// ---------------------------------------------------------------------------

const conditionPattern = /^[a-z_]+:[a-z_]+$/;

export const RuleSchema = z
  .object({
    id: z.string().min(1),
    /**
     * The root-cause identifier this rule provides evidence for. Rules that
     * share a hypothesis are treated as MULTIPLE INDEPENDENT PATHS TO THE
     * SAME CONCLUSION and their certainty factors are combined with the
     * MYCIN formula. Rules with DIFFERENT hypotheses are never merged, even
     * if they share a display `category` — merging unrelated conclusions
     * into one confidence number was a real bug in the previous version.
     */
    hypothesis: z.string().min(1).nullable(),
    category: z.string().min(1),
    kind: z.enum(["confirming", "disconfirming"]),
    combo: z.array(z.string().regex(conditionPattern)).min(1),
    diagnosis: z.string().min(1),
    action: z.string().min(1),
    baseCf: z.number().min(0).max(1),
    /**
     * Likelihood ratio P(evidence | hypothesis true) / P(evidence | hypothesis
     * false), used by the separate Bayesian (naive) confidence model in
     * bayesian.ts. Must be > 0; disconfirming rules use a ratio < 1 (evidence
     * less likely under the hypothesis) rather than a special negative case.
     */
    likelihoodRatio: z.number().gt(0),
    evidenceLabel: z.string().min(1),
    disconfirms: z.array(z.string()).optional(),
  })
  .refine((r) => (r.kind === "disconfirming" ? !!r.disconfirms?.length : r.hypothesis !== null), {
    message: "A confirming rule must declare a hypothesis; a disconfirming rule must declare `disconfirms`.",
  });

export const KnowledgeBaseSchema = z
  .object({
    $schema: z.string().optional(),
    /** Prior probability of each hypothesis being true before any evidence —
     * used only by the Bayesian confidence model, never by the MYCIN one. */
    priors: z.record(z.string(), z.number().gt(0).lt(1)),
    rules: z.array(RuleSchema).min(1),
  })
  .superRefine((kb, ctx) => {
    const hypothesesWithRules = new Set(
      kb.rules.filter((r) => r.kind === "confirming").map((r) => r.hypothesis)
    );
    for (const h of hypothesesWithRules) {
      if (h && !(h in kb.priors)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Hypothesis "${h}" has confirming rules but no entry in "priors" — the Bayesian model needs a prior for every hypothesis.`,
        });
      }
    }
    for (const h of Object.keys(kb.priors)) {
      if (!hypothesesWithRules.has(h)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `"priors" declares a prior for "${h}", but no confirming rule targets that hypothesis. Remove it or add the rule.`,
        });
      }
    }
  });

export type Rule = z.infer<typeof RuleSchema>;
export type KnowledgeBase = z.infer<typeof KnowledgeBaseSchema>;

/** Salience = specificity: rules that require more evidence are considered
 * more specific. Used only to break genuine near-ties when ranking results —
 * see consolidate.ts. It intentionally never overrides a clear CF difference. */
export function salienceOf(rule: Rule): number {
  return 5 + rule.combo.length;
}

// ---------------------------------------------------------------------------
// Device / UI configuration schema (data/device-profiles.json)
// ---------------------------------------------------------------------------

export const BooleanSymptomDefSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  value: z.string().min(1),
  label: z.string().min(1),
  defaultCf: z.number().min(0).max(1),
});

export const SensorSymptomDefSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  label: z.string().min(1),
  unit: z.string().min(1),
  min: z.number(),
  max: z.number(),
  default: z.number(),
  fuzzySet: z.enum(["signal", "temperature"]),
});

export const DeviceProfileSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  icon: z.string().min(1),
  description: z.string().min(1),
  booleanSymptoms: z.array(z.string()),
  sensorSymptoms: z.array(z.string()),
});

export const DeviceConfigSchema = z
  .object({
    devices: z.array(DeviceProfileSchema).min(1),
    booleanSymptoms: z.array(BooleanSymptomDefSchema).min(1),
    sensorSymptoms: z.array(SensorSymptomDefSchema),
  })
  .superRefine((config, ctx) => {
    // Cross-reference validation: every symptom id a device points at must
    // actually exist. This replaces the silent KeyError-style crash from
    // the previous version with a clear, actionable error at load time.
    const boolIds = new Set(config.booleanSymptoms.map((s) => s.id));
    const sensorIds = new Set(config.sensorSymptoms.map((s) => s.id));

    for (const device of config.devices) {
      for (const id of device.booleanSymptoms) {
        if (!boolIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Device "${device.id}" references unknown boolean symptom "${id}". ` +
              `Add it to booleanSymptoms in device-profiles.json, or fix the typo.`,
          });
        }
      }
      for (const id of device.sensorSymptoms) {
        if (!sensorIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Device "${device.id}" references unknown sensor symptom "${id}". ` +
              `Add it to sensorSymptoms in device-profiles.json, or fix the typo.`,
          });
        }
      }
    }
  });

export type BooleanSymptomDef = z.infer<typeof BooleanSymptomDefSchema>;
export type SensorSymptomDef = z.infer<typeof SensorSymptomDefSchema>;
export type DeviceProfile = z.infer<typeof DeviceProfileSchema>;
export type DeviceConfig = z.infer<typeof DeviceConfigSchema>;

// ---------------------------------------------------------------------------
// Engine result types
// ---------------------------------------------------------------------------

export interface FiredRule {
  ruleId: string;
  cf: number;
  /** Fuzzy-AND across the rule's own conditions, before multiplying by
   * baseCf — i.e. how certain the underlying evidence itself is. Used as the
   * weight in the Bayesian model's soft-evidence update (see bayesian.ts). */
  evidenceCf: number;
  evidence: string;
  diagnosis: string;
  action: string;
  category: string;
  hypothesis: string | null;
  likelihoodRatio: number;
}

export interface HypothesisResult {
  hypothesis: string;
  category: string;
  combinedCf: number;
  /** Naive-Bayes log-odds posterior probability for the same hypothesis,
   * computed independently from the MYCIN combinedCf above — see
   * src/lib/bayesian.ts. Shown side-by-side for comparison; ranking still
   * uses combinedCf (see consolidate.ts for why). */
  bayesianCf: number;
  /** Rule with the highest individual CF that fired for this hypothesis
   * (ties broken by salience/specificity). */
  primaryRuleId: string;
  /** Specificity of the primary rule — 5 + number of matched conditions.
   * Only ever used to break a near-tie in ranking; see rankHypotheses(). */
  salience: number;
  diagnosis: string;
  action: string;
  supportingRules: string[];
  disconfirmedBy: string[];
}

export const DiagnoseInputSchema = z.object({
  deviceId: z.string().min(1),
  booleans: z.record(z.string(), z.object({ enabled: z.boolean(), cf: z.number().min(0).max(1) })),
  sensors: z.record(z.string(), z.number()),
});

export type DiagnoseInput = z.infer<typeof DiagnoseInputSchema>;

export interface DisconfirmationSummary {
  ruleId: string;
  hypothesis: string;
  cf: number;
  evidence: string;
}

export interface DiagnosisReportData {
  firedRules: FiredRule[];
  /** Disconfirming rule firings, surfaced separately from `firedRules` so the
   * trace can show them as what they are — evidence AGAINST a hypothesis,
   * not a diagnosis of their own. */
  disconfirmations: DisconfirmationSummary[];
  hypotheses: HypothesisResult[];
  topRecommendation: HypothesisResult | null;
  noMatch: boolean;
}
