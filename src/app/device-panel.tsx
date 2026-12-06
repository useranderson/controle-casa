"use client";

import { LoaderCircle, Plug, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DeviceSummary } from "@/lib/devices";

type DeviceState = {
  on?: boolean;
  error?: string;
  pending?: boolean;
};

async function requestPower(id: string, desiredPower?: boolean, signal?: AbortSignal): Promise<DeviceState> {
  const write = desiredPower !== undefined;
  const fallback = write ? "Não foi possível confirmar o comando." : "Não foi possível consultar o dispositivo.";

  try {
    const response = await fetch(`/api/devices/${encodeURIComponent(id)}`, write ? {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on: desiredPower }),
    } : { cache: "no-store", signal });
    const data = await response.json();

    if (response.ok && typeof data?.on === "boolean") {
      const on = data.on;
      return write && on !== desiredPower
        ? { on, error: "O aparelho retornou um estado diferente do solicitado." }
        : { on };
    }
    if (typeof data?.error === "string") return { error: data.error };
  } catch {
    // Use the same message when there is no readable response from the server.
  }

  return { error: fallback };
}

export function DevicePanel({ devices }: { devices: DeviceSummary[] }) {
  const [states, setStates] = useState<Record<string, DeviceState>>({});
  const busy = devices.some(({ id }) => !states[id] || states[id].pending);

  const updateDevice = useCallback((id: string, desiredPower?: boolean, signal?: AbortSignal) => {
    void requestPower(id, desiredPower, signal).then((state) => {
      if (!signal?.aborted) setStates((previous) => ({ ...previous, [id]: state }));
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    for (const { id } of devices) updateDevice(id, undefined, controller.signal);
    return () => controller.abort();
  }, [devices, updateDevice]);

  function refresh() {
    setStates({});
    for (const { id } of devices) updateDevice(id);
  }

  function setPower(id: string, on: boolean) {
    setStates((previous) => ({ ...previous, [id]: { on: previous[id].on, pending: true } }));
    updateDevice(id, on);
  }

  return (
    <section className="devices-section" aria-labelledby="devices-title">
      <div className="section-heading">
        <h2 id="devices-title">Dispositivos</h2>
        <button className="button" type="button" onClick={refresh} disabled={busy}>
          <RefreshCw size={16} aria-hidden="true" /> Atualizar
        </button>
      </div>
      <ul className="device-grid">
        {devices.map(({ id, name }) => {
          const state = states[id];
          const power = state?.on;
          const waiting = !state || state.pending;
          const status = !state ? "Consultando…" : state.pending ? "Enviando…" :
            power === undefined ? "Estado indisponível" : power ? "Ligado" : "Desligado";

          return (
            <li className="device-card" key={id}>
              <div className="device-info">
                <span className="device-icon" data-on={power === true}>
                  <Plug size={23} aria-hidden="true" />
                </span>
                <div className="device-copy">
                  <h3>{name}</h3>
                  <p className="device-status" data-on={power === true} role="status">
                    {waiting ? <LoaderCircle className="spinner" size={14} aria-hidden="true" /> :
                      <span className="status-dot" aria-hidden="true" />}
                    {status}
                  </p>
                </div>
                <button
                  className="power-switch"
                  type="button"
                  role="switch"
                  aria-label={`Energia de ${name}`}
                  aria-checked={power === true}
                  disabled={waiting || power === undefined}
                  onClick={() => setPower(id, !power)}
                ><span /></button>
              </div>
              {state?.error && <p className="device-error" role="alert">{state.error}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
