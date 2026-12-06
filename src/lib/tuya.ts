import "server-only";
import type { Socket } from "node:net";
import TuyaDevice from "tuyapi";
import type { TuyaDeviceConfig } from "@/lib/tuya-config";

const operationTimeoutMs = 8_000;

export async function readTuyaPower(config: TuyaDeviceConfig, desiredPower?: boolean) {
  const device: TuyaDevice & { client?: Socket } = new TuyaDevice({
    id: config.id,
    ip: config.ip,
    key: config.key,
    version: config.version,
    issueGetOnConnect: false,
  });
  const { dps } = config;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const failure = new Promise<never>((_, reject) => {
    device.on("error", reject);
    timeout = setTimeout(() => reject(new Error("Tuya operation timed out")), operationTimeoutMs);
  });

  try {
    const operation = async () => {
      await device.connect();
      if (desiredPower !== undefined) {
        await device.set({ dps, set: desiredPower });
      }
      const power = await device.get({ dps });
      if (typeof power !== "boolean") {
        throw new Error("Configured Tuya datapoint did not return a boolean");
      }

      return power;
    };

    return await Promise.race([operation(), failure]);
  } finally {
    clearTimeout(timeout);
    device.disconnect();
    // TuyAPI's disconnect() only closes sockets that completed the handshake.
    device.client?.destroy();
  }
}
