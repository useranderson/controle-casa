"use client";

import { BookOpen, ChevronDown, LoaderCircle, Plug, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DeviceCatalog } from "@/lib/devices";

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

async function requestCatalog(force: boolean, signal?: AbortSignal): Promise<DeviceCatalog> {
  const response = await fetch("/api/devices", { method: force ? "POST" : "GET", cache: "no-store", signal });
  if (!response.ok) throw new Error("Device catalog unavailable");
  return response.json();
}

export function DevicePanel({ initial, projectConfigured }: { initial: DeviceCatalog; projectConfigured: boolean }) {
  const [catalog, setCatalog] = useState(initial);
  const [syncing, setSyncing] = useState(projectConfigured);
  const [states, setStates] = useState(() => new Map<string, DeviceState>());
  const { devices, error } = catalog;
  const busy = syncing || devices.some(({ id, issue }) => !issue && (!states.has(id) || states.get(id)?.pending));

  const updateDevice = useCallback((id: string, desiredPower?: boolean, signal?: AbortSignal) => {
    void requestPower(id, desiredPower, signal).then((state) => {
      if (!signal?.aborted) setStates((previous) => new Map(previous).set(id, state));
    });
  }, []);

  const loadDevices = useCallback((force: boolean, signal?: AbortSignal) => {
    const request = projectConfigured
      ? requestCatalog(force, signal).catch(() => ({ ...initial, error: "Não foi possível atualizar a lista de dispositivos." }))
      : Promise.resolve(initial);

    void request.then((next) => {
      if (signal?.aborted) return;
      setCatalog(next);
      setSyncing(false);
      setStates(new Map());
      for (const { id, issue } of next.devices) {
        if (!issue) updateDevice(id, undefined, signal);
      }
    });
  }, [initial, projectConfigured, updateDevice]);

  useEffect(() => {
    const controller = new AbortController();
    loadDevices(false, controller.signal);
    return () => controller.abort();
  }, [loadDevices]);

  function refresh() {
    setSyncing(projectConfigured);
    if (!projectConfigured) setStates(new Map());
    loadDevices(true);
  }

  function setPower(id: string, on: boolean) {
    setStates((previous) => new Map(previous).set(id, { on: previous.get(id)?.on, pending: true }));
    updateDevice(id, on);
  }

  return (
    <section className="devices-section" aria-labelledby="devices-title">
      <div className="section-heading">
        <h2 id="devices-title">Dispositivos</h2>
        {(devices.length > 0 || (projectConfigured && !syncing)) && (
          <button className="button" type="button" onClick={refresh} disabled={busy}>
            {syncing ? <LoaderCircle className="spinner" size={16} aria-hidden="true" /> :
              <RefreshCw size={16} aria-hidden="true" />}
            {syncing ? "Buscando…" : "Atualizar"}
          </button>
        )}
      </div>
      {error && <p className="config-error" role="alert">{error}</p>}
      {devices.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">
            {syncing ? <LoaderCircle className="spinner" size={27} aria-hidden="true" /> :
              <Plug size={27} aria-hidden="true" />}
          </span>
          {syncing ? (
            <div role="status"><h3>Buscando aparelhos do projeto Tuya</h3></div>
          ) : (
            <>
              <h3>{error ? "Revise a configuração" : projectConfigured ? "Nenhum aparelho carregado" : "Nenhum dispositivo configurado"}</h3>
              <p>{projectConfigured ? "Confira se os aparelhos aparecem no seu projeto Tuya." :
                "Conecte seu projeto Tuya para importar os aparelhos."}</p>
              <details className="setup">
                <summary className="button">
                  <BookOpen size={16} aria-hidden="true" /> Como configurar
                  <ChevronDown className="setup-chevron" size={15} aria-hidden="true" />
                </summary>
                <ol className="setup-steps">
                  <li>Crie <code>.env.local</code> a partir de <code>.env.example</code>, se ele ainda não existir.</li>
                  <li>Preencha o Client ID, o Client Secret e a região do projeto Tuya.</li>
                  <li>Reinicie o servidor e abra o painel para carregar os aparelhos vinculados.</li>
                </ol>
              </details>
            </>
          )}
        </div>
      ) : (
        <ul className="device-grid">{devices.map(({ id, name, issue }) => {
          const state = states.get(id);
          const power = state?.on;
          const waiting = !issue && (!state || state.pending);
          const status = issue ?? (!state ? "Consultando…" : state.pending ? "Enviando…" :
            power === undefined ? "Estado indisponível" : power ? "Ligado" : "Desligado");

          return (
            <li className="device-card" key={id}>
              <div className="device-info" data-unavailable={Boolean(issue)}>
                <span className="device-icon" data-on={power === true}>
                  <Plug size={23} aria-hidden="true" />
                </span>
                <div className="device-copy">
                  <h3>{name}</h3>
                  <p className="device-status" data-on={power === true} role="status">
                    {waiting ? <LoaderCircle className="spinner" size={14} aria-hidden="true" /> :
                      !issue && <span className="status-dot" aria-hidden="true" />}
                    {status}
                  </p>
                </div>
                {!issue && (
                  <button
                    className="power-switch"
                    type="button"
                    role="switch"
                    aria-label={`Energia de ${name}`}
                    aria-checked={power === true}
                    disabled={syncing || waiting || power === undefined}
                    onClick={() => setPower(id, !power)}
                  ><span /></button>
                )}
              </div>
              {state?.error && <p className="device-error" role="alert">{state.error}</p>}
            </li>
          );
        })}</ul>
      )}
    </section>
  );
}
