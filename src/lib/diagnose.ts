import type { DiagnoseInput, DiagnosisReportData, Symptom } from "./types";
import { booleanSymptomById, sensorSymptomById, getDevice } from "./deviceProfiles";
import { fuzzifySignal, fuzzifyTemperature } from "./fuzzy";
import { runEngine } from "./engine";
import { consolidate } from "./consolidate";

export function buildFacts(input: DiagnoseInput): Symptom[] {
  // Throws a clear error (via getDevice) if the device id is unknown, instead
  // of silently producing an empty/garbage report.
  getDevice(input.deviceId);

  const facts: Symptom[] = [];

  for (const [id, state] of Object.entries(input.booleans)) {
    if (!state.enabled) continue;
    const def = booleanSymptomById.get(id);
    if (!def) throw new Error(`Unknown boolean symptom id "${id}" in diagnose input.`);
    facts.push({ type: def.type, value: def.value, cf: state.cf, source: "user input" });
  }

  for (const [id, reading] of Object.entries(input.sensors)) {
    const def = sensorSymptomById.get(id);
    if (!def) throw new Error(`Unknown sensor symptom id "${id}" in diagnose input.`);

    const degrees =
      def.fuzzySet === "signal" ? fuzzifySignal(reading) : fuzzifyTemperature(reading);

    for (const [label, degree] of Object.entries(degrees)) {
      if (degree > 0) {
        facts.push({
          type: def.type,
          value: label,
          cf: degree,
          source: `fuzzified from ${reading}${def.unit}`,
        });
      }
    }
  }

  return facts;
}

export function diagnose(input: DiagnoseInput): DiagnosisReportData & { facts: Symptom[] } {
  const facts = buildFacts(input);
  const { firedRules, disconfirmations } = runEngine(facts);
  const report = consolidate(firedRules, disconfirmations);
  return { ...report, facts };
}
