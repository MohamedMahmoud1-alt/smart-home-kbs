import type { FiredRule, HypothesisResult, DiagnosisReportData } from "./types";
import type { Disconfirmation } from "./engine";
import { combineAllCf, combineCf } from "./cf";
import { bayesianPosterior } from "./bayesian";
import { getRule, salienceOf, priorOf } from "./knowledgeBase";

/**
 * Confidences within this margin of each other are treated as a genuine tie
 * for ranking purposes, broken by rule specificity (salience) instead of an
 * arbitrary array/object-insertion order. This is the mechanism that gives
 * salience an actual, testable effect on the output — see
 * tests/consolidate.test.ts for a synthetic tie and a real KB-derived one.
 */
const TIE_EPSILON = 0.03;

/**
 * Ranking still uses the MYCIN `combinedCf`, not `bayesianCf`, even though
 * bayesianCf is the more principled number. That's deliberate, not an
 * oversight: the tie-break epsilon above and its tests were built and
 * validated against the MYCIN scale; switching the ranking metric without
 * re-deriving and re-testing an epsilon for the Bayesian (probability)
 * scale would silently invalidate that validation. `bayesianCf` is exposed
 * on every result for direct comparison — changing which number drives
 * ranking is a real design decision that deserves its own follow-up, not a
 * one-line swap made in passing.
 */
export function rankHypotheses(results: HypothesisResult[]): HypothesisResult[] {
  return [...results].sort((a, b) => {
    if (Math.abs(a.combinedCf - b.combinedCf) > TIE_EPSILON) {
      return b.combinedCf - a.combinedCf;
    }
    return b.salience - a.salience;
  });
}

/**
 * Groups fired rules STRICTLY by `hypothesis` (the root cause), never by the
 * looser display `category`. Two rules in the same category but different
 * hypotheses (e.g. a gateway outage and unrelated network congestion, both
 * "category: network") are always kept as separate findings — merging them
 * into one confidence number was a real correctness bug in the previous
 * version, not just a cosmetic one.
 */
export function consolidate(firedRules: FiredRule[], disconfirmations: Disconfirmation[]): DiagnosisReportData {
  const byHypothesis = new Map<string, FiredRule[]>();
  for (const fr of firedRules) {
    if (!fr.hypothesis) continue; // confirming rules always have a hypothesis
    const list = byHypothesis.get(fr.hypothesis) ?? [];
    list.push(fr);
    byHypothesis.set(fr.hypothesis, list);
  }

  const disconfirmByHypothesis = new Map<string, Disconfirmation[]>();
  for (const d of disconfirmations) {
    const list = disconfirmByHypothesis.get(d.hypothesis) ?? [];
    list.push(d);
    disconfirmByHypothesis.set(d.hypothesis, list);
  }

  const results: HypothesisResult[] = [];
  for (const [hypothesis, rules] of byHypothesis) {
    let combinedCf = combineAllCf(rules.map((r) => r.cf));
    const disconfirmedBy: string[] = [];
    const bayesianDisconfirms = disconfirmByHypothesis.get(hypothesis) ?? [];
    for (const d of bayesianDisconfirms) {
      combinedCf = combineCf(combinedCf, d.cf);
      disconfirmedBy.push(d.ruleId);
    }

    // Independent, principled second opinion (see bayesian.ts) — computed
    // from the SAME evidence, but combined with proper log-odds updating
    // instead of the MYCIN formula, so the two can be compared directly.
    const bayesianCf = bayesianPosterior(priorOf(hypothesis), [
      ...rules.map((r) => ({ weight: r.evidenceCf, likelihoodRatio: r.likelihoodRatio })),
      ...bayesianDisconfirms.map((d) => ({ weight: d.evidenceCf, likelihoodRatio: d.likelihoodRatio })),
    ]);

    const primary = rules.reduce((best, r) => {
      if (r.cf > best.cf) return r;
      if (r.cf === best.cf && salienceOf(getRule(r.ruleId)) > salienceOf(getRule(best.ruleId))) return r;
      return best;
    });

    results.push({
      hypothesis,
      category: primary.category,
      combinedCf,
      bayesianCf,
      primaryRuleId: primary.ruleId,
      salience: salienceOf(getRule(primary.ruleId)),
      diagnosis: primary.diagnosis,
      action: primary.action,
      supportingRules: rules.map((r) => r.ruleId),
      disconfirmedBy,
    });
  }

  const ranked = rankHypotheses(results);

  return {
    firedRules,
    disconfirmations: disconfirmations.map((d) => ({
      ruleId: d.ruleId,
      hypothesis: d.hypothesis,
      cf: d.cf,
      evidence: d.evidence,
    })),
    hypotheses: ranked,
    topRecommendation: ranked[0] ?? null,
    noMatch: ranked.length === 0,
  };
}
