import "server-only";
import { isIPv4 } from "node:net";
import type { DeviceSummary } from "@/lib/devices";

export type TuyaDeviceConfig = DeviceSummary & {
  ip: string;
  key: string;
  version: string;
  dps: number;
};

const supportedVersions = ["3.1", "3.2", "3.3", "3.4", "3.5"];

function parseDevice(entry: unknown): TuyaDeviceConfig | undefined {
  if (!entry || typeof entry !== "object") return;

  const { id, name, ip, key, version, dps = 1 } = entry as Record<string, unknown>;
  if (
    typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id) ||
    typeof name !== "string" || !name.trim() ||
    typeof ip !== "string" || !isIPv4(ip) ||
    typeof key !== "string" || Buffer.byteLength(key) !== 16 || key.length !== 16 ||
    typeof version !== "string" || !supportedVersions.includes(version) ||
    typeof dps !== "number" || !Number.isSafeInteger(dps) || dps < 1
  ) {
    return;
  }

  return { id, name: name.trim(), ip, key, version, dps };
}

export function loadTuyaConfig(): { devices: TuyaDeviceConfig[]; error?: string } {
  const value = process.env.TUYA_DEVICES?.trim();
  if (!value) return { devices: [] };

  let entries: unknown;
  try {
    entries = JSON.parse(value);
  } catch {
    return { devices: [], error: "TUYA_DEVICES deve conter um JSON válido." };
  }

  if (!Array.isArray(entries)) {
    return { devices: [], error: "TUYA_DEVICES deve conter uma lista de dispositivos." };
  }

  const devices: TuyaDeviceConfig[] = [];
  const ids = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const device = parseDevice(entry);
    if (!device) {
      return { devices: [], error: `Confira os campos do dispositivo ${index + 1} em TUYA_DEVICES.` };
    }
    if (ids.has(device.id)) {
      return { devices: [], error: `O dispositivo ${index + 1} em TUYA_DEVICES tem um ID repetido.` };
    }

    devices.push(device);
    ids.add(device.id);
  }

  return { devices };
}
