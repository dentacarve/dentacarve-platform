/**
 * Protected 3D preview viewer — runs inside a react-native-webview.
 * Bundled by scripts/build-viewer.js (esbuild, IIFE) into
 * src/features/viewer/viewer-bundle.generated.ts so it works fully offline.
 *
 * API (called from React Native via injectJavaScript):
 *   window.dfViewer.loadBase64(format: 'stl' | 'glb', base64: string)
 *   window.dfViewer.loadDemo()
 *   window.dfViewer.setMode('solid' | 'margin' | 'wire')
 *   window.dfViewer.reset()
 * Posts back: {type:'ready'} | {type:'loaded', triangles} | {type:'error', message}
 *
 * Colours come from window.__DF_THEME__ (injected from @dd/design-tokens).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const theme = window.__DF_THEME__ || {};
const post = (msg) => {
  try {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  } catch (e) {
    /* ignore */
  }
};

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 18, 60);

scene.add(
  new THREE.HemisphereLight(theme.lightSky || '#EAF5EE', theme.lightGround || '#0A3D32', 1.4),
);
const key = new THREE.DirectionalLight(theme.lightKey || '#FBFDF9', 2.2);
key.position.set(30, 50, 40);
scene.add(key);
const rim = new THREE.DirectionalLight(theme.lightRim || '#B8E655', 0.8);
rim.position.set(-40, 10, -30);
scene.add(rim);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 15;
controls.maxDistance = 160;

const restorationMaterial = new THREE.MeshStandardMaterial({
  color: theme.restoration || '#FBFDF9',
  roughness: 0.35,
  metalness: 0.02,
});
const gumMaterial = new THREE.MeshStandardMaterial({
  color: theme.gingiva || '#D3DFD6',
  roughness: 0.8,
  transparent: true,
  opacity: 0.55,
});
const marginMaterial = new THREE.LineBasicMaterial({ color: theme.margin || '#B45309' });

let root = new THREE.Group();
scene.add(root);
let marginLine = null;
let mode = 'solid';

function clearRoot() {
  scene.remove(root);
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
  });
  root = new THREE.Group();
  scene.add(root);
  marginLine = null;
}

/**
 * Centre the model on the spin pivot and fit the camera to it.
 * `root` is the pivot: it stays at the world origin and only ever rotates, so
 * auto-rotate and OrbitControls both turn the model about its own centre.
 * The offset goes on root's children — moving root itself would put the pivot
 * off-centre and the model would orbit out of view (scanner STLs are rarely
 * near 0,0,0).
 */
function frame(object) {
  const spin = object.rotation.clone();
  object.rotation.set(0, 0, 0);
  object.position.set(0, 0, 0);
  object.updateMatrixWorld(true);
  // With the pivot at identity, world coordinates equal root-local ones.
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  object.children.forEach((child) => child.position.sub(center));
  object.rotation.copy(spin);
  object.updateMatrixWorld(true);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const dist = maxDim * 2.4;
  camera.position.set(0, dist * 0.35, dist);
  camera.near = maxDim / 100;
  camera.far = maxDim * 100;
  camera.updateProjectionMatrix();
  controls.target.set(0, 0, 0);
  controls.minDistance = maxDim * 0.8;
  controls.maxDistance = maxDim * 6;
  controls.update();
}

function applyMode() {
  restorationMaterial.wireframe = mode === 'wire';
  if (marginLine) marginLine.visible = mode === 'margin' || mode === 'solid';
}

/** Procedural molar crown for demo / mock mode (no network, no file). */
function buildDemoCrown() {
  const geo = new THREE.SphereGeometry(10, 96, 64);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = Math.sqrt(v.x * v.x + v.z * v.z);
    const ang = Math.atan2(v.z, v.x);
    // squarish occlusal outline
    const squarish = 1 + 0.08 * Math.cos(4 * ang);
    v.x *= squarish * 1.12;
    v.z *= squarish;
    if (v.y > 0) {
      // flatten the top and carve four cusps + a central fissure
      v.y *= 0.62;
      const cusps = 1.6 * Math.max(0, Math.cos(2 * ang)) * Math.min(1, r / 6);
      const fissure = -2.2 * Math.exp(-(r * r) / 10);
      v.y += (cusps + fissure) * (v.y / 6.2);
    } else {
      // tapered root-ward wall down to the margin
      v.y *= 0.95;
      const taper = 1 - Math.min(0.22, (-v.y / 10) * 0.22);
      v.x *= taper;
      v.z *= taper;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const crown = new THREE.Mesh(geo, restorationMaterial);
  root.add(crown);

  // gingiva / die stump hint
  const gum = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.5, 4, 64, 1, true), gumMaterial);
  gum.position.y = -10.5;
  root.add(gum);

  // margin line loop
  const pts = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    const s = 1 + 0.08 * Math.cos(4 * a);
    pts.push(
      new THREE.Vector3(
        Math.cos(a) * 8.1 * s * 1.12,
        -8.6 + 0.6 * Math.sin(2 * a),
        Math.sin(a) * 8.1 * s,
      ),
    );
  }
  marginLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), marginMaterial);
  root.add(marginLine);
  frame(root);
  applyMode();
  let triangles = geo.index ? geo.index.count / 3 : pos.count / 3;
  post({ type: 'loaded', triangles: Math.round(triangles) });
}

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function loadBase64(format, b64) {
  try {
    clearRoot();
    const buf = base64ToArrayBuffer(b64);
    if (format === 'stl') {
      const geo = new STLLoader().parse(buf);
      geo.computeVertexNormals();
      root.add(new THREE.Mesh(geo, restorationMaterial));
      frame(root);
      applyMode();
      post({ type: 'loaded', triangles: geo.attributes.position.count / 3 });
    } else {
      new GLTFLoader().parse(
        buf,
        '',
        (gltf) => {
          gltf.scene.traverse((o) => {
            if (o.isMesh) o.material = restorationMaterial;
          });
          root.add(gltf.scene);
          frame(root);
          applyMode();
          post({ type: 'loaded' });
        },
        (err) => post({ type: 'error', message: String(err && err.message ? err.message : err) }),
      );
    }
  } catch (e) {
    post({ type: 'error', message: String(e && e.message ? e.message : e) });
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

let autoRotate = true;
controls.addEventListener('start', () => {
  autoRotate = false;
});
function tick() {
  requestAnimationFrame(tick);
  if (autoRotate) root.rotation.y += 0.004;
  controls.update();
  renderer.render(scene, camera);
}
tick();

window.dfViewer = {
  loadBase64,
  loadDemo() {
    clearRoot();
    buildDemoCrown();
  },
  setMode(m) {
    mode = m;
    applyMode();
  },
  reset() {
    root.rotation.set(0, 0, 0);
    frame(root);
  },
};
post({ type: 'ready' });
