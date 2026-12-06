import { BookOpen, ChevronDown, House, Plug, Wifi } from "lucide-react";
import { connection } from "next/server";
import { loadTuyaConfig } from "@/lib/tuya-config";
import { DevicePanel } from "./device-panel";

export default async function Home() {
  await connection();
  const { devices, error } = loadTuyaConfig();

  return (
    <>
      <header className="site-header">
        <div className="shell header-content">
          <div className="brand">
            <span className="brand-icon"><House size={19} aria-hidden="true" /></span>
            Casa Inteligente
          </div>
          <span className="local-label"><Wifi size={16} aria-hidden="true" /> Rede local</span>
        </div>
      </header>

      <main className="shell dashboard">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Controle sua casa</h1>
            <p>Consulte o estado e controle seus aparelhos Tuya.</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-ring hero-ring-outer" />
            <div className="hero-ring hero-ring-inner" />
            <div className="hero-icon"><House size={44} strokeWidth={1.35} /></div>
          </div>
        </section>

        {devices.length ? (
          <DevicePanel devices={devices.map(({ id, name }) => ({ id, name }))} />
        ) : (
          <section className="devices-section" aria-labelledby="devices-title">
            <h2 id="devices-title">Dispositivos</h2>
            {error && <p className="config-error" role="alert">{error}</p>}
            <div className="empty-state">
              <span className="empty-icon"><Plug size={27} aria-hidden="true" /></span>
              <h3>{error ? "Revise a configuração" : "Nenhum dispositivo configurado"}</h3>
              <p>Configure um aparelho Tuya já pareado para começar.</p>
              <details className="setup">
                <summary className="button">
                  <BookOpen size={16} aria-hidden="true" /> Como configurar
                  <ChevronDown className="setup-chevron" size={15} aria-hidden="true" />
                </summary>
                <ol className="setup-steps">
                  <li>Copie <code>.env.example</code> para <code>.env.local</code>.</li>
                  <li>Preencha o IP, o ID, a chave local e a versão do aparelho em <code>TUYA_DEVICES</code>.</li>
                  <li>Reinicie o servidor e abra este painel novamente.</li>
                </ol>
              </details>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
