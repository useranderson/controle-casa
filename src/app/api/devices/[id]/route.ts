import { readTuyaPower } from "@/lib/tuya";
import { loadTuyaConfig } from "@/lib/tuya-config";

export const runtime = "nodejs";

const activeOperations = new Map<string, { result: Promise<boolean>; writing: boolean }>();
const headers = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

async function accessDevice(id: string, desiredPower?: boolean) {
  const config = loadTuyaConfig();
  if (config.error) return errorResponse(config.error, 503);

  const device = config.devices.find((device) => device.id === id);
  if (!device) return errorResponse("Dispositivo não configurado.", 404);

  const active = activeOperations.get(id);
  const writing = desiredPower !== undefined;
  if (active && (active.writing || writing)) {
    return errorResponse("O dispositivo está ocupado. Tente novamente.", 409);
  }

  const result = active?.result ?? readTuyaPower(device, desiredPower);
  if (!active) activeOperations.set(id, { result, writing });

  try {
    const on = await result;
    return Response.json({ on }, { headers });
  } catch {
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
