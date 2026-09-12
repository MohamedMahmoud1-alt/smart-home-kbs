import type { Symptom, FiredRule, Rule } from "./types";
import { confirmingRules, disconfirmingRules } from "./knowledgeBase";

/** A fact only counts as evidence if the engine is more than 50% sure of it.
 * This threshold is real and exercised: see the boundary test in
 * tests/engine.test.ts for a reading that lands exactly on it. */
const CF_THRESHOLD = 0.5;

function bestMatch(facts: Symptom[], type: string, value: string): Symptom | undefined {
  const matches = facts.filter((f) => f.type === type && f.value === value && f.cf > CF_THRESHOLD);
  if (matches.length === 0) return undefined;
  return matches.reduce((best, f) => (f.cf > best.cf ? f : best));
}

function parseCondition(condition: string): { type: string; value: string } {
  const parts = condition.split(":");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`Malformed rule condition "${condition}" — expected "type:value".`);
  }
  return { type: parts[0], value: parts[1] };
}

function evaluateConfirmingRule(rule: Rule, facts: Symptom[]): FiredRule | null {
  const matched: Symptom[] = [];
  for (const condition of rule.combo) {
    const { type, value } = parseCondition(condition);
    const fact = bestMatch(facts, type, value);
    if (!fact) return null; // one unmet condition -> rule does not fire
    matched.push(fact);
  }
  const evidenceCf = Math.min(...matched.map((f) => f.cf));
  const cf = rule.baseCf * evidenceCf;
  const evidence = matched.map((f) => `${f.type}=${f.value} (CF=${f.cf.toFixed(2)}, ${f.source})`).join(", ");

  return {
    ruleId: rule.id,
    cf,
    evidenceCf,
    evidence,
    diagnosis: rule.diagnosis,
    action: rule.action,
    category: rule.category,
    hypothesis: rule.hypothesis,
    likelihoodRatio: rule.likelihoodRatio,
  };
}

export interface Disconfirmation {
  ruleId: string;
  hypothesis: string;
  cf: number; // negative
  evidenceCf: number; // positive — how certain the disconfirming evidence itself is
  likelihoodRatio: number; // < 1
  evidence: string;
}

function evaluateDisconfirmingRule(rule: Rule, facts: Symptom[]): Disconfirmation[] {
  const matched: Symptom[] = [];
  for (const condition of rule.combo) {
    const { type, value } = parseCondition(condition);
    const fact = bestMatch(facts, type, value);
    if (!fact) return [];
    matched.push(fact);
  }
  const evidenceCf = Math.min(...matched.map((f) => f.cf));
  const magnitude = rule.baseCf * evidenceCf;
  const evidence = matched.map((f) => `${f.type}=${f.value} (CF=${f.cf.toFixed(2)}, ${f.source})`).join(", ");

  return (rule.disconfirms ?? []).map((hypothesis) => ({
    ruleId: rule.id,
    hypothesis,
    cf: -magnitude,
    evidenceCf,
    likelihoodRatio: rule.likelihoodRatio,
    evidence,
  }));
}

export interface EngineResult {
  firedRules: FiredRule[];
  disconfirmations: Disconfirmation[];
}

/** Runs every rule in the knowledge base against the given facts. This is
 * intentionally NOT "fire one rule and stop" — a diagnostic system should
 * surface every independently-supported hypothesis. Deciding what to do
 * about several simultaneous findings is consolidate.ts's job, not this
 * function's. */
export function runEngine(facts: Symptom[]): EngineResult {
  const firedRules: FiredRule[] = [];
  for (const rule of confirmingRules) {
    const result = evaluateConfirmingRule(rule, facts);
    if (result) firedRules.push(result);
  }

  const disconfirmations: Disconfirmation[] = [];
  for (const rule of disconfirmingRules) {
    disconfirmations.push(...evaluateDisconfirmingRule(rule, facts));
  }

  return { firedRules, disconfirmations };
}
