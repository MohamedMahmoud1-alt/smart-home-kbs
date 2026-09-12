import deviceJson from "../../data/device-profiles.json";
import { DeviceConfigSchema, type DeviceConfig } from "./types";

function loadDeviceConfig(): DeviceConfig {
  const parsed = DeviceConfigSchema.safeParse(deviceJson);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`data/device-profiles.json failed validation:\n${details}`);
  }
  return parsed.data;
}

export const deviceConfig: DeviceConfig = loadDeviceConfig();

export const booleanSymptomById = new Map(deviceConfig.booleanSymptoms.map((s) => [s.id, s]));
export const sensorSymptomById = new Map(deviceConfig.sensorSymptoms.map((s) => [s.id, s]));

export function getDevice(id: string) {
  const device = deviceConfig.devices.find((d) => d.id === id);
  if (!device) throw new Error(`Unknown device id "${id}" — not present in data/device-profiles.json`);
  return device;
}
