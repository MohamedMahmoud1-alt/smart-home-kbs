/**
 * Bayesian (naive) confidence model.
 *
 * This exists because MYCIN-style certainty factors (cf.ts) are NOT a
 * probabilistically coherent framework — they don't obey Bayes' rule, and
 * "combining" two CFs isn't the same operation as updating a belief with
 * new evidence. Rather than just noting that as a limitation, this module
 * implements an actual grounded alternative: naive-Bayes log-odds updating.
 *
 * For a hypothesis H with prior probability p0:
 *
 *   priorLogOdds = ln(p0 / (1 - p0))
 *
 * Each piece of evidence e_i contributes a likelihood ratio
 * LR_i = P(e_i | H) / P(e_i | not H). Under the naive (conditional
 * independence) assumption, log-odds from independent evidence simply add:
 *
 *   posteriorLogOdds = priorLogOdds + sum_i( w_i * ln(LR_i) )
 *
 * where w_i is how certain we are the evidence itself is true (our fuzzy
 * membership degree / user-declared CF for that fact) — this is a linear
 * approximation to proper soft-evidence (Jeffrey) conditionalization, not a
 * full derivation of it. It's a standard, well-understood approximation
 * (the same idea behind weighted log-odds pooling in naive-Bayes
 * classifiers), not a claim of textbook-exact Bayesian inference — flagged
 * explicitly here so this module doesn't repeat the earlier overclaiming
 * mistake in a new form.
 *
 *   posteriorProbability = 1 / (1 + exp(-posteriorLogOdds))
 *
 * NAMING: the independence assumption is real and rarely exactly true in
 * practice (e.g. "weak signal reading" and "user thinks they're far from
 * the router" are correlated, not independent) — hence "naive". This is the
 * same simplification naive Bayes classifiers make everywhere; it is a
 * reasonable, well-known approximation, not a rigorous joint model.
 */

export interface EvidenceContribution {
  /** How certain the evidence itself is, in [0, 1] (fuzzy membership degree
   * or user-declared CF) — NOT the rule's own confidence. */
  weight: number;
  /** P(evidence | hypothesis) / P(evidence | not hypothesis). */
  likelihoodRatio: number;
}

export function logOdds(probability: number): number {
  if (probability <= 0 || probability >= 1) {
    throw new Error(`logOdds requires a probability strictly between 0 and 1 (got ${probability})`);
  }
  return Math.log(probability / (1 - probability));
}

export function oddsToProbability(logOddsValue: number): number {
  return 1 / (1 + Math.exp(-logOddsValue));
}

/**
 * Computes the naive-Bayes posterior probability for one hypothesis given
 * its prior and a list of independent evidence contributions (confirming
 * and/or disconfirming — disconfirming evidence is just a contribution with
 * likelihoodRatio < 1, no special-casing needed, unlike the MYCIN model's
 * separate negative-CF branch).
 */
export function bayesianPosterior(priorProbability: number, contributions: EvidenceContribution[]): number {
  let total = logOdds(priorProbability);
  for (const { weight, likelihoodRatio } of contributions) {
    total += weight * Math.log(likelihoodRatio);
  }
  return oddsToProbability(total);
}
