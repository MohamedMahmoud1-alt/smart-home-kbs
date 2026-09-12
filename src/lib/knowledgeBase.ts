import kbJson from "../../data/knowledge-base.json";
import { KnowledgeBaseSchema, salienceOf, type Rule } from "./types";

function loadKnowledgeBase(): { rules: Rule[]; priors: Record<string, number> } {
  const parsed = KnowledgeBaseSchema.safeParse(kbJson);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`data/knowledge-base.json failed validation:\n${details}`);
  }
  return { rules: parsed.data.rules, priors: parsed.data.priors };
}

const loaded = loadKnowledgeBase();

export const knowledgeBase: Rule[] = loaded.rules;
/** Prior probability per hypothesis — used only by the Bayesian confidence
 * model (bayesian.ts), never by the MYCIN combination. */
export const priors: Record<string, number> = loaded.priors;

const byId = new Map(knowledgeBase.map((r) => [r.id, r]));

export function getRule(id: string): Rule {
  const rule = byId.get(id);
  if (!rule) throw new Error(`Unknown rule id "${id}" — not present in data/knowledge-base.json`);
  return rule;
}

export function priorOf(hypothesis: string): number {
  const p = priors[hypothesis];
  if (p === undefined) throw new Error(`No prior probability declared for hypothesis "${hypothesis}"`);
  return p;
}

export const confirmingRules = knowledgeBase.filter((r) => r.kind === "confirming");
export const disconfirmingRules = knowledgeBase.filter((r) => r.kind === "disconfirming");

export { salienceOf };

