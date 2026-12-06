import { Cloud, House, Wifi } from "lucide-react";
import { connection } from "next/server";
import { loadTuyaConfig, loadTuyaProject } from "@/lib/tuya-config";
import { DevicePanel } from "./device-panel";

export default async function Home() {
  await connection();
  const { devices, error } = loadTuyaConfig();
  const { project, error: projectError } = loadTuyaProject();

  return (
    <>
      <header className="site-header">
        <div className="shell header-content">
          <div className="brand">
            <span className="brand-icon"><House size={19} aria-hidden="true" /></span>
            Casa Inteligente
          </div>
          <span className="local-label">
            {project ? <><Cloud size={16} aria-hidden="true" /> Tuya Cloud</> : <><Wifi size={16} aria-hidden="true" /> Rede local</>}
          </span>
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

        <DevicePanel
          initial={{ devices: devices.map(({ id, name }) => ({ id, name })), error: projectError ?? error }}
          projectConfigured={Boolean(project)}
        />
      </main>
    </>
  );
}
