import { readTuyaPower } from "@/lib/tuya";
import { lookupDevice } from "@/lib/tuya-catalog";
import { readCloudPower, TuyaCloudError } from "@/lib/tuya-cloud";

export const runtime = "nodejs";

const activeOperations = new Map<string, { result: Promise<boolean>; writing: boolean }>();
const headers = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

async function accessDevice(id: string, desiredPower?: boolean) {
  const { target, issue, error } = lookupDevice(id);
  if (error) return errorResponse(error, 503);
  if (issue) return errorResponse(issue, 409);
  if (!target) return errorResponse("Dispositivo não configurado.", 404);

  const active = activeOperations.get(id);
  const writing = desiredPower !== undefined;
  if (active && (active.writing || writing)) {
    return errorResponse("O dispositivo está ocupado. Tente novamente.", 409);
  }

  const result = active?.result ?? (target.kind === "cloud"
    ? readCloudPower(target.project, id, target.powerCode, desiredPower)
    : readTuyaPower(target.config, desiredPower));
  if (!active) activeOperations.set(id, { result, writing });

  try {
    const on = await result;
    return Response.json({ on }, { headers });
  } catch (failure) {
    if (failure instanceof TuyaCloudError && failure.code === 2001) {
      return errorResponse("Aparelho offline na Tuya Cloud.", 409);
    }
    if (failure instanceof TuyaCloudError && failure.code === 1106) {
      return errorResponse("O projeto Tuya não tem permissão para esta operação.", 502);
    }
    const message = desiredPower === undefined
      ? "Não foi possível consultar o dispositivo."
      : "Não foi possível confirmar o comando.";
    return errorResponse(message, 502);
  } finally {
    if (!active) activeOperations.delete(id);
  }
}

export async function GET(_request: Request, context: RouteContext<"/api/devices/[id]">) {
  const { id } = await context.params;
  return accessDevice(id);
}

export async function PUT(request: Request, context: RouteContext<"/api/devices/[id]">) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("on" in body) || typeof body.on !== "boolean") {
    return errorResponse("Informe o estado desejado do dispositivo.", 400);
  }

  const { id } = await context.params;
  return accessDevice(id, body.on);
}
