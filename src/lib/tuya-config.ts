import "server-only";
import { createHash } from "node:crypto";
import { isIPv4 } from "node:net";
import type { DeviceSummary } from "@/lib/devices";

export type TuyaDeviceConfig = Pick<DeviceSummary, "id" | "name"> & {
  ip: string;
  key: string;
  version: string;
  dps: number;
};

const supportedVersions = ["3.1", "3.2", "3.3", "3.4", "3.5"];

const projectEndpoints = new Map([
  ["us", "https://openapi.tuyaus.com"],
  ["us-east", "https://openapi-ueaz.tuyaus.com"],
  ["eu", "https://openapi.tuyaeu.com"],
  ["eu-west", "https://openapi-weaz.tuyaeu.com"],
  ["cn", "https://openapi.tuyacn.com"],
  ["in", "https://openapi.tuyain.com"],
  ["sg", "https://openapi-sg.iotbing.com"],
]);

export type TuyaProjectConfig = {
  clientId: string;
  clientSecret: string;
  endpoint: string;
};

export function projectFingerprint(project: TuyaProjectConfig): string {
  return createHash("sha256").update(JSON.stringify(project)).digest("hex");
}

export function loadTuyaProject(): { project?: TuyaProjectConfig; error?: string } {
  const clientId = process.env.TUYA_CLIENT_ID?.trim();
  const clientSecret = process.env.TUYA_CLIENT_SECRET?.trim();
  const region = process.env.TUYA_REGION?.trim().toLowerCase();
  if (!clientId && !clientSecret && !region) return {};

  const endpoint = region && projectEndpoints.get(region);
  if (!clientId || !clientSecret || !endpoint) {
    return { error: "Confira o Client ID, o Client Secret e a região do projeto em .env.local." };
  }

  return { project: { clientId, clientSecret, endpoint } };
}

export function isDeviceId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]+$/.test(value);
}

export function isLocalKey(value: unknown): value is string {
  return typeof value === "string" && value.length === 16 && Buffer.byteLength(value) === 16;
}

export function isProtocolVersion(value: unknown): value is string {
  return typeof value === "string" && supportedVersions.includes(value);
}

function parseDevice(entry: unknown): TuyaDeviceConfig | undefined {
  if (!entry || typeof entry !== "object") return;

  const { id, name, ip, key, version, dps = 1 } = entry as Record<string, unknown>;
  if (
    !isDeviceId(id) ||
    typeof name !== "string" || !name.trim() ||
    typeof ip !== "string" || !isIPv4(ip) ||
    !isLocalKey(key) ||
    !isProtocolVersion(version) ||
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
