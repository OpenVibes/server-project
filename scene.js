// The server, in 3D: a laptop whose keyboard is the twenty-seven apps.
// Everything is built from code here (no model files). main.js feeds it the scroll position `u`,
// measured in screens from the top of the story, and the pixel rectangles of the app tiles.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Vector2, Vector3, Quaternion, Euler, Color, Raycaster,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, BoxGeometry, CylinderGeometry,
  TorusGeometry, TubeGeometry, CatmullRomCurve3, ExtrudeGeometry, ShapeGeometry, Shape, CanvasTexture, DirectionalLight,
  HemisphereLight, PointLight, PMREMGenerator, SRGBColorSpace, NeutralToneMapping, PCFShadowMap, RoomEnvironment,
} from "./vendor/three.js";

const W = 7.2, D = 4.9, H = 0.26;            // the laptop's base
const PITCH = 0.665, KEY = 0.592, KEY_H = 0.27; // the keyboard
const ROWS = [10, 9, 8], WIDE = Math.max(...ROWS), HALF = (WIDE - 1) / 2, SHEET = 6; // keys in each row; faces in a row of the atlas
const PLACE = ROWS.flatMap((n, row) => Array.from({ length: n }, (_, c) => ({ row, col: c - (n - 1) / 2 }))); // col counts from the middle
const FOV = 30;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const backOut = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

function rounded(w, h, r) {
  const s = new Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/** A flat slab lying on the floor: w across, d deep, h tall, with soft edges. */
function slab(w, d, h, r, bevel = 0.03) {
  const g = new ExtrudeGeometry(rounded(w - bevel * 2, d - bevel * 2, Math.max(0.01, r - bevel)), {
    depth: Math.max(0.001, h - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return g;
}

function flat(w, d, r) {
  const g = new ShapeGeometry(rounded(w, d, r), 10);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / d + 0.5);
  return g;
}

function keycap() {
  const b = 0.045, g = new ExtrudeGeometry(rounded(KEY - b * 2, KEY - b * 2, 0.13), {
    depth: KEY_H - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 10,
  });
  g.translate(0, 0, b);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - 0.13 * (p.getZ(i) / KEY_H); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
  g.computeVertexNormals();
  return g;
}

const canvas2d = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
function texture(c, aniso = 8) { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = aniso; return t; }

function boardTexture() {
  const c = canvas2d(1320, 560), x = c.getContext("2d");
  x.fillStyle = "#0c4a37"; x.fillRect(0, 0, 1320, 560);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.lineCap = "round";
  for (let i = 0; i < 240; i++) {
    let px = rnd() * 1320, py = rnd() * 560; const s = 8 + rnd() * 60;
    x.strokeStyle = i % 9 ? "rgba(84,190,146,.34)" : "rgba(214,178,98,.6)"; x.lineWidth = i % 9 ? 2 : 2.6;
    x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 3; k++) { const d = Math.floor(rnd() * 8) * Math.PI / 4; px += Math.cos(d) * s; py += Math.sin(d) * s; x.lineTo(px, py); }
    x.stroke(); x.fillStyle = "rgba(214,178,98,.85)"; x.beginPath(); x.arc(px, py, 3.2, 0, 7); x.fill();
  }
  return texture(c);
}

function blobTexture() {
  const c = canvas2d(128, 128), x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,.95)"); g.addColorStop(0.45, "rgba(0,0,0,.5)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Boxy, the face on the screen. */
function makeFace() {
  const w = 1024, h = 652, c = canvas2d(w, h), x = c.getContext("2d"), tex = texture(c);
  let last = "";
  const draw = ({ lx, ly, open, label }) => {
    const key = [Math.round(lx * 40), Math.round(ly * 40), Math.round(open * 20), label].join();
    if (key === last) return;
    last = key;
    x.fillStyle = "#04100b"; x.fillRect(0, 0, w, h);
    const cx = w / 2 + lx * 95, cy = h / 2 + ly * 60 - (label ? 74 : 10), led = "#3dffa2";
    x.fillStyle = led; x.strokeStyle = led;
    for (const s of [-1, 1]) {
      const eh = Math.max(9, 150 * open), ex = cx + s * 132 - 45 + lx * 26;
      x.beginPath(); x.roundRect(ex, cy - 40 - eh / 2, 90, eh, Math.min(45, eh / 2)); x.fill();
    }
    x.lineWidth = 20; x.lineCap = "round"; x.beginPath();
    x.moveTo(cx - 62, cy + 108); x.quadraticCurveTo(cx, cy + (label ? 176 : 156), cx + 62, cy + 108); x.stroke();
    x.fillStyle = "#ff9f43"; x.beginPath(); x.arc(w - 74, 74, 15, 0, 7); x.fill();
    if (label) { x.fillStyle = "#eafff4"; x.textAlign = "center"; x.font = '650 84px "Mona Sans", sans-serif'; x.fillText(label, w / 2, h - 82); }
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

export async function createScene({ canvas, apps, onPick, onHover }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const small = matchMedia("(max-width: 760px)").matches;
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 120);
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  pm.dispose();

  const sun = new DirectionalLight("#fff6e8", 2.4);
  sun.position.set(-4.5, 9, 5.5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 });
  const sky = new HemisphereLight("#d8fff0", "#0a2b20", 0.5);
  const torch = new PointLight("#f2fff8", 0, 0, 1.4);   // under the desk, the pointer is a torch
  scene.add(sun, sky, torch);

  // ------------------------------------------------------------------ the laptop
  const metal = new MeshStandardMaterial({ color: "#cfd6d2", metalness: 0.72, roughness: 0.36 });
  const metalDark = new MeshStandardMaterial({ color: "#8b9691", metalness: 0.8, roughness: 0.42 });
  const black = new MeshStandardMaterial({ color: "#0a0f0d", metalness: 0.2, roughness: 0.55 });
  const led = new MeshBasicMaterial({ color: "#3dffa2" });
  const laptop = new Group(), deck = new Group(), lid = new Group(), board = new Group(), store = new Group(), shell = new Group();
  scene.add(laptop); laptop.add(deck, board, store, shell); deck.add(lid);
  const mesh = (g, m, parent, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const lay = (g) => g.rotateX(-Math.PI / 2);

  mesh(slab(W, D, 0.12, 0.34, 0.035), metal, deck, 0, H - 0.12);
  mesh(lay(flat(WIDE * PITCH + 0.14, ROWS.length * PITCH + 0.14, 0.17)), black, deck, 0, H + 0.002, -0.68).castShadow = false;
  mesh(lay(flat(2.36, 1.22, 0.1)), new MeshStandardMaterial({ color: "#bcc5c0", metalness: 0.6, roughness: 0.3 }), deck, 0, H + 0.002, 1.56).castShadow = false;
  // the shorter rows end in blank keys, as on any keyboard
  const blanks = new Group(); deck.add(blanks);
  const blankKey = new MeshStandardMaterial({ color: "#1a2621", roughness: 0.6, metalness: 0.15 });
  ROWS.forEach((n, row) => { const end = (WIDE - n) / 2 * PITCH; if (end) for (const s of [-1, 1]) mesh(slab(end - 0.09, KEY, 0.16, 0.1, 0.035), blankKey, blanks, s * (WIDE * PITCH - end) / 2, H - 0.02, -0.68 + (row - 1) * PITCH); });
  const power = mesh(new BoxGeometry(0.34, 0.03, 0.02), led, deck, 2.9, H - 0.06, D / 2 + 0.002);

  lid.position.set(0, H, -D / 2 + 0.07);
  mesh(slab(W, D - 0.1, 0.1, 0.34, 0.03), metal, lid, 0, 0.004, (D - 0.1) / 2);
  const inner = (g) => g.rotateX(Math.PI / 2);
  mesh(inner(flat(W - 0.12, D - 0.22, 0.29)), black, lid, 0, 0.001, (D - 0.1) / 2).castShadow = false;
  const face = makeFace();
  const screen = new Mesh(inner(flat(W - 0.42, D - 0.54, 0.16)), new MeshBasicMaterial({ map: face.tex, toneMapped: false }));
  screen.position.set(0, -0.003, (D - 0.1) / 2 + 0.02); lid.add(screen);
  mesh(new CylinderGeometry(0.075, 0.075, 4.6, 20).rotateZ(Math.PI / 2), metalDark, deck, 0, H + 0.01, -D / 2 + 0.05);

  // the bottom: a tray
  mesh(slab(W, D, 0.15, 0.34, 0.04), metal, shell);
  mesh(lay(flat(W - 0.36, D - 0.36, 0.22)), new MeshStandardMaterial({ color: "#24302b", metalness: 0.5, roughness: 0.6 }), shell, 0, 0.152).castShadow = false;
  for (let i = 0; i < 9; i++) mesh(new BoxGeometry(0.06, 0.012, 1.1), black, shell, -1.6 + i * 0.4, 0.158, -1.1);

  // the middle: the board, the GPU and its cooling
  const pcb = mesh(slab(6.5, 2.75, 0.06, 0.12, 0.012), new MeshStandardMaterial({ color: "#0b3f2f", roughness: 0.6, metalness: 0.2 }), board, 0, 0.05, -0.75);
  mesh(lay(flat(6.46, 2.71, 0.11)), new MeshStandardMaterial({ map: boardTexture(), roughness: 0.55, metalness: 0.25 }), board, 0, 0.112, -0.75).castShadow = false;
  const chipMat = new MeshStandardMaterial({ color: "#121816", roughness: 0.45, metalness: 0.3 });
  const gpu = new Group(); gpu.position.set(0.85, 0.11, -0.6); board.add(gpu);
  mesh(slab(1.18, 1.18, 0.06, 0.05, 0.012), chipMat, gpu);
  const die = mesh(slab(0.7, 0.7, 0.05, 0.03, 0.01), new MeshPhysicalMaterial({ color: "#7e8f88", metalness: 0.9, roughness: 0.16, emissive: "#3dffa2", emissiveIntensity: 0 }), gpu, 0, 0.055);
  for (let i = 0; i < 8; i++) { const a = i < 4 ? [-0.92, -0.45 + (i % 4) * 0.31] : [-0.45 + (i % 4) * 0.31, 0.86]; mesh(slab(i < 4 ? 0.34 : 0.24, i < 4 ? 0.24 : 0.34, 0.05, 0.02, 0.008), chipMat, gpu, ...[a[0], 0, a[1]]); }
  mesh(slab(0.86, 0.72, 0.07, 0.04, 0.012), chipMat, board, -1.05, 0.11, -0.75);
  mesh(slab(0.46, 0.4, 0.05, 0.03, 0.01), new MeshStandardMaterial({ color: "#a9b5af", metalness: 0.85, roughness: 0.25 }), board, -1.05, 0.17, -0.75);
  const copper = new MeshStandardMaterial({ color: "#d58a55", metalness: 0.95, roughness: 0.28 });
  for (const dz of [0, 0.16]) mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(-2.55, 0.25, -1.75 + dz), new Vector3(-1.5, 0.25, -1.45 + dz), new Vector3(0, 0.25, -1.42 + dz), new Vector3(1.5, 0.25, -1.45 + dz), new Vector3(2.55, 0.25, -1.75 + dz)]), 60, 0.055, 10), copper, board);
  const fans = [];
  for (const s of [-1, 1]) {
    const f = new Group(); f.position.set(s * 2.45, 0.12, -0.55); board.add(f);
    mesh(new CylinderGeometry(0.72, 0.72, 0.1, 48), black, f, 0, 0.03);
    mesh(new TorusGeometry(0.72, 0.035, 10, 60).rotateX(Math.PI / 2), metalDark, f, 0, 0.09);
    const rotor = new Group(); f.add(rotor);
    mesh(new CylinderGeometry(0.2, 0.2, 0.1, 28), metalDark, rotor, 0, 0.12);
    for (let i = 0; i < 13; i++) { const b = mesh(new BoxGeometry(0.46, 0.015, 0.11), metalDark, rotor); b.rotation.order = "YXZ"; b.rotation.set(0.6, (i / 13) * Math.PI * 2, 0); b.position.set(Math.cos(b.rotation.y) * 0.42, 0.11, -Math.sin(b.rotation.y) * 0.42); }
    fans.push(rotor);
  }

  // underneath: the battery and the disk
  const cell = new MeshStandardMaterial({ color: "#1b2421", roughness: 0.7, metalness: 0.15 });
  for (let i = 0; i < 3; i++) mesh(slab(1.42, 1.55, 0.12, 0.08, 0.02), cell, store, -2.3 + i * 1.52, 0.04, 1.2);
  const disk = new Group(); disk.position.set(0.5, 0.05, -0.85); store.add(disk);
  mesh(slab(2.9, 0.92, 0.06, 0.04, 0.012), new MeshStandardMaterial({ color: "#0b3f2f", roughness: 0.55, metalness: 0.2 }), disk);
  for (let i = 0; i < 3; i++) mesh(slab(0.72, 0.68, 0.07, 0.03, 0.012), chipMat, disk, -0.98 + i * 0.86, 0.06);
  mesh(new BoxGeometry(0.14, 0.03, 0.72), new MeshStandardMaterial({ color: "#d9b25f", metalness: 0.95, roughness: 0.3 }), disk, 1.4, 0.05);
  const diskLed = mesh(new BoxGeometry(0.09, 0.03, 0.09), new MeshBasicMaterial({ color: "#ff9f43" }), disk, 1.18, 0.08, -0.3);

  let floor = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.42 }));
  floor.position.y = -0.01; floor.receiveShadow = true; scene.add(floor);
  let floorTone = 0.42;
  if (!shadowsWork()) {   // seen in Safari on iPhone: every shadow lookup says "dark"
    renderer.shadowMap.enabled = false; sun.castShadow = false;
    const c = canvas2d(512, 384), x = c.getContext("2d");
    x.shadowColor = "#000"; x.shadowBlur = 46; x.shadowOffsetX = 1000; x.beginPath(); x.roundRect(76 - 1000, 72, 360, 240, 26); x.fill();
    scene.remove(floor);
    floor = new Mesh(new PlaneGeometry(W * 1.44, D * 1.62).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }));
    floor.position.set(0.3, -0.01, -0.15); floor.renderOrder = -2; floorTone = 0.62; scene.add(floor);
  }
  /** Draw nothing but the empty floor: it must come out clear. */
  function shadowsWork() {
    const seen = scene.children.filter((o) => o !== floor && !o.isLight && o.visible), gl = renderer.getContext(), px = new Uint8Array(4);
    for (const o of seen) o.visible = false;
    renderer.setSize(16, 16, false); camera.position.set(0, 9, 0.01); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera); gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (const o of seen) o.visible = true;
    return px[3] < 12;
  }

  // ------------------------------------------------------------------ the keys
  const atlas = new Image(); atlas.src = "assets/keys.webp"; await atlas.decode();
  const capGeo = keycap(), faceGeo = flat(KEY * 0.83, KEY * 0.83, 0.12), blob = blobTexture();
  const blobGeo = new PlaneGeometry(KEY * 1.75, KEY * 1.75);
  const keys = apps.map((app, i) => {
    const c = canvas2d(256, 256); c.getContext("2d").drawImage(atlas, (i % SHEET) * 256, Math.floor(i / SHEET) * 256, 256, 256, 0, 0, 256, 256);
    const g = new Group();
    const side = new MeshPhysicalMaterial({ color: new Color(app.edge), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    const top = new MeshBasicMaterial({ map: texture(c), toneMapped: false });   // true icon colours; shaded by hand in pose()
    const body = new Mesh(capGeo, side); body.castShadow = body.receiveShadow = true;
    const art = new Mesh(faceGeo, top); art.position.z = KEY_H + 0.0015;
    const shade = new Mesh(blobGeo, new MeshBasicMaterial({ map: blob, transparent: true, opacity: 0, depthWrite: false }));
    shade.position.set(0, -0.12, -0.12); shade.renderOrder = -1;
    g.add(shade, body, art); scene.add(g);
    body.userData.i = art.userData.i = i;
    const { col, row } = PLACE[i];
    return {
      app, g, body, art, side, top, shade, col, row,
      home: new Vector3(col * PITCH, H - 0.06, -0.68 + (row - 1) * PITCH),
      stagger: clamp((Math.hypot(col, (row - 1) * 1.4) / (HALF - 0.1)) * 0.75 + ((i * 37) % 11) / 44),
      spin: ((i * 53) % 7) / 7 - 0.5,
      lift: 0, tx: 0, ty: 0, dim: 0, press: 0, gone: 0, ox: 0, oy: 0, oz: 0,
    };
  });

  // ------------------------------------------------------------------ the private network
  const net = new Group(); scene.add(net);
  const logo = canvas2d(256, 200), lx = logo.getContext("2d");
  lx.fillStyle = lx.strokeStyle = "#0f7a53"; lx.lineWidth = 14; lx.lineCap = "round";
  for (const x of [66, 158]) { lx.beginPath(); lx.roundRect(x, 34, 32, 62, 16); lx.fill(); }
  lx.beginPath(); lx.moveTo(100, 132); lx.quadraticCurveTo(128, 158, 156, 132); lx.stroke();
  const badge = new Mesh(lay(new PlaneGeometry(1.5, 1.17)), new MeshBasicMaterial({ map: texture(logo), transparent: true }));
  badge.position.set(0, 0.107, (D - 0.1) / 2); lid.add(badge);
  const glass = (id, w, h) => {
    const c = canvas2d(Math.round(w * 300), Math.round(h * 300)), x = c.getContext("2d");
    x.fillStyle = "#06261b"; x.fillRect(0, 0, c.width, c.height);
    if (id === "agents") { x.strokeStyle = "#3dffa2"; x.lineWidth = 13; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(36, 46); x.lineTo(70, 78); x.lineTo(36, 110); x.moveTo(82, 114); x.lineTo(126, 114); x.stroke(); return texture(c); }
    const n = id === "phone" ? 3 : id === "ipad" ? 4 : 6, cell = c.width / (n + 0.4);
    for (let i = 0; i < apps.length; i++) { const px = cell * 0.3 + (i % n) * cell, py = cell * 0.4 + Math.floor(i / n) * cell * 1.05; if (py + cell * 0.8 < c.height) { x.save(); x.beginPath(); x.roundRect(px, py, cell * 0.8, cell * 0.8, cell * 0.18); x.clip(); x.drawImage(atlas, (i % SHEET) * 256, Math.floor(i / SHEET) * 256, 256, 256, px, py, cell * 0.8, cell * 0.8); x.restore(); } }
    return texture(c);
  };
  const RING = 5.2;
  const ring = new Mesh(new TorusGeometry(RING, 0.022, 8, 160).rotateX(Math.PI / 2), led); net.add(ring);
  const nodeAt = (deg, r) => new Vector3(Math.cos(deg * Math.PI / 180) * r, 0.05, Math.sin(deg * Math.PI / 180) * r);
  const devices = [["mac", 190, 1.7, 1.1], ["ipad", 246, 1.05, 1.36], ["phone", 296, 0.62, 1.2], ["agents", 356, 0.9, 0.78]].map(([id, deg, w, h]) => {
    const p = nodeAt(deg, RING), o = new Mesh(slab(w, h, 0.07, 0.08, 0.02).rotateX(Math.PI / 2), metal); o.position.copy(p).setY(h / 2 + 0.05); net.add(o);
    const s = new Mesh(flat(w - 0.09, h - 0.09, 0.05), new MeshBasicMaterial({ map: glass(id, w - 0.09, h - 0.09), toneMapped: false })); s.position.set(0, 0, 0.073); o.add(s);
    return { id, p, o, h };
  });
  const outside = [["internet", 98, 7.7], ["wifi", 46, 7.7]].map(([id, deg, r]) => {
    const p = nodeAt(deg, r), o = new Mesh(new CylinderGeometry(0.17, 0.17, 0.15, 28), new MeshBasicMaterial({ color: "#ff9f43" })); o.position.copy(p); net.add(o);
    return { id, p, o, stop: nodeAt(deg, RING + 0.1) };
  });
  const dotGeo = new CylinderGeometry(0.06, 0.06, 0.05, 16);
  const packets = devices.flatMap((d, k) => [0, 1, 2].map((n) => { const o = new Mesh(dotGeo, led); net.add(o); return { o, from: d.p, to: d.p.clone().multiplyScalar(0.42), at: n / 3 + k * 0.13, back: n === 1 }; }));
  const refused = outside.map((d, k) => { const o = new Mesh(dotGeo, outside[0].o.material); net.add(o); return { o, from: d.p, to: d.stop, at: k * 0.4 }; });

  // ------------------------------------------------------------------ state
  const view = { w: 1, h: 1, aspect: 1, tall: false };
  let offX = 0, offY = 0, slots = [], u = 0, uS = 0, born = 0, running = false, raf = 0, last = 0, hover = -1, opened = -1, label = "", nextBlink = 2.5, blink = 1;
  let filter = null, onFrame = () => {}, slow = 0, frames = 0;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0, inside: false }, tile = { x: 0, y: 0 };
  const ray = new Raycaster(), v2 = new Vector2(), v = new Vector3(), v1 = new Vector3(), q = new Quaternion(), q1 = new Quaternion(), e = new Euler(), sc = new Vector3(), target = new Vector3();
  const lightDir = new Vector3(-0.3, 0.72, 0.62).normalize(), camA = new Vector3(), camB = new Vector3(), tgtA = new Vector3(), tgtB = new Vector3();
  const faceUp = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
  const tan = Math.tan((FOV * Math.PI) / 360);
  const fit = (width, share, height, hshare) => Math.max(width / share / (2 * tan * view.aspect), height / hshare / (2 * tan));

  let room = { top: 0, bottom: 1, share: 0.5 }, seatD = 14, seatEl = 0.44, seatY = 0;
  function resize(w, h, space = room, tall = view.tall) {
    room = space; view.tall = tall;
    Object.assign(view, { w, h, aspect: w / h });
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.clearViewOffset(); camera.updateProjectionMatrix();
    seat();
  }

  /** Sit the open laptop in the space the page left for it: `room` is {top, bottom} in pixels. */
  function seat() {
    const el = view.tall ? 0.5 : 0.44, r = W / 2, back = -D / 2 - 1.24, tip = H + 4.6;
    const points = [[-r, tip, back], [r, tip, back], [-r, 0, D / 2], [r, 0, D / 2]];
    const measureAt = (d) => {
      tgtA.set(0, 1.6, 0); camera.position.set(0, Math.sin(el), Math.cos(el)).multiplyScalar(d).add(tgtA); camera.lookAt(tgtA); camera.updateMatrixWorld();
      const y = [], x = []; for (const p of points) { v.set(...p).project(camera); x.push(v.x); y.push((0.5 - v.y * 0.5) * view.h); }
      return { top: Math.min(...y), bottom: Math.max(...y), wide: (Math.max(...x) - Math.min(...x)) / 2 };
    };
    let near = 8, far = 60;
    for (let i = 0; i < 24; i++) { const d = (near + far) / 2, m = measureAt(d); if (m.bottom - m.top > room.bottom - room.top || m.wide > room.share) near = d; else far = d; }
    const m = measureAt(far), spare = room.bottom - room.top - (m.bottom - m.top);
    seatD = far; seatEl = el; seatY = m.top - (room.top + spare * (view.tall ? 0.5 : 0.35));
  }

  function pose(dt, time) {
    const age = time - born;
    const boot = clamp((age - 0.15) / 1.15), opening = 1 - Math.pow(1 - boot, 4);
    const fly = clamp((uS - 0.12) / 1.12), back = clamp((uS - 2.5) / 0.95);
    const under = ramp(2.55, 3.4, uS), explode = ramp(3.25, 3.95, uS) * (1 - ramp(5.95, 6.45, uS)), shut = ramp(6.05, 6.6, uS);
    const stepAI = ramp(4.2, 4.6, uS), stepDisk = ramp(5.05, 5.45, uS), stepNet = ramp(5.95, 6.5, uS);
    const sway = 1 - ramp(0.1, 0.8, uS) + under;

    // camera: A looks at the desk, B looks underneath
    const dA = seatD, elA = seatEl, hA = 2 * dA * tan;
    tgtA.set(0, 1.6, 0);
    camA.set(0, Math.sin(elA), Math.cos(elA)).multiplyScalar(dA).add(tgtA);
    const steps4 = (a, b, c, d) => lerp(lerp(lerp(a, b, stepAI), c, stepDisk), d, stepNet);
    const wide = steps4(9.2, 8.8, 8.8, 14.6), high = steps4(11, 6.4, 6.4, 9.6);
    const dB = view.tall ? fit(wide, 1.02, high, 0.5) : fit(wide, 0.55, high, 0.84);
    const elB = steps4(0.4, 0.8, 0.74, 0.56), hB = 2 * dB * tan;
    tgtB.set(0, steps4(1.5, -0.35, -1.35, 0.1), 0);
    camB.set(0, Math.sin(elB), Math.cos(elB)).multiplyScalar(dB).add(tgtB);
    offX = view.tall ? 0 : -view.w * 0.2 * under; offY = lerp(seatY, view.h * (view.tall ? 0.2 : -0.02), under);
    camera.setViewOffset(view.w, view.h, offX, offY, view.w, view.h);
    camera.position.lerpVectors(camA, camB, under); target.lerpVectors(tgtA, tgtB, under);
    camera.lookAt(target); camera.updateMatrixWorld();

    // laptop
    const away = ramp(0.08, 1.05, uS) * (1 - ramp(2.6, 3.4, uS));
    laptop.position.set(0, -away * hA * 1.15, -away * 2);
    const yaw = lerp(0, steps4(-0.5, -0.28, -0.52, -0.42), under);
    laptop.rotation.set(-away * 0.55 + ptr.sy * 0.035 * sway, yaw + ptr.sx * 0.12 * sway + (1 - opening) * 0.5, 0);
    const lidAngle = lerp(1.86, 2.12, under) * opening * (1 - ramp(0.2, 1, uS) * (1 - under) * 0.55) * (1 - shut);
    lid.rotation.x = -lidAngle;
    const out = hB * 1.25;   // each step lifts one more layer out of the picture
    deck.position.y = explode * (1.55 + stepAI * out); board.position.y = explode * (0.12 + stepDisk * out); store.position.y = -explode * 1.25; shell.position.y = -explode * 2.45;
    const up = stepDisk * explode; disk.position.set(0.5 - up * 0.3, 0.05 + up * 1.15, -0.85 + up * 0.5); disk.rotation.set(up * 0.35, up * 0.2, 0); disk.scale.setScalar(1 + up * 0.4);
    blanks.position.y = -shut * 0.17;   // like the keys, they go down with the lid
    board.visible = store.visible = explode > 0.004;
    laptop.updateMatrixWorld(true);
    for (const [k, r] of fans.entries()) r.rotation.y += dt * (k ? -1 : 1) * (2 + 16 * stepAI * (1 - stepDisk));
    die.material.emissiveIntensity = stepAI * (1 - stepDisk) * (0.75 + 0.35 * Math.sin(time * 4));
    diskLed.visible = Math.sin(time * 17) + Math.sin(time * 7.3) > -0.2;

    // light
    floor.material.opacity = floorTone * (1 - ramp(0.1, 0.7, uS)); floor.visible = floor.material.opacity > 0.01;
    sun.intensity = lerp(2.4, 1.05, under); sky.intensity = lerp(0.5, 0.25, under); scene.environmentIntensity = lerp(0.62, 0.34, under);
    torch.intensity = under * 46;
    if (under > 0.01) {
      const px = ptr.inside ? ptr.sx : 0.3, py = ptr.inside ? ptr.sy : -0.25;
      v.set(px, -py, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(dB * 0.74).add(camera.position); torch.position.copy(v);
    }

    // screen
    nextBlink -= dt; if (nextBlink < 0) nextBlink = 2.2 + Math.random() * 3.5;
    blink = nextBlink < 0.16 ? Math.abs(nextBlink - 0.08) / 0.08 : 1;
    const lookX = hover >= 0 && uS < 0.5 ? keys[hover].col / HALF : ptr.sx, lookY = hover >= 0 && uS < 0.5 ? 1 : ptr.sy;
    face.draw({ lx: clamp(lookX, -1, 1), ly: clamp(lookY, -1, 1), open: blink * clamp((age - 0.75) / 0.3) * (1 - shut), label });
    screen.visible = lidAngle > 0.05;

    // keys
    const d0 = 12, px2w = (2 * d0 * tan) / view.h;
    for (const [i, k] of keys.entries()) {
      const s = slots[i];
      const f = clamp(fly * 1.55 - k.stagger * 0.55), b = clamp(back * 1.55 - (1 - k.stagger) * 0.55);
      const p = f * f * (3 - 2 * f) * (1 - b * b * (3 - 2 * b));
      const isHover = hover === i, off = filter && !filter.has(k.app.id) ? 1 : 0;
      k.lift = damp(k.lift, isHover ? 1 : 0, 13, dt); k.dim = damp(k.dim, off, 9, dt);
      k.press = damp(k.press, 0, 11, dt); k.gone = damp(k.gone, opened === i ? 1 : 0, opened === i ? 16 : 10, dt);
      k.tx = damp(k.tx, isHover && p > 0.5 ? tile.x : 0, 12, dt); k.ty = damp(k.ty, isHover && p > 0.5 ? tile.y : 0, 12, dt);
      // the others get pushed aside when one opens
      let ox = 0, oy = 0, oz = 0;
      if (opened >= 0 && opened !== i && s && slots[opened]) { const dx = s.x - slots[opened].x, dy = s.y - slots[opened].y, m = Math.hypot(dx, dy) || 1, z = Math.min(1, 260 / m); ox = (dx / m) * 70 * z; oy = (dy / m) * 70 * z; oz = -1.6; }
      k.ox = damp(k.ox, ox, 7, dt); k.oy = damp(k.oy, oy, 7, dt); k.oz = damp(k.oz, oz, 7, dt);

      // on the keyboard
      const drop = clamp((age - 0.7 - (k.col + HALF) * 0.05 - k.row * 0.07) / 0.55), wave = explode * (1 - stepAI) * Math.max(0, Math.sin(time * 2.6 - k.col * 0.55 - k.row * 0.8)) * 0.16;
      v.copy(k.home); v.y += (1 - backOut(drop)) * 2.4 + k.lift * 0.13 - k.press * 0.12 + wave - shut * 0.24;
      deck.localToWorld(v); q.copy(laptop.quaternion).multiply(faceUp); sc.setScalar(Math.max(0.001, clamp(drop * 4)) * (1 - k.gone));

      if (p > 0 && s) {
        // in the grid, facing you
        const depth = d0 - k.oz - k.lift * 0.95 + k.press * 0.8 + k.dim * 1.5, px = px2w * (depth / d0);   // moving in depth must not move it off its label
        v1.set((s.x + k.ox + offX - view.w / 2) * px, -(s.y + k.oy + offY - view.h / 2) * px, -depth).applyMatrix4(camera.matrixWorld);
        e.set(-0.2 * (1 - k.lift * 0.6) + k.ty * 0.5, 0.14 * (1 - k.lift) + k.tx * 0.58, 0); q1.setFromEuler(e).premultiply(camera.quaternion);
        const size = (s.size * px2w) / KEY;
        const arc = Math.sin(p * Math.PI);
        v.lerp(v1, p); v.addScaledVector(v2w(camera, k.spin * 2, 0.4, 2.2), arc);
        q.slerp(q1, p); e.set(arc * k.spin * 3.4, arc * k.spin * -4.2, arc * k.spin * 1.4); q.multiply(q1.setFromEuler(e));
        sc.setScalar(lerp(sc.x, size * (1 - k.gone) * (1 - k.dim * 0.12), p));
      }
      k.g.position.copy(v); k.g.quaternion.copy(q); k.g.scale.copy(sc); k.g.visible = sc.x > 0.004;
      k.shade.material.opacity = 0.55 * p * (1 - k.dim) * (1 - k.gone); k.shade.visible = p > 0.05;
      k.body.castShadow = p < 0.4;
      const tone = 1 - k.dim * 0.8; v.set(0, 0, 1).applyQuaternion(q);
      k.top.color.setScalar(tone * (0.62 + 0.4 * clamp(v.dot(lightDir) * 1.15)) * (1 - under * 0.12)); k.side.color.set(k.app.edge).multiplyScalar(tone);
      k.p = p;
    }

    // network
    net.visible = stepNet > 0.01;
    if (net.visible) {
      net.position.y = laptop.position.y; net.rotation.y = -0.42 + ptr.sx * 0.05; net.scale.setScalar(lerp(0.6, 1, stepNet));
      for (const k of packets) { const t = (time * 0.42 + k.at) % 1, m = k.back ? 1 - t : t; k.o.position.lerpVectors(k.from, k.to, m); k.o.scale.setScalar(Math.sin(t * Math.PI) * stepNet); }
      for (const k of refused) { const t = (time * 0.5 + k.at) % 1, m = t < 0.6 ? t / 0.6 : 1 - (t - 0.6) * 1.1; k.o.position.lerpVectors(k.from, k.to, clamp(m)); k.o.scale.setScalar(t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4)); }
      for (const d of devices) d.o.quaternion.copy(camera.quaternion).premultiply(q1.setFromEuler(e.set(0, -net.rotation.y, 0)));
    }
    return { stepAI, stepDisk, stepNet, explode };
  }
  const tmp = new Vector3();
  const v2w = (cam, x, y, z) => tmp.set(x, y, z).applyQuaternion(cam.quaternion);

  // points on the model that page labels follow
  const anchors = {
    gpu: () => die.getWorldPosition(new Vector3()), disk: () => disk.getWorldPosition(new Vector3()),
    ...Object.fromEntries([...devices, ...outside].map((d) => [d.id, () => { const p = d.o.getWorldPosition(new Vector3()); return p.addScaledVector(camera.up, (d.h || 0) * 0.5); }])),
  };
  const project = (id) => { const p = anchors[id]().project(camera); return { x: (p.x * 0.5 + 0.5) * view.w, y: (0.5 - p.y * 0.5) * view.h }; };

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const t = now / 1000, dt = Math.min(0.05, t - last || 0.016), real = t - last; last = t;
    if (!born) born = t;
    uS = Math.abs(u - uS) < 0.0004 ? u : damp(uS, u, 9, dt);
    ptr.sx = damp(ptr.sx, ptr.x, 5, dt); ptr.sy = damp(ptr.sy, ptr.y, 5, dt);
    const state = pose(dt, t);
    renderer.render(scene, camera);
    onFrame(uS, state);
    // too slow for this device: draw fewer pixels
    if (++frames > 40 && real < 0.2) { slow = slow * 0.95 + (real > 0.026 ? 0.05 : 0); if (slow > 0.6 && dpr > 1) { dpr = Math.max(1, dpr * 0.75); slow = 0; frames = 0; resize(view.w, view.h); } }
  }

  const pick = (x, y) => {
    if (uS > 0.35) return -1;
    v2.set((x / view.w) * 2 - 1, 1 - (y / view.h) * 2); ray.setFromCamera(v2, camera);
    const hit = ray.intersectObjects(keys.map((k) => k.body), false)[0];
    return hit ? hit.object.userData.i : -1;
  };

  return {
    resize, project, shadows: renderer.shadowMap.enabled,
    set onFrame(f) { onFrame = f; },
    setSlots(s) { slots = s; },
    setScroll(x, jump) { u = x; if (jump) uS = x; },
    pointer(x, y, inside) { ptr.x = (x / view.w) * 2 - 1; ptr.y = (y / view.h) * 2 - 1; ptr.inside = inside; if (!inside) ptr.x = ptr.y = 0; },
    hoverAt(x, y) { const i = pick(x, y); this.hover(i, 0, 0); return i; },
    hover(i, x = 0, y = 0) { if (i !== hover) { hover = i; label = i >= 0 ? keys[i].app.name : ""; onHover?.(i); } tile.x = x; tile.y = y; },
    press(i) { if (i >= 0) keys[i].press = 1.4; },
    clickAt(x, y) { const i = pick(x, y); if (i >= 0) { this.press(i); onPick(i, this.rectOf(i)); } return i; },
    /** Where a key is on screen right now. */
    rectOf(i) {
      const g = keys[i].g, c = g.position.clone().project(camera), size = (KEY * g.scale.x * view.h) / (2 * tan * g.position.distanceTo(camera.position));
      const z = size || 60; return { left: (c.x * 0.5 + 0.5) * view.w - z / 2, top: (0.5 - c.y * 0.5) * view.h - z / 2, width: z, height: z };
    },
    open(i) { opened = i; if (i >= 0) hover = -1; },
    filter(ids) { filter = ids && new Set(ids); },
    start() { if (!running) { running = true; last = performance.now() / 1000; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
