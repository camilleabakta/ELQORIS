import type { CSSProperties } from "react";
import { Scene3D } from "./Scene3D";

// Objet du hero : cristal WebGL (Three.js) ; sans WebGL on retombe sur un cube CSS 3D.
// Les étiquettes en orbite autour du cristal nomment les moteurs intégrés.
const faces = ["f1", "f2", "f3", "f4", "f5", "f6"];
const ORBS = ["Wazuh", "Suricata", "Shuffle"];

function CssCube() {
  return (
    <>
      <div className="cube-scene absolute inset-0 flex items-center justify-center">
        <div className="cube" style={{ "--s": "min(24rem, 38vw)" } as CSSProperties}>
          {faces.map((f) => <span key={f} className={`face ${f}`} />)}
          <div className="cube-in">{faces.map((f) => <span key={f} className={`face ${f}`} />)}</div>
        </div>
      </div>
      <div className="core absolute left-1/2 top-1/2 h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2" />
    </>
  );
}

export function HeroObject({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none ${className}`}>
      <Scene3D kind="crystal" className="absolute inset-0" fallback={<CssCube />} tags={ORBS} />
    </div>
  );
}
