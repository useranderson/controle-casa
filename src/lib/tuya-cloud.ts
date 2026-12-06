import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { isDeviceId, projectFingerprint, type TuyaProjectConfig } from "@/lib/tuya-config";

type CloudResult<T> = { success?: boolean; code?: number; result?: T };
type CloudDevice = { id?: unknown; name?: string; customName?: string; isOnline?: boolean };
type CloudFunction = { code?: string; type?: string };
type CloudStatus = { code?: string; value?: unknown };
type Token = { value: string; refreshAt: number };
type TokenCache = { fingerprint: string; token?: Token; pending?: Promise<Token> };

export type ProjectDevice = { id: string; name: string; online?: boolean };

const server = globalThis as typeof globalThis & { tuyaTokenCache?: TokenCache };
const pageSize = 20;
const powerCodes = ["switch", "switch_led", "switch_1", "power", "power_switch"];

export class TuyaCloudError extends Error {
  constructor(readonly code?: number) {
    super("Tuya Cloud request failed");
  }
}

async function signedRequest<T>(
  project: TuyaProjectConfig,
  path: string,
  options: { token?: string; body?: object; signal: AbortSignal },
): Promise<T> {
  const url = new URL(path, project.endpoint);
  url.searchParams.sort();
  const { token = "", body, signal } = options;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const method = payload === undefined ? "GET" : "POST";
  const hash = createHash("sha256").update(payload ?? "").digest("hex");
  const timestamp = Date.now().toString();
  const nonce = randomUUID();
  const signature = createHmac("sha256", project.clientSecret)
    .update(`${project.clientId}${token}${timestamp}${nonce}${method}\n${hash}\n\n${url.pathname}${url.search}`)
    .digest("hex").toUpperCase();

  const response = await fetch(url, {
    method,
    headers: {
      client_id: project.clientId,
      sign: signature,
      sign_method: "HMAC-SHA256",
      t: timestamp,
      nonce,
      ...(token ? { access_token: token } : {}),
      ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: payload,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  const data: CloudResult<T> = await response.json();
  if (!response.ok || data?.success !== true || data.result == null) {
    throw new TuyaCloudError(typeof data?.code === "number" ? data.code : undefined);
  }
  return data.result;
}

function getToken(project: TuyaProjectConfig, rejectedToken?: string): Promise<Token> {
  const fingerprint = projectFingerprint(project);
  if (server.tuyaTokenCache?.fingerprint !== fingerprint) server.tuyaTokenCache = { fingerprint };
  const cache = server.tuyaTokenCache;
  if (rejectedToken && cache.token?.value === rejectedToken) cache.token = undefined;
  if (cache.token && cache.token.refreshAt > Date.now()) return Promise.resolve(cache.token);

  cache.pending ??= signedRequest<{ access_token?: unknown; expire_time?: unknown }>(
    project, "/v1.0/token?grant_type=1", { signal: AbortSignal.timeout(8_000) },
  ).then(({ access_token: value, expire_time: seconds }) => {
    if (typeof value !== "string" || !value || typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
      throw new TuyaCloudError();
    }
    const token = { value, refreshAt: Date.now() + Math.max(0, seconds - 30) * 1_000 };
    cache.token = token;
    return token;
  }).finally(() => { cache.pending = undefined; });

  return cache.pending;
}

async function request<T>(project: TuyaProjectConfig, path: string, signal: AbortSignal, body?: object): Promise<T> {
  const { value: token } = await getToken(project);
  try {
    return await signedRequest<T>(project, path, { token, signal, body });
  } catch (error) {
    if (!(error instanceof TuyaCloudError) || ![1010, 1011, 1012].includes(error.code ?? 0)) throw error;
    const { value: renewedToken } = await getToken(project, token);
    return signedRequest<T>(project, path, { token: renewedToken, signal, body });
  }
}

export async function listProjectDevices(project: TuyaProjectConfig): Promise<ProjectDevice[]> {
  const signal = AbortSignal.timeout(90_000);
  const devices = new Map<string, ProjectDevice>();
  const cursors = new Set<string>();
  let cursor: string | undefined;

  do {
    const params = new URLSearchParams({ page_size: String(pageSize) });
    if (cursor) params.set("last_id", cursor);
    const page = await request<CloudDevice[]>(project, `/v2.0/cloud/thing/device?${params}`, signal);
    if (!Array.isArray(page)) throw new TuyaCloudError();

    for (const device of page) {
      if (!isDeviceId(device?.id)) continue;
      const name = [device.customName, device.name].find((label) => typeof label === "string" && label.trim());
      devices.set(device.id, { id: device.id, name: name?.trim() || device.id, online: device.isOnline });
    }

    if (page.length < pageSize) break;
    const next = page.at(-1)?.id;
    if (!isDeviceId(next) || cursors.has(next)) throw new TuyaCloudError();
    cursors.add(next);
    cursor = next;
  } while (cursor);

  return [...devices.values()];
}

export async function findPowerFunction(project: TuyaProjectConfig, id: string): Promise<string | undefined> {
  const path = `/v1.0/iot-03/devices/${encodeURIComponent(id)}/functions`;
  const { functions } = await request<{ functions?: CloudFunction[] }>(project, path, AbortSignal.timeout(10_000));
  if (!Array.isArray(functions)) throw new TuyaCloudError();

  return powerCodes.find((code) => functions.some((fn) => fn?.code === code && fn.type?.toLowerCase() === "boolean"));
}

export async function readCloudPower(project: TuyaProjectConfig, id: string, code: string, desiredPower?: boolean) {
  const path = `/v1.0/iot-03/devices/${encodeURIComponent(id)}`;
  const signal = AbortSignal.timeout(15_000);
  const write = desiredPower !== undefined;
  if (write) {
    const accepted = await request<boolean>(project, `${path}/commands`, signal, {
      commands: [{ code, value: desiredPower }],
    });
    if (accepted !== true) throw new TuyaCloudError();
  }

  let lastReported: boolean | undefined;
  for (const waitMs of write ? [0, 400, 800, 1200] : [0]) {
    if (waitMs) await delay(waitMs, undefined, { signal });
    const status = await request<CloudStatus[]>(project, `${path}/status`, signal);
    const value = Array.isArray(status) ? status.find((entry) => entry?.code === code)?.value : undefined;
    if (typeof value === "boolean") {
      if (!write || value === desiredPower) return value;
      lastReported = value;
    }
  }

  if (typeof lastReported === "boolean") return lastReported;
  throw new TuyaCloudError();
}
