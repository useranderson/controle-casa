import "server-only";
import type { DeviceCatalog, DeviceSummary } from "@/lib/devices";
import { findPowerFunction, listProjectDevices, TuyaCloudError, type ProjectDevice } from "@/lib/tuya-cloud";
import { loadTuyaConfig, loadTuyaProject, projectFingerprint, type TuyaDeviceConfig, type TuyaProjectConfig } from "@/lib/tuya-config";

type ImportedDevice = { summary: DeviceSummary; powerCode?: string };
type ProjectCatalog = { devices: ImportedDevice[]; error?: string };
type ProjectCache = { fingerprint: string; last?: ProjectCatalog; loadedAt?: number; pending?: Promise<ProjectCatalog> };
type DeviceTarget = { kind: "cloud"; project: TuyaProjectConfig; powerCode: string } | { kind: "local"; config: TuyaDeviceConfig };

// The catalog route and the command route can run in different Next.js bundles.
const server = globalThis as typeof globalThis & { tuyaProjectCache?: ProjectCache };
const catalogFreshForMs = 60_000;

function getProjectCache(project: TuyaProjectConfig) {
  const fingerprint = projectFingerprint(project);
  if (server.tuyaProjectCache?.fingerprint !== fingerprint) {
    server.tuyaProjectCache = { fingerprint };
  }
  return server.tuyaProjectCache;
}

async function importProject(project: TuyaProjectConfig): Promise<ProjectCatalog> {
  const devices = await listProjectDevices(project);

  async function prepareDevice({ id, name, online }: ProjectDevice): Promise<ImportedDevice> {
    const unavailable = (issue: string) => ({ summary: { id, name, issue } });
    if (online === false) return unavailable("Aparelho offline na Tuya Cloud.");

    try {
      const powerCode = await findPowerFunction(project, id);
      if (powerCode === undefined) return unavailable("Liga/desliga indisponível pela Tuya Cloud.");
      return { summary: { id, name }, powerCode };
    } catch {
      return unavailable("Não foi possível consultar as funções do aparelho.");
    }
  }

  const imported: ImportedDevice[] = [];
  for (let index = 0; index < devices.length; index += 4) {
    imported.push(...await Promise.all(devices.slice(index, index + 4).map(prepareDevice)));
  }
  return { devices: imported };
}

async function refreshProject(project: TuyaProjectConfig, cache: ProjectCache): Promise<ProjectCatalog> {
  try {
    const catalog = await importProject(project);
    cache.last = catalog;
    cache.loadedAt = Date.now();
    return catalog;
  } catch (failure) {
    const code = failure instanceof TuyaCloudError && failure.code ? ` (código ${failure.code})` : "";
    return {
      devices: cache.last?.devices ?? [],
      error: `Não foi possível consultar o projeto Tuya${code}. Confira as credenciais, a região e o acesso ao IoT Core.`,
    };
  } finally {
    cache.pending = undefined;
  }
}

export async function loadDeviceCatalog(forceRefresh: boolean): Promise<DeviceCatalog> {
  const local = loadTuyaConfig();
  const { project, error: projectError } = loadTuyaProject();
  const devices = new Map<string, DeviceSummary>();
  let error = projectError ?? local.error;

  if (project) {
    const cache = getProjectCache(project);
    const catalog = cache.last && !forceRefresh && Date.now() - (cache.loadedAt ?? 0) < catalogFreshForMs
      ? cache.last
      : await (cache.pending ??= refreshProject(project, cache));
    for (const { summary } of catalog.devices) devices.set(summary.id, summary);
    error = catalog.error ?? error;
  }

  for (const { id, name } of local.devices) {
    if (!devices.has(id)) devices.set(id, { id, name });
  }
  return { devices: [...devices.values()], error };
}

export function lookupDevice(id: string): { target?: DeviceTarget; issue?: string; error?: string } {
  const { project } = loadTuyaProject();
  if (project) {
    const imported = getProjectCache(project).last?.devices.find(({ summary }) => summary.id === id);
    if (imported?.powerCode) return { target: { kind: "cloud", project, powerCode: imported.powerCode } };
    if (imported) return { issue: imported.summary.issue };
  }

  const local = loadTuyaConfig();
  const manual = local.devices.find((device) => device.id === id);
  if (manual) return { target: { kind: "local", config: manual } };
  return { error: local.error };
}
