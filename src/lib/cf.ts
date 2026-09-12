/**
 * Classical MYCIN certainty-factor combination formula, valid for
 * CF in [-1, 1]. Used to merge INDEPENDENT pieces of evidence that support
 * (or oppose) the exact same hypothesis.
 *
 *   both confirming (>=0)     : cf1 + cf2*(1 - cf1)
 *   both disconfirming (<=0)  : cf1 + cf2*(1 + cf1)
 *   mixed signs                : (cf1 + cf2) / (1 - min(|cf1|, |cf2|))
 */
export function combineCf(cf1: number, cf2: number): number {
  if (cf1 >= 0 && cf2 >= 0) {
    return cf1 + cf2 * (1 - cf1);
  }
  if (cf1 <= 0 && cf2 <= 0) {
    return cf1 + cf2 * (1 + cf1);
  }
  const denom = 1 - Math.min(Math.abs(cf1), Math.abs(cf2));
  return denom === 0 ? 0 : (cf1 + cf2) / denom;
}

/** Fold combineCf across a list of CFs, starting from 0 (no evidence). */
export function combineAllCf(cfs: number[]): number {
  return cfs.reduce((acc, cf) => combineCf(acc, cf), 0);
}
