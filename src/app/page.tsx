"use client";

import { useMemo, useState } from "react";
import { deviceConfig, booleanSymptomById, sensorSymptomById } from "@/lib/deviceProfiles";
import type { DiagnoseInput, DiagnosisReportData } from "@/lib/types";
import { PRESETS } from "@/lib/presets";
import { BooleanSymptomRow } from "@/components/BooleanSymptomRow";
import { SensorSymptomRow } from "@/components/SensorSymptomRow";
import { DiagnosisReport } from "@/components/DiagnosisReport";

type BooleanState = Record<string, { enabled: boolean; cf: number }>;
type SensorState = Record<string, number>;

function defaultBooleans(deviceId: string): BooleanState {
  const device = deviceConfig.devices.find((d) => d.id === deviceId)!;
  const state: BooleanState = {};
  for (const id of device.booleanSymptoms) {
    const def = booleanSymptomById.get(id)!;
    state[id] = { enabled: false, cf: def.defaultCf };
  }
  return state;
}

function defaultSensors(deviceId: string): SensorState {
  const device = deviceConfig.devices.find((d) => d.id === deviceId)!;
  const state: SensorState = {};
  for (const id of device.sensorSymptoms) {
    const def = sensorSymptomById.get(id)!;
    state[id] = def.default;
  }
  return state;
}

export default function Page() {
  const firstDevice = deviceConfig.devices[0]!.id;
  const [deviceId, setDeviceId] = useState(firstDevice);
  const [booleans, setBooleans] = useState<BooleanState>(() => defaultBooleans(firstDevice));
  const [sensors, setSensors] = useState<SensorState>(() => defaultSensors(firstDevice));
  const [report, setReport] = useState<DiagnosisReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const device = useMemo(() => deviceConfig.devices.find((d) => d.id === deviceId)!, [deviceId]);

  function switchDevice(id: string) {
    setDeviceId(id);
    setBooleans(defaultBooleans(id));
    setSensors(defaultSensors(id));
    setReport(null);
    setError(null);
  }

  function applyPreset(presetId: string) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDeviceId(preset.input.deviceId);
    setBooleans({ ...defaultBooleans(preset.input.deviceId), ...preset.input.booleans });
    setSensors({ ...defaultSensors(preset.input.deviceId), ...preset.input.sensors });
    setReport(null);
    setError(null);
  }

  async function runDiagnosis() {
    setLoading(true);
    setError(null);
    const payload: DiagnoseInput = { deviceId, booleans, sensors };
    try {
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "The diagnosis request failed.");
        setReport(null);
      } else {
        setReport(data);
      }
    } catch {
      setError("Could not reach the diagnosis engine. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="mb-10 max-w-2xl">
        <p className="font-mono text-[11px] text-ink-soft">Smart Home Diagnostics · v3</p>
        <h1 className="mt-2 font-display text-[32px] leading-[1.15] text-ink sm:text-[38px]">
          Tell it what the device is doing. It reasons out loud.
        </h1>
        <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-ink-soft">
          A rule engine with fuzzy sensor readings and MYCIN-style certainty factors — every
          diagnosis below comes with the evidence and confidence that produced it.
        </p>
      </header>

      <div className="mb-8 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p.id)}
            title={p.note}
            className="border border-line bg-surface px-3 py-1.5 text-[12px] text-ink-soft transition-colors hover:border-copper hover:text-ink"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1fr]">
        <div className="border border-line bg-surface px-6 py-5">
          <h2 className="font-display text-lg text-ink">Worksheet</h2>

          <div className="mt-4">
            <label htmlFor="device" className="text-[11px] text-ink-soft">
              Device
            </label>
            <select
              id="device"
              value={deviceId}
              onChange={(e) => switchDevice(e.target.value)}
              className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[14px] text-ink"
            >
              {deviceConfig.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.icon} {d.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[12px] text-ink-soft">{device.description}</p>
          </div>

          {device.sensorSymptoms.length > 0 && (
            <div className="mt-5 border-t border-line pt-3">
              <div className="text-[11px] text-ink-soft">Sensor readings</div>
              <div className="divide-y divide-line">
                {device.sensorSymptoms.map((id) => {
                  const def = sensorSymptomById.get(id)!;
                  return (
                    <SensorSymptomRow
                      key={id}
                      def={def}
                      value={sensors[id] ?? def.default}
                      onChange={(v) => setSensors((s) => ({ ...s, [id]: v }))}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-line pt-3">
            <div className="text-[11px] text-ink-soft">Observed / reported symptoms</div>
            <div className="divide-y divide-line">
              {device.booleanSymptoms.map((id) => {
                const def = booleanSymptomById.get(id)!;
                const state = booleans[id] ?? { enabled: false, cf: def.defaultCf };
                return (
                  <BooleanSymptomRow
                    key={id}
                    def={def}
                    enabled={state.enabled}
                    cf={state.cf}
                    onToggle={(enabled) => setBooleans((b) => ({ ...b, [id]: { ...state, enabled } }))}
                    onCfChange={(cf) => setBooleans((b) => ({ ...b, [id]: { ...state, cf } }))}
                  />
                );
              })}
            </div>
          </div>

          <button
            onClick={runDiagnosis}
            disabled={loading}
            className="mt-6 w-full bg-copper px-4 py-2.5 text-[14px] font-medium text-surface transition-colors hover:bg-copper-dark disabled:opacity-50"
          >
            {loading ? "Running…" : "Run diagnosis"}
          </button>
          {error && <p className="mt-2 text-[12.5px] text-alert">{error}</p>}
        </div>

        <DiagnosisReport report={report} />
      </div>

      <footer className="mt-14 max-w-2xl border-t border-line pt-5 text-[12px] leading-relaxed text-ink-soft">
        Fuzzification + certainty-factor aggregation, not a full Mamdani/Sugeno inference pipeline.
        Knowledge base and device configuration live in editable JSON files, not in this code — see
        the README in this repository for the full write-up and honest limitations.
      </footer>
    </main>
  );
}
