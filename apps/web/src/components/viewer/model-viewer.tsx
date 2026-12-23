'use client';
/**
 * Protected 3D viewer (three.js via @react-three/fiber): STL + GLB loaders,
 * several layers (scans, design versions), auto-fit camera, preset views and
 * numbered comment pins anchored in model space (Anchor3D.position).
 */
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { palette } from '@dd/design-tokens';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OrbitControls as OrbitImpl } from 'three/examples/jsm/controls/OrbitControls.js';
import { fmt, useT } from '@/lib/i18n/client';

export interface ViewerLayer {
  id: string;
  label: string;
  url: string;
  format: 'stl' | 'glb';
  color: string;
  opacity?: number;
  visible: boolean;
}
export interface ViewerPin {
  id: string;
  n: number;
  position: [number, number, number];
  text: string;
}
export type ViewPreset = 'occlusal' | 'buccal' | 'lingual';
/** Same three modes as the app's viewer (Solid / Margin / Mesh). */
export type RenderMode = 'solid' | 'margin' | 'wire';
export interface PickEvent {
  layerId: string;
  position: [number, number, number];
  normal?: [number, number, number];
  cameraPosition: [number, number, number];
}

const cache = new Map<string, Promise<THREE.Object3D>>();
function loadObject(layer: ViewerLayer): Promise<THREE.Object3D> {
  const key = `${layer.format}:${layer.url}`;
  let p = cache.get(key);
  if (!p) {
    p =
      layer.format === 'stl'
        ? new STLLoader().loadAsync(layer.url).then((g) => {
            g.computeVertexNormals();
            return new THREE.Mesh(g);
          })
        : new GLTFLoader().loadAsync(layer.url).then((g) => g.scene);
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function Layer({
  layer,
  onLoaded,
  onError,
  mode = 'solid',
  onPick,
}: {
  layer: ViewerLayer;
  onLoaded: (o: THREE.Object3D) => void;
  onError: (e: unknown) => void;
  mode?: RenderMode;
  onPick?: (e: PickEvent) => void;
}) {
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  const camera = useThree((st) => st.camera);
  // Wireframe toggle + margin overlay (feature edges ≥ 35°, amber like the app's margin line).
  useEffect(() => {
    if (!obj) return;
    const added: THREE.Object3D[] = [];
    obj.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.userData.dfEdges) return;
      (m.material as THREE.MeshStandardMaterial).wireframe = mode === 'wire';
      if (mode === 'margin') {
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(m.geometry, 35),
          new THREE.LineBasicMaterial({ color: palette.warningIcon }),
        );
        edges.userData.dfEdges = true;
        m.add(edges);
        added.push(edges);
      }
    });
    return () => {
      for (const e of added) {
        e.parent?.remove(e);
        (e as THREE.LineSegments).geometry.dispose();
      }
    };
  }, [obj, mode]);
  useEffect(() => {
    let live = true;
    loadObject(layer)
      .then((o) => {
        if (!live) return;
        const clone = o.clone(true);
        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            (c as THREE.Mesh).material = new THREE.MeshStandardMaterial({
              color: layer.color,
              roughness: 0.55,
              metalness: 0.05,
              transparent: (layer.opacity ?? 1) < 1,
              opacity: layer.opacity ?? 1,
            });
          }
        });
        setObj(clone);
        onLoaded(clone);
      })
      .catch((e) => live && onError(e));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.url, layer.format, layer.color, layer.opacity]);
  if (!obj) return null;
  return (
    <primitive
      object={obj}
      visible={layer.visible}
      onClick={
        onPick
          ? (e: {
              delta: number;
              point: THREE.Vector3;
              face?: THREE.Face | null;
              object: THREE.Object3D;
              stopPropagation: () => void;
            }) => {
              // Ignore clicks that were really orbit drags.
              if (e.delta > 4) return;
              e.stopPropagation();
              const n = e.face?.normal.clone().transformDirection(e.object.matrixWorld);
              onPick({
                layerId: layer.id,
                position: [e.point.x, e.point.y, e.point.z],
                normal: n ? [n.x, n.y, n.z] : undefined,
                cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
              });
            }
          : undefined
      }
    />
  );
}

function Controls({
  fit,
  preset,
  resetKey = 0,
}: {
  fit: THREE.Box3 | null;
  preset: ViewPreset;
  resetKey?: number;
}) {
  const { camera, gl } = useThree();
  const get = useThree((s) => s.get);
  const ref = useRef<OrbitImpl | null>(null);
  useEffect(() => {
    const c = new OrbitImpl(camera, gl.domElement);
    c.enableDamping = true;
    ref.current = c;
    let raf = 0;
    const loop = () => {
      c.update();
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      c.dispose();
    };
  }, [camera, gl]);
  useEffect(() => {
    const c = ref.current;
    const cam = get().camera;
    const box =
      fit ?? new THREE.Box3(new THREE.Vector3(-30, -10, -30), new THREE.Vector3(30, 10, 30));
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length() || 60;
    const d = size * 1.1;
    const dir =
      preset === 'occlusal'
        ? new THREE.Vector3(0, 1, 0.001)
        : preset === 'buccal'
          ? new THREE.Vector3(0, 0.25, 1)
          : new THREE.Vector3(0, 0.25, -1);
    cam.position.copy(center.clone().add(dir.normalize().multiplyScalar(d)));
    cam.near = size / 100;
    cam.far = size * 20;
    cam.updateProjectionMatrix();
    cam.lookAt(center);
    if (c) {
      c.target.copy(center);
      c.update();
    }
  }, [fit, preset, get, resetKey]);
  return null;
}

function Pins({ pins, scale }: { pins: ViewerPin[]; scale: number }) {
  const lime = palette.lime400;
  const ink = palette.ink;
  return (
    <>
      {pins.map((p) => (
        <group key={p.id} position={p.position}>
          <mesh>
            <sphereGeometry args={[scale, 20, 20]} />
            <meshStandardMaterial color={lime} emissive={lime} emissiveIntensity={0.25} />
          </mesh>
          <mesh>
            <ringGeometry args={[scale * 1.3, scale * 1.6, 32]} />
            <meshBasicMaterial color={ink} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Schematic U-shaped arch shown when no mesh is loaded (keeps the tooth focus meaningful). */
function SchematicArch({ teeth }: { teeth: number[] }) {
  const lower = teeth.length === 0 || teeth.some((t) => t >= 30);
  // Left → right across the arch as seen from occlusal (patient's right on the viewer's left).
  const nums = lower
    ? [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
    : [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  const pts = nums.map((_, i) => {
    const t = (i - 7.5) / 7.5; // -1 … 1
    const x = t * 24;
    const z = 22 - 34 * t * t; // parabola: incisors at the front (+z), molars at the back
    return [x, z] as const;
  });
  const gum = pts.map(([x, z]) => new THREE.Vector3(x, -3, z));
  const curve = new THREE.CatmullRomCurve3(gum);
  return (
    <group position={[0, 0, -4]}>
      <mesh>
        <tubeGeometry args={[curve, 64, 5.5, 12, false]} />
        <meshStandardMaterial color={palette.forest800} />
      </mesh>
      {nums.map((n, i) => {
        const [x, z] = pts[i]!;
        const molar = Math.abs(i - 7.5) > 4;
        return (
          <mesh key={n} position={[x, 1.5, z]}>
            <cylinderGeometry args={[molar ? 2.6 : 1.9, molar ? 2.3 : 1.6, 5, 24]} />
            <meshStandardMaterial
              color={teeth.includes(n) ? palette.emerald500 : palette.card}
              emissive={teeth.includes(n) ? palette.emerald500 : palette.ink}
              emissiveIntensity={teeth.includes(n) ? 0.25 : 0}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export default function ModelViewer({
  layers,
  pins = [],
  preset = 'occlusal',
  teeth = [],
  caption,
  mode = 'solid',
  onPick,
  watermark,
  className,
  resetKey = 0,
}: {
  layers: ViewerLayer[];
  pins?: ViewerPin[];
  preset?: ViewPreset;
  teeth?: number[];
  caption?: string;
  /** Solid / Margin (feature-edge overlay) / Mesh (wireframe). */
  mode?: RenderMode;
  /** Click on a loaded mesh (not a drag) → model-space point, e.g. to drop a revision pin. */
  onPick?: (e: PickEvent) => void;
  /** Tiled text over the canvas (protected customer preview), never part of the WebGL buffer. */
  watermark?: string;
  className?: string;
  /** Bump to re-fit the camera (reset view). */
  resetKey?: number;
}) {
  const t = useT('caseKit').viewer;
  const [boxes, setBoxes] = useState<Record<string, THREE.Box3>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fit = useMemo(() => {
    const vis = layers.filter((l) => l.visible && boxes[l.id]).map((l) => boxes[l.id]!);
    if (!vis.length) return null;
    return vis.reduce((a, b) => a.clone().union(b));
  }, [layers, boxes]);
  const pinScale = fit ? Math.max(0.4, fit.getSize(new THREE.Vector3()).length() / 120) : 1.2;
  const bg = palette.forest950;
  const loading = layers.some((l) => l.visible && !boxes[l.id] && !errors[l.id]);

  return (
    <div
      className={
        className ?? 'relative aspect-[4/3] w-full overflow-hidden rounded-card bg-forest-950'
      }
      data-testid="model-viewer"
    >
      <Canvas
        camera={{ fov: 35, position: [0, 80, 1] }}
        dpr={[1, 2]}
        // Protected previews don't keep a readable drawing buffer (no canvas.toDataURL copies).
        gl={{ antialias: true, preserveDrawingBuffer: !watermark }}
        style={onPick ? { cursor: 'crosshair' } : undefined}
      >
        <color attach="background" args={[bg]} />
        <hemisphereLight args={[palette.textOnDark, palette.forest950, 0.9]} />
        <directionalLight position={[40, 80, 60]} intensity={1.6} />
        <directionalLight position={[-50, -20, -40]} intensity={0.5} />
        <Suspense fallback={null}>
          {layers.map((l) => (
            <Layer
              key={l.id}
              layer={l}
              onLoaded={(o) =>
                setBoxes((b) => ({ ...b, [l.id]: new THREE.Box3().setFromObject(o) }))
              }
              onError={(e) =>
                setErrors((x) => ({
                  ...x,
                  [l.id]: e instanceof Error ? e.message : t.couldNotLoad,
                }))
              }
              mode={mode}
              onPick={onPick}
            />
          ))}
          {layers.every((l) => !l.visible) || (!fit && !loading) ? (
            <SchematicArch teeth={teeth} />
          ) : null}
          <Pins pins={pins} scale={pinScale} />
        </Suspense>
        <Controls fit={fit} preset={preset} resetKey={resetKey} />
      </Canvas>
      {loading ? (
        <div
          className="absolute inset-x-0 top-3 mx-auto w-max rounded-pill bg-forest-900/90 px-3 py-1 text-caption text-on-dark"
          role="status"
        >
          {t.loading}
        </div>
      ) : null}
      {Object.keys(errors).length ? (
        <div
          className="absolute inset-x-3 top-3 rounded-md bg-danger-bg px-3 py-1.5 text-caption text-danger"
          role="alert"
        >
          {fmt(t.couldNotLoadLayers, {
            layers: layers
              .filter((l) => errors[l.id])
              .map((l) => l.label)
              .join(', '),
          })}
        </div>
      ) : null}
      {watermark ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex -rotate-[18deg] flex-col items-center justify-around overflow-hidden select-none"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <span
              key={i}
              className="font-heading text-[15px] font-bold tracking-[0.2em] whitespace-nowrap text-on-dark/10 uppercase"
            >
              {watermark} · {watermark}
            </span>
          ))}
        </div>
      ) : null}
      {caption ? (
        <div className="pointer-events-none absolute start-4 bottom-3 text-caption text-on-dark-muted">
          {caption}
        </div>
      ) : null}
    </div>
  );
}
