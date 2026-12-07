import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Scènes WebGL de la landing (react-three-fiber). Chargé à la demande : Three.js ne pèse pas sur le premier affichage.
// Les couleurs viennent des tokens CSS lus par Scene3D : aucune valeur en dur.

export type Palette = { signal: string; accent: string; text: string; panel: string; sev: string[] };
export type TagRefs = MutableRefObject<(HTMLElement | null)[]>;
type Props = { tagRefs?: TagRefs; kind: "crystal" | "lock" | "converge"; colors: Palette; reduce: boolean; progress: () => number; run: boolean; className?: string };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutBack = (t: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

/** réflexions d'un studio neutre : c'est ce qui donne un rendu métal/verre crédible sans fichier HDR */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pm.fromScene(env, 0.04);
    scene.environment = rt.texture;
    return () => { scene.environment = null; rt.dispose(); pm.dispose(); env.dispose(); };
  }, [gl, scene]);
  return null;
}

/** pointeur lissé sur toute la fenêtre (le canvas est derrière le contenu) */
function usePointer(reduce: boolean) {
  const p = useRef({ x: 0, y: 0, mx: 0, my: 0 });
  useEffect(() => {
    if (reduce) return;
    const on = (e: PointerEvent) => { p.current.x = (e.clientX / window.innerWidth) * 2 - 1; p.current.y = (e.clientY / window.innerHeight) * 2 - 1; };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [reduce]);
  return () => { const q = p.current; q.mx += (q.x - q.mx) * 0.05; q.my += (q.y - q.my) * 0.05; return q; };
}

/** Cristal : cage cubique en barres de verre teinté autour d'une sphère géodésique filaire et d'un noyau lumineux, anneaux d'orbite et particules. */
const ORBIT_R = 3.1;

function Crystal({ colors, reduce, progress, tagRefs }: Omit<Props, "kind" | "run">) {
  const marks = useRef<(THREE.Object3D | null)[]>([]);
  const wp = useMemo(() => new THREE.Vector3(), []);
  const root = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const dust = useRef<THREE.Points>(null);
  const ptr = usePointer(reduce);
  const ico = useMemo(() => new THREE.IcosahedronGeometry(1.15, 1), []);
  const icoEdges = useMemo(() => new THREE.EdgesGeometry(ico, 1), [ico]);
  // 12 arêtes + 8 sommets du cube
  const { bars, nodes } = useMemo(() => {
    const L = 2.7, t = 0.17, h = L / 2;
    const bars: { s: [number, number, number]; p: [number, number, number] }[] = [];
    const nodes: [number, number, number][] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      bars.push({ s: [L, t, t], p: [0, a * h, b * h] }, { s: [t, L, t], p: [a * h, 0, b * h] }, { s: [t, t, L], p: [a * h, b * h, 0] });
      for (const c of [-1, 1]) nodes.push([a * h, b * h, c * h]);
    }
    return { bars, nodes };
  }, []);
  const dustPos = useMemo(() => {
    const N = 260, a = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 2.6 + Math.random() * 1.5, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      a.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)], i * 3);
    }
    return a;
  }, []);

  useFrame(({ clock, camera, size }, dt) => {
    const time = reduce ? 99 : clock.elapsedTime;
    const pr = progress();
    const q = ptr();
    const appear = easeOutBack(clamp(time / 1.4));
    if (root.current) {
      root.current.rotation.set(-0.35 + q.my * 0.3 + pr * 0.6, 0.5 + time * 0.22 + q.mx * 0.6 + pr * Math.PI, 0);
      root.current.scale.setScalar(appear * (1 - pr * 0.45));
      root.current.position.y = pr * 1.1;
    }
    if (inner.current) inner.current.rotation.set(time * 0.25, -time * 0.4, time * 0.1);
    if (rings.current) rings.current.rotation.set(0, time * 0.18, 0);
    if (dust.current) dust.current.rotation.y = -time * 0.05;
    void dt;
    // étiquettes : positions sur l'orbite 3D, projetées à l'écran ; devant = grand et net, derrière = petit et estompé
    const els = tagRefs?.current ?? [];
    if (root.current) root.current.updateMatrixWorld(true);
    els.forEach((el, i) => {
      const m = marks.current[i];
      if (!el || !m) return;
      const a = time * 0.35 + (i * Math.PI * 2) / els.length;
      m.position.set(ORBIT_R * Math.cos(a), 0, ORBIT_R * Math.sin(a));
      m.updateWorldMatrix(true, false);
      m.getWorldPosition(wp);
      const f = clamp(wp.z / ORBIT_R / 2 + 0.5);
      wp.project(camera);
      el.style.transform = `translate(${((wp.x + 1) / 2) * size.width}px,${((1 - wp.y) / 2) * size.height}px) translate(-50%,-50%) scale(${0.78 + 0.3 * f})`;
      el.style.opacity = String(0.35 + 0.65 * f);
      el.style.zIndex = f > 0.5 ? "2" : "0";
    });
  });

  return (
    <group ref={root}>
      {bars.map((b, i) => (
        <mesh key={i} position={b.p}>
          <boxGeometry args={b.s} />
          <meshPhysicalMaterial color={colors.signal} metalness={0.6} roughness={0.3} clearcoat={0.8} clearcoatRoughness={0.1} transparent opacity={0.9} emissive={colors.signal} emissiveIntensity={0.05} envMapIntensity={0.55} />
        </mesh>
      ))}
      {nodes.map((p, i) => (
        <mesh key={i} position={p}>
          <boxGeometry args={[0.3, 0.3, 0.3]} />
          <meshPhysicalMaterial color={colors.signal} metalness={0.6} roughness={0.25} clearcoat={1} emissive={colors.signal} emissiveIntensity={0.1} envMapIntensity={0.7} />
        </mesh>
      ))}
      <group ref={inner}>
        <lineSegments geometry={icoEdges}>
          <lineBasicMaterial color={colors.text} transparent opacity={0.9} />
        </lineSegments>
        <mesh geometry={ico}>
          <meshPhysicalMaterial color={colors.text} metalness={0.1} roughness={0.35} transparent opacity={0.22} flatShading />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.42, 2]} />
          <meshStandardMaterial color={colors.accent} emissive={colors.accent} emissiveIntensity={1.1} roughness={0.4} toneMapped={false} />
        </mesh>
      </group>
      <group ref={rings}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[Math.PI / 2 + (i - 1) * 0.5, 0, i * 1.05]}>
            <torusGeometry args={[2.35 + i * 0.28, 0.014, 8, 128]} />
            <meshBasicMaterial color={i === 1 ? colors.accent : colors.text} transparent opacity={i === 1 ? 0.9 : 0.5} />
          </mesh>
        ))}
      </group>
      <group rotation={[0.45, 0, 0.25]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[ORBIT_R, 0.012, 8, 160]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.6} />
        </mesh>
        {(tagRefs?.current ?? []).map((_, i) => <object3D key={i} ref={(o) => { marks.current[i] = o; }} />)}
      </group>
      <points ref={dust}>
        <bufferGeometry><bufferAttribute attach="attributes-position" array={dustPos} count={dustPos.length / 3} itemSize={3} /></bufferGeometry>
        <pointsMaterial color={colors.text} size={0.04} transparent opacity={0.75} sizeAttenuation />
      </points>
    </group>
  );
}

/** Corps du cadenas : rectangle chanfreiné extrudé, comme une pièce usinée. */
function bodyGeometry() {
  const w = 2.2, h = 1.7, r = 0.18;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.lineTo(w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.lineTo(w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.lineTo(-w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
  g.translate(0, 0, -0.4);
  return g;
}

/** Cadenas : le scroll le fait tourner puis ouvre l'anse (l'approbation « déverrouille » la réponse). */
function Lock({ colors, reduce, progress }: Omit<Props, "kind" | "run">) {
  const root = useRef<THREE.Group>(null);
  const pivot = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const ptr = usePointer(reduce);
  const body = useMemo(bodyGeometry, []);
  const bodyEdges = useMemo(() => new THREE.EdgesGeometry(body, 40), [body]);

  useFrame(() => {
    const pr = progress();
    const q = ptr();
    const open = smooth(0.4, 0.7, pr);
    if (root.current) root.current.rotation.set(-0.15 + q.my * 0.2, -0.7 + pr * Math.PI * 1.3 + q.mx * 0.3, 0);
    if (pivot.current) { pivot.current.position.y = 0.95 + open * 0.42; pivot.current.rotation.y = open * 1.9; }
    if (glow.current) glow.current.intensity = open * 14;
  });

  return (
    <group ref={root}>
      <mesh geometry={body}>
        <meshPhysicalMaterial color={colors.panel} metalness={0.85} roughness={0.28} clearcoat={0.6} clearcoatRoughness={0.2} envMapIntensity={1.2} />
      </mesh>
      <lineSegments geometry={bodyEdges}><lineBasicMaterial color={colors.signal} transparent opacity={0.8} /></lineSegments>
      <mesh position={[0, 0.15, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.06, 6]} />
        <meshStandardMaterial color={colors.accent} emissive={colors.accent} emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[0, -0.2, 0.5]}>
        <boxGeometry args={[0.1, 0.4, 0.06]} />
        <meshStandardMaterial color={colors.accent} emissive={colors.accent} emissiveIntensity={0.9} />
      </mesh>
      <group ref={pivot} position={[0.7, 0.95, 0]}>
        <group position={[-0.7, 0, 0]}>
          {[-0.7, 0.7].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <cylinderGeometry args={[0.14, 0.14, 0.7, 24]} />
              <meshStandardMaterial color={colors.text} metalness={1} roughness={0.15} envMapIntensity={1.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.35, 0]}>
            <torusGeometry args={[0.7, 0.14, 24, 64, Math.PI]} />
            <meshStandardMaterial color={colors.text} metalness={1} roughness={0.15} envMapIntensity={1.6} />
          </mesh>
        </group>
      </group>
      <pointLight ref={glow} color={colors.accent} position={[0, 0, 2]} distance={7} intensity={0} />
    </group>
  );
}

/**
 * Constat : dix alertes dispersées flottent dans l'espace ; au défilement elles convergent vers le centre
 * et se fondent en un seul incident (cube lumineux). Les couleurs des alertes sont les couleurs de gravité.
 */
const SCATTER = Array.from({ length: 10 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  // deux rangées de cinq, légèrement décalées en x, y et profondeur : lisible, mais pas rangé
  return { p: [((i % 5) - 2) * 5 + (r(1) - 0.5) * 0.6, (i < 5 ? 1.4 : -1.4) + (r(2) - 0.5) * 0.5, (r(3) - 0.5) * 2.5] as [number, number, number], ph: r(4) * 6.28, s: 0.45 + r(5) * 0.35 };
});

function Converge({ colors, reduce, progress, tagRefs }: Omit<Props, "kind" | "run">) {
  const wp = useMemo(() => new THREE.Vector3(), []);
  const boxes = useRef<(THREE.Mesh | null)[]>([]);
  const lines = useRef<(THREE.Line | null)[]>([]);
  const core = useRef<THREE.Group>(null);
  const lineObjs = useMemo(() => SCATTER.map(() => new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: colors.text, transparent: true, opacity: 0.3 }))), [colors.text]);
  const sevCols = useMemo(() => SCATTER.map((_, i) => colors.sev[i % colors.sev.length]), [colors.sev]);

  useFrame(({ clock, camera, size }) => {
    const time = reduce ? 0 : clock.elapsedTime;
    const pr = reduce ? 1 : progress();
    const k = smooth(0.2, 0.62, pr); // 0 = dispersé, 1 = fondu en un seul incident
    SCATTER.forEach((a, i) => {
      const m = boxes.current[i];
      if (!m) return;
      const fx = Math.sin(time * 0.5 + a.ph) * 0.35, fy = Math.cos(time * 0.4 + a.ph) * 0.3;
      m.position.set(a.p[0] * (1 - k) + fx * (1 - k), a.p[1] * (1 - k) + fy * (1 - k), a.p[2] * (1 - k));
      m.rotation.set(time * 0.4 + a.ph, time * 0.3 + a.ph, 0);
      m.scale.setScalar(a.s * (1 - k * 0.9));
      // l'étiquette de l'alerte suit la position 3D de sa boîte (cachée) ; elle s'estompe quand elle est absorbée par l'incident
      const el = tagRefs?.current[i];
      if (el) {
        m.updateWorldMatrix(true, false);
        m.getWorldPosition(wp);
        const depth = clamp(wp.z / 3 / 2 + 0.5);
        wp.project(camera);
        el.style.transform = `translate(${((wp.x + 1) / 2) * size.width}px,${((1 - wp.y) / 2) * size.height}px) translate(-50%,-50%) scale(${(0.8 + 0.25 * depth) * (1 - k * 0.5)})`;
        el.style.opacity = String((0.55 + 0.45 * depth) * (1 - smooth(0.55, 0.9, k)));
      }
      const l = lines.current[i];
      if (l) {
        const arr = l.geometry.attributes.position as THREE.BufferAttribute;
        arr.setXYZ(1, m.position.x, m.position.y, m.position.z);
        arr.needsUpdate = true;
        (l.material as THREE.LineBasicMaterial).opacity = 0.35 * (1 - Math.abs(k * 2 - 1) * 0.5) * (k < 1 ? 1 : 0);
      }
    });
    if (core.current) {
      core.current.scale.setScalar(0.25 + k * 1.75);
      core.current.rotation.set(time * 0.3, time * 0.45, 0);
    }
  });

  return (
    <group>
      {SCATTER.map((a, i) => (
        <mesh key={i} ref={(o) => { boxes.current[i] = o; }} position={a.p} visible={false}>
          <boxGeometry args={[1, 0.62, 0.45]} />
          <meshPhysicalMaterial color={sevCols[i]} metalness={0.3} roughness={0.35} clearcoat={0.6} emissive={sevCols[i]} emissiveIntensity={0.25} />
        </mesh>
      ))}
      {lineObjs.map((o, i) => <primitive key={i} object={o} ref={(l: THREE.Line | null) => { lines.current[i] = l; }} />)}
      <group ref={core}>
        <mesh>
          <boxGeometry args={[1, 1, 1]} />
          <meshPhysicalMaterial color={colors.signal} metalness={0.6} roughness={0.25} clearcoat={1} emissive={colors.signal} emissiveIntensity={0.15} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.45, 0.45, 0.45]} />
          <meshStandardMaterial color={colors.accent} emissive={colors.accent} emissiveIntensity={1.2} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

export default function SceneCanvas({ kind, colors, reduce, progress, run, className, tagRefs }: Props) {
  return (
    <Canvas
      className={className}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: 35, position: kind === "crystal" ? [0, 0, 10.5] : kind === "converge" ? [0, 0, 10] : [0, 0.2, 7] }}
      // mouvement réduit : une seule image ; hors écran : boucle arrêtée
      frameloop={reduce ? "demand" : run ? "always" : "never"}
    >
      <Studio />
      <ambientLight intensity={0.2} />
      <directionalLight position={[4, 5, 5]} intensity={1.1} />
      <pointLight position={[-4, -2, 3]} color={colors.accent} intensity={30} />
      {kind === "crystal" ? <Crystal colors={colors} reduce={reduce} progress={progress} tagRefs={tagRefs} /> : kind === "converge" ? <Converge colors={colors} reduce={reduce} progress={progress} tagRefs={tagRefs} /> : <Lock colors={colors} reduce={reduce} progress={progress} />}
    </Canvas>
  );
}
