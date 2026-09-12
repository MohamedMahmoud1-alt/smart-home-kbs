import type { DiagnoseInput } from "./types";

export interface Preset {
  id: string;
  label: string;
  note: string;
  input: DiagnoseInput;
}

export const PRESETS: Preset[] = [
  {
    id: "clear-weak-signal",
    label: "Clearly weak signal",
    note: "Straightforward case: disconnected + a reading well below the weak/fair boundary.",
    input: {
      deviceId: "smart_light",
      booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
      sensors: { signal: -90 },
    },
  },
  {
    id: "fuzzy-boundary",
    label: "Boundary reading (fuzzy edge case)",
    note: "−75 dBm sits exactly halfway between weak and fair — neither clears the 50% threshold, so nothing fires.",
    input: {
      deviceId: "smart_light",
      booleans: { connectivity_disconnected: { enabled: true, cf: 0.9 } },
      sensors: { signal: -75 },
    },
  },
  {
    id: "corroborating-evidence",
    label: "Two independent clues, same conclusion",
    note: "A sensor reading AND a separate user report both point to weak_signal — watch the combined confidence exceed either one alone.",
    input: {
      deviceId: "smart_light",
      booleans: {
        connectivity_disconnected: { enabled: true, cf: 0.9 },
        user_report_far_from_router: { enabled: true, cf: 0.7 },
      },
      sensors: { signal: -90 },
    },
  },
  {
    id: "disconfirmed",
    label: "Weak reading, but app says connected",
    note: "Conflicting evidence: the disconnect + signal reading fire, but the app's own status pulls the confidence back down.",
    input: {
      deviceId: "smart_light",
      booleans: {
        connectivity_disconnected: { enabled: true, cf: 0.9 },
        connectivity_connected: { enabled: true, cf: 0.7 },
      },
      sensors: { signal: -90 },
    },
  },
  {
    id: "sync-issue",
    label: "Strong signal, power on, still disconnected",
    note: "Rules out a range problem — the device just isn't syncing with the hub.",
    input: {
      deviceId: "smart_lock",
      booleans: {
        connectivity_disconnected: { enabled: true, cf: 0.9 },
        power_on: { enabled: true, cf: 1.0 },
      },
      sensors: { signal: -40 },
    },
  },
  {
    id: "unrelated-network-problems",
    label: "Two separate network problems at once",
    note: "Gateway offline AND congestion both fire — they share a category but are kept as two distinct findings, never blended into one confidence.",
    input: {
      deviceId: "multiple_devices",
      booleans: {
        gateway_offline: { enabled: true, cf: 0.9 },
        response_slow: { enabled: true, cf: 0.8 },
        devices_affected_multiple: { enabled: true, cf: 0.9 },
      },
      sensors: {},
    },
  },
  {
    id: "overheating",
    label: "Unresponsive + hot to the touch",
    note: "High temperature discriminates this from a plain firmware hang.",
    input: {
      deviceId: "smart_camera",
      booleans: { response_unresponsive: { enabled: true, cf: 0.85 } },
      sensors: { temperature: 80 },
    },
  },
  {
    id: "firmware-hang",
    label: "Unresponsive, but temperature normal",
    note: "Same symptom as overheating, different sensor reading — a different diagnosis.",
    input: {
      deviceId: "smart_camera",
      booleans: { response_unresponsive: { enabled: true, cf: 0.85 } },
      sensors: { temperature: 25 },
    },
  },
  {
    id: "battery-vs-dead",
    label: "Battery low (not yet dead)",
    note: "A lower-confidence, more common issue — compare its Bayesian probability (which accounts for how common battery issues are) against the MYCIN CF.",
    input: {
      deviceId: "smart_lock",
      booleans: { battery_low: { enabled: true, cf: 0.8 } },
      sensors: {},
    },
  },
  {
    id: "isp-vs-gateway",
    label: "ISP outage vs. gateway offline",
    note: "Two rules that look similar (\"nothing is online\") but are discriminated as separate root causes with different fixes.",
    input: {
      deviceId: "multiple_devices",
      booleans: { isp_outage: { enabled: true, cf: 0.9 } },
      sensors: {},
    },
  },
];
