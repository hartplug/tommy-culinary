// Every dish on the table, modelled in code. Each returns a group and the parts it comes apart into.
import * as THREE from 'three';

const { Vector3, Color, Group, Mesh } = THREE;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + rnd() * (b - a);
const TAU = Math.PI * 2;

// Smooth noise, used for lumps, char and marbling.
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
function noise(x, y, z) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const row = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const rough = (x, y, z) => noise(x, y, z) * 0.65 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.35;
const step = (a, b, v) => ease(Math.min(1, Math.max(0, (v - a) / (b - a))));

const mat = (color, roughness = 0.6, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const painted = (roughness = 0.6, more = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide, ...more });

/** Moves every point, then colours it. */
function shape(geo, move, tint) {
  const p = geo.attributes.position; const v = new Vector3(); const c = new Color(); const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (tint) { c.set(tint(v)); c.toArray(colors, i * 3); }
    if (move) { move(v); p.setXYZ(i, v.x, v.y, v.z); }
  }
  if (tint) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
const blend = (a, b, t) => new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t)));
const mesh = (geo, material, x = 0, y = 0, z = 0) => { const m = new Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const lathe = (points, segments = 72) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);
const lump = (r, amount, freq, tint, squash = [1, 1, 1], offset = rnd() * 50) => shape(new THREE.SphereGeometry(r, 40, 28), (v) => { v.multiplyScalar(1 + (rough(v.x * freq + offset, v.y * freq, v.z * freq) - 0.5) * amount); v.set(v.x * squash[0], v.y * squash[1], v.z * squash[2]); }, tint);
/** Rounds off an outline drawn with a few points. */
const soft = (points) => new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36).map((p) => [Math.max(0.001, p.x), p.y]);
const disc = (r, height, tint, rings = 30) => shape(new THREE.RingGeometry(0.001, r, 84, rings).rotateX(-Math.PI / 2), (v) => { v.y += height(v.x, v.z); }, tint);
/** A round slice with soft edges. */
const slice = (r, h, tint) => shape(lathe([[0.001, 0], [r * 0.85, 0], [r * 0.97, h * 0.2], [r, h * 0.5], [r * 0.97, h * 0.8], [r * 0.85, h], [r * 0.6, h], [r * 0.3, h], [0.001, h]], 36), null, tint);

function scatter(geo, material, count, place) {
  const m = new THREE.InstancedMesh(geo, material, count); const o = new THREE.Object3D(); const c = new Color();
  for (let i = 0; i < count; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); const tint = place(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (tint) m.setColorAt(i, c.set(tint)); }
  m.castShadow = m.receiveShadow = true;
  return m;
}
const grain = () => new THREE.CapsuleGeometry(0.02, 0.085, 3, 6);

function leaf(length, width, color, bend = 0.25) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(width, length * 0.25, width * 0.9, length * 0.75, 0, length); s.bezierCurveTo(-width * 0.9, length * 0.75, -width, length * 0.25, 0, 0);
  const geo = shape(new THREE.ShapeGeometry(s, 14).rotateX(-Math.PI / 2), (v) => { v.y += Math.abs(v.x) * 0.45 + Math.sin(-v.z / length * Math.PI) * bend * length; }, (v) => blend(color, '#8fbf4d', Math.abs(v.x) < width * 0.06 ? 0.7 : 0));
  return mesh(geo, painted(0.45));
}

const WHITE = '#f7f8fa', COBALT = '#1d3fb0';
/** Enamelware: white with a blue rim, on tables all over Nigeria. */
function enamel(r, depth = 0.22) {
  const g = new Group();
  g.add(mesh(lathe([[0.001, 0.03], [r * 0.62, 0.03], [r * 0.72, 0.07], [r * 0.8, depth * 0.8], [r * 0.97, depth], [r, depth + 0.015], [r * 0.97, depth - 0.035], [r * 0.78, depth * 0.55], [r * 0.7, 0], [0.001, 0]]), mat(WHITE, 0.16, { side: THREE.DoubleSide })));
  const rim = mesh(new THREE.TorusGeometry(r * 0.985, 0.034, 12, 96), mat(COBALT, 0.2), 0, depth + 0.004); rim.rotation.x = Math.PI / 2; g.add(rim);
  return g;
}

const part = (name, up, objects, side = 1) => { const g = new Group(); g.add(...objects); return { name, up, side, group: g }; };
const dish = (base, parts) => { const g = new Group(); g.add(...base, ...parts.map((p) => p.group)); return { group: g, parts }; };

function jollof() {
  const R = 1.0, H = 0.62;
  const top = (r) => H * Math.pow(Math.max(0, 1 - (r / R) ** 2), 0.65);
  const heap = mesh(disc(R, (x, z) => top(Math.hypot(x, z)) - 0.02, () => '#a82c08'), painted(0.7), 0, 0.05, 0);
  const rice = scatter(grain(), mat('#ffffff', 0.5), 2600, (o) => {
    const [a, r] = [rnd() * TAU, Math.sqrt(rnd()) * R * 1.02];
    o.position.set(Math.cos(a) * r, 0.05 + top(r) + between(-0.01, 0.03), Math.sin(a) * r); o.rotation.set(between(1.1, 2), rnd() * TAU, between(-0.4, 0.4));
    return blend('#c93a0e', '#ea6f1c', rnd());
  });
  const peas = scatter(new THREE.SphereGeometry(0.045, 12, 10), mat('#5c9c33', 0.4), 26, (o) => { const [a, r] = [rnd() * TAU, Math.sqrt(rnd()) * 0.85]; o.position.set(Math.cos(a) * r, 0.09 + top(r), Math.sin(a) * r); });
  const plantain = Array.from({ length: 7 }, (_, i) => {
    const m = mesh(slice(0.25, 0.085, (v) => blend('#f2a51f', '#7d3a0c', step(0.13, 0.26, Math.hypot(v.x, v.z)) * 0.75 + (rough(v.x * 9 + i, 1, v.z * 9) > 0.62 ? 0.4 : 0))), painted(0.32));
    const a = 0.25 + i * 0.27; m.position.set(Math.cos(a) * 1.13, 0.2 + (i % 2) * 0.05, Math.sin(a) * 1.13); m.scale.x = 1.35; m.rotation.set(0.35 * Math.sin(a), -a + 0.6, -0.4 * Math.cos(a)); return m;
  });
  const leg = new Group();
  leg.add(mesh(shape(lathe(soft([[0.001, -0.62], [0.2, -0.56], [0.33, -0.36], [0.36, -0.12], [0.28, 0.14], [0.15, 0.36], [0.1, 0.5], [0.001, 0.52]]), 48), (v) => { const n = 1 + (rough(v.x * 5, v.y * 5, v.z * 5) - 0.5) * 0.16; v.x *= n; v.z *= n; }, (v) => blend('#b85a18', '#4a1c08', step(0.4, 0.75, rough(v.x * 6 + 4, v.y * 4, v.z * 6)))), painted(0.3)));
  leg.add(mesh(new THREE.CapsuleGeometry(0.055, 0.34, 6, 14), mat('#f1e3cb', 0.5), 0, 0.62, 0), mesh(new THREE.SphereGeometry(0.085, 14, 12), mat('#f1e3cb', 0.5), 0.03, 0.82, 0));
  leg.position.set(-0.55, 0.62, 0.35); leg.rotation.set(0.95, 0.2, 1.15);
  return dish([enamel(1.75)], [part('Jollof rice', 0.55, [heap, rice, peas], -1), part('Fried plantain', 1.25, plantain), part('Grilled chicken', 1.75, [leg], -1)]);
}

function egusi() {
  const bowl = new Group();
  bowl.add(mesh(lathe([[0.001, 0.05], [0.5, 0.05], [0.85, 0.22], [1.08, 0.55], [1.16, 0.74], [1.2, 0.75], [1.16, 0.7], [1.0, 0.36], [0.8, 0.12], [0.52, 0], [0.001, 0]]), mat(WHITE, 0.16, { side: THREE.DoubleSide })));
  const rim = mesh(new THREE.TorusGeometry(1.18, 0.034, 12, 90), mat(COBALT, 0.2), 0, 0.75, 0); rim.rotation.x = Math.PI / 2; bowl.add(rim); bowl.position.set(-0.55, 0, 0.1);
  const high = (x, z) => 0.6 + (rough(x * 4, 3, z * 4) - 0.5) * 0.2;
  const soup = mesh(disc(1.09, high, (v) => blend(blend('#e39a1e', '#c4560f', step(0.35, 0.65, rough(v.x * 3, 8, v.z * 3))), '#f3cf6b', step(0.55, 0.72, rough(v.x * 8, 5, v.z * 8)))), painted(0.25));
  const spot = (o, r, lift) => { const a = rnd() * TAU; const d = Math.sqrt(rnd()) * r; const [x, z] = [Math.cos(a) * d, Math.sin(a) * d]; o.position.set(x, high(x, z) + lift, z); };
  const curds = scatter(shape(new THREE.SphereGeometry(0.075, 10, 8), (v) => v.multiplyScalar(1 + (rough(v.x * 20, v.y * 20, v.z * 20) - 0.5) * 0.7)), mat('#ffffff', 0.5), 210, (o) => { spot(o, 1.0, 0); o.scale.setScalar(between(0.6, 1.25)); o.rotation.set(rnd() * 6, rnd() * 6, 0); return blend('#f7dc8a', '#eab03c', rnd()); });
  const greens = scatter(leaf(0.34, 0.09, '#2c5a1c', 0.2).geometry, painted(0.5), 70, (o) => { spot(o, 0.95, 0.03); o.rotation.set(between(-0.4, 0.4), rnd() * TAU, between(-0.5, 0.5)); o.scale.setScalar(between(0.7, 1.3)); });
  const beef = [[-0.35, 0.3], [0.32, 0.22], [0.05, -0.38], [0.5, -0.3]].map(([x, z], i) => { const m = mesh(lump(0.24, 0.5, 6, (v) => blend('#7a3d1c', '#4a2110', rough(v.x * 9, v.y * 9, v.z * 9)), [1.15, 0.8, 0.9]), painted(0.45), x, 0.72, z); m.rotation.y = i * 1.3; return m; });
  const shift = (list) => { list.forEach((m) => { m.position.x -= 0.55; m.position.z += 0.1; }); return list; };
  const plate = enamel(0.86, 0.14); plate.position.set(1.42, 0, 0.55);
  const yam = mesh(lump(0.55, 0.09, 1.8, () => '#f6efdc', [1.05, 0.78, 1]), painted(0.55), 1.42, 0.44, 0.55);
  return dish([bowl, plate], [part('Egusi (melon seed) soup', 0.6, shift([soup, curds]), -1), part('Pounded yam', 0.75, [yam]), part('Leafy greens', 1.25, shift([greens]), -1), part('Slow-cooked beef', 1.75, shift(beef))]);
}

function suya() {
  const tray = enamel(1.8, 0.16); tray.scale.z = 0.86;
  const paper = mesh(shape(new THREE.PlaneGeometry(2.5, 1.95, 40, 30).rotateX(-Math.PI / 2), (v) => { v.y += 0.09 + Math.max(0, Math.hypot(v.x * 0.85, v.z * 1.1) - 0.85) ** 1.5 * 0.55 + (rough(v.x * 2.2, 1, v.z * 2.2) - 0.5) * 0.07; }), mat('#e9d9b8', 0.9, { side: THREE.DoubleSide })); paper.rotation.y = 0.12;
  const sticks = [], meat = [];
  [-0.42, 0, 0.42].forEach((z, k) => {
    const turn = (k - 1) * 0.07; const g1 = new Group(), g2 = new Group();
    const stick = mesh(new THREE.CylinderGeometry(0.026, 0.022, 2.9, 10), mat('#d9b27a', 0.7), 0.18, 0, 0); stick.rotation.z = Math.PI / 2; g1.add(stick);
    for (let i = 0; i < 6; i++) { const m = mesh(lump(0.2, 0.55, 5, (v) => blend(blend('#9c3f17', '#4b190a', step(0.35, 0.7, rough(v.x * 7 + i, v.y * 7, v.z * 7 + k))), '#dd8a35', step(0.66, 0.8, rough(v.x * 17, v.y * 17 + i, v.z * 17))), [0.95, 0.46, 1.05]), painted(0.5), -1 + i * 0.325, 0, 0); m.rotation.set(between(-0.25, 0.25), between(-0.3, 0.3), between(-0.2, 0.2)); g2.add(m); }
    for (const g of [g1, g2]) { g.position.set(0, 0.27 + k * 0.012, z); g.rotation.y = turn; }
    sticks.push(g1); meat.push(g2);
  });
  const rings = Array.from({ length: 9 }, (_, i) => { const m = mesh(new THREE.TorusGeometry(between(0.13, 0.24), 0.026, 10, 34), mat(i % 3 ? '#a83a78' : '#f0d3e2', 0.3)); m.position.set(between(0.55, 1.2), 0.25 + i * 0.022, between(0.3, 0.72)); m.rotation.set(Math.PI / 2 + between(-0.35, 0.35), between(-0.3, 0.3), 0); return m; });
  const tomato = [[-0.95, 0.72], [-0.62, 0.8], [-0.3, 0.76]].map(([x, z], i) => { const m = mesh(slice(0.23, 0.06, (v) => { const r = Math.hypot(v.x, v.z); const pocket = Math.cos(Math.atan2(v.z, v.x) * 5) > 0.1 && r > 0.07 && r < 0.17; return pocket ? '#f0893f' : '#d3271c'; }), painted(0.2), x, 0.2 + i * 0.03, z); m.rotation.set(0.25, i, 0.12); return m; });
  const spice = scatter(new THREE.IcosahedronGeometry(0.017, 0), mat('#ffffff', 0.9), 900, (o) => { const [a, r] = [rnd() * TAU, rnd() * 0.32]; o.position.set(1.05 + Math.cos(a) * r, 0.16 + (0.32 - r) * 0.55, -0.42 + Math.sin(a) * r); o.rotation.set(rnd() * 6, rnd() * 6, 0); return blend('#c4591a', '#e8a04a', rnd()); });
  return dish([tray, paper, ...sticks], [part('Yaji spice', 0.5, [spice]), part('Fresh tomato', 0.75, tomato, -1), part('Red onion', 1.05, rings), part('Spiced beef', 1.5, meat, -1)]);
}

function pizza() {
  const wood = (v) => blend('#c08a4e', '#8f5b2b', step(0.3, 0.7, noise(v.x * 1.2, 2, v.z * 11)));
  const board = mesh(shape(new THREE.CylinderGeometry(1.95, 1.9, 0.12, 80, 1).translate(0, 0.06, 0), null, null), mat('#a87340', 0.65));
  const face = mesh(disc(1.93, () => 0.122, wood, 60), painted(0.6)); face.castShadow = false;
  const crust = mesh(shape(lathe([[0.001, 0.14], [1.2, 0.14], [1.5, 0.15], [1.66, 0.22], [1.68, 0.33], [1.58, 0.41], [1.44, 0.38], [1.34, 0.27], [1.0, 0.24], [0.5, 0.24], [0.001, 0.24]], 110), (v) => { const r = Math.hypot(v.x, v.z); if (r > 1.2) { const n = 1 + (rough(v.x * 3, 4, v.z * 3) - 0.5) * 0.09; v.x *= n; v.z *= n; v.y += (rough(v.x * 4, 9, v.z * 4) - 0.4) * 0.14; } }, (v) => blend(blend('#e8b468', '#c47a2c', step(0.3, 0.7, rough(v.x * 3, 1, v.z * 3))), '#3d1d0c', v.y > 0.3 ? step(0.6, 0.74, rough(v.x * 6, 7, v.z * 6)) : 0)), painted(0.7));
  const sauce = mesh(disc(1.38, (x, z) => 0.265 + (rough(x * 7, 2, z * 7) - 0.5) * 0.05, (v) => blend('#d22f16', '#9e1c0d', rough(v.x * 6, 2, v.z * 6))), painted(0.28));
  const cheese = [[0, 0.1, 0.36], [0.75, 0.35, 0.3], [-0.72, 0.42, 0.33], [0.42, -0.72, 0.31], [-0.55, -0.6, 0.34], [0.95, -0.3, 0.22], [0.1, 0.88, 0.29], [-1.02, -0.1, 0.22]].map(([x, z, r]) => mesh(shape(new THREE.SphereGeometry(r, 40, 20), (v) => { const n = 1 + (rough(v.x * 4 + x * 3, 1, v.z * 4 + z * 3) - 0.5) * 0.7; v.set(v.x * n, v.y * 0.2, v.z * n); }, (v) => blend('#fff8e6', '#e0a24a', step(0.66, 0.8, rough(v.x * 9 + x, 3, v.z * 9 + z)) * 0.8)), painted(0.3), x, 0.29, z));
  const basil = [[0.3, 0.42, 0.3], [-0.4, 0.05, 2.4], [0.62, -0.18, 4.1], [-0.2, -0.75, 1.2], [-0.45, 0.88, 5.2], [0.02, -0.18, 3.3]].map(([x, z, a], i) => { const l = leaf(0.44 + (i % 2) * 0.06, 0.19, '#1f6418', 0.18); l.position.set(x, 0.37, z); l.rotation.y = a; return l; });
  return dish([board, face], [part('Slow-risen crust', 0.35, [crust], -1), part('Tomato sauce', 0.95, [sauce]), part('Mozzarella', 1.4, cheese, -1), part('Basil', 1.85, basil)]);
}

function sushi() {
  const slate = mesh(shape(new THREE.BoxGeometry(3.7, 0.12, 2.1, 40, 1, 24), (v) => { v.z += (noise(v.x * 3, 1, 0) - 0.5) * 0.06 * Math.sign(v.z); v.x += (noise(v.z * 3, 5, 0) - 0.5) * 0.06 * Math.sign(v.x); }), mat('#2b3036', 0.75), 0, 0.06, 0);
  const at = [-1.2, -0.42, 0.36, 1.14];
  const body = (v, a, b, c) => { const n = 4; const k = 1 / Math.pow(Math.abs(v.x / a) ** n + Math.abs(v.y / b) ** n + Math.abs(v.z / c) ** n, 1 / n); return v.multiplyScalar(k); };
  const rice = [], fish = [];
  for (const x of at) {
    const g = new Group(); g.position.set(x, 0.29, -0.42); g.rotation.y = 0.28;
    g.add(mesh(shape(new THREE.SphereGeometry(1, 28, 20), (v) => body(v, 0.25, 0.16, 0.5)), mat('#f4f1e8', 0.7)));
    const d = new Vector3(); g.add(scatter(grain().scale(1.15, 0.8, 1.15), mat('#fdfbf3', 0.55), 330, (o) => { d.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); body(d, 0.26, 0.17, 0.51); o.position.copy(d); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); }));
    rice.push(g);
    const f = mesh(shape(new THREE.BoxGeometry(0.6, 0.1, 1.28, 14, 3, 60), (v) => { const taper = 1 - Math.max(0, Math.abs(v.z) - 0.46) * 0.9; v.x *= taper; v.y -= v.x * v.x * 0.75 + v.z * v.z * 0.3; }, (v) => blend('#f2703a', '#ffd9c2', step(0.8, 0.97, Math.sin((v.z + v.x * 0.55) * 26 + noise(v.x * 6, 1, v.z * 4) * 2) * 0.5 + 0.5))), painted(0.22), x, 0.53, -0.42); f.rotation.y = 0.28; fish.push(f);
  }
  const rolls = at.slice(0, 3).flatMap((x, i) => {
    const g = new Group(); g.position.set(x + 0.05, 0.12, 0.55);
    g.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.42, 44, 1, true).translate(0, 0.21, 0), mat('#12211a', 0.5, { side: THREE.DoubleSide })), mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.4, 40).translate(0, 0.205, 0), mat('#f4f1e8', 0.7)));
    g.add(scatter(grain(), mat('#fdfbf3', 0.55), 130, (o) => { const [a, r] = [rnd() * TAU, between(0.13, 0.28)]; o.position.set(Math.cos(a) * r, 0.415, Math.sin(a) * r); o.rotation.set(Math.PI / 2 + between(-0.3, 0.3), 0, rnd() * TAU); }));
    g.add(mesh(new THREE.BoxGeometry(0.13, 0.42, 0.15).translate(-0.05, 0.225, 0), mat(i === 1 ? '#f2703a' : '#8cc152', 0.4)), mesh(new THREE.BoxGeometry(0.11, 0.42, 0.13).translate(0.065, 0.225, 0.02), mat(i === 1 ? '#cfe08a' : '#f2703a', 0.4)));
    return [g];
  });
  const wasabi = mesh(lump(0.19, 0.4, 7, () => '#9fc65a', [1, 0.75, 1]), painted(0.7), 1.15, 0.24, 0.42);
  const ginger = Array.from({ length: 6 }, (_, i) => { const l = leaf(0.36, 0.15, '#f7b9a8', 0.5); l.material = mat('#f59c8c', 0.35, { side: THREE.DoubleSide }); l.position.set(1.3 + between(-0.08, 0.08), 0.16 + i * 0.035, 0.85); l.rotation.y = i * 1.1; return l; });
  return dish([slate], [part('Seasoned rice', 0.45, rice), part('Avocado and salmon rolls', 0.85, rolls, -1), part('Ginger and wasabi', 1.05, [wasabi, ...ginger]), part('Fresh salmon', 1.5, fish, -1)]);
}

function tart() {
  const stand = new Group();
  stand.add(mesh(lathe([[0.001, 0.62], [1.72, 0.62], [1.8, 0.66], [1.8, 0.6], [1.7, 0.55], [0.35, 0.5], [0.16, 0.4], [0.13, 0.24], [0.3, 0.1], [0.74, 0.03], [0.76, 0], [0.001, 0]]), mat(WHITE, 0.16, { side: THREE.DoubleSide })));
  const rim = mesh(new THREE.TorusGeometry(1.8, 0.03, 12, 96), mat(COBALT, 0.2), 0, 0.635, 0); rim.rotation.x = Math.PI / 2; stand.add(rim);
  const T = 0.64;
  const shell = mesh(shape(lathe([[0.001, 0], [1.28, 0], [1.34, 0.1], [1.44, 0.36], [1.42, 0.41], [1.34, 0.4], [1.27, 0.26], [1.24, 0.1], [0.001, 0.1]], 240), (v) => { const r = Math.hypot(v.x, v.z); if (r > 1.2) { const n = 1 + Math.cos(Math.atan2(v.z, v.x) * 30) * 0.022; v.x *= n; v.z *= n; } }, (v) => blend('#e2a758', '#a8652a', step(0.25, 0.42, v.y) * 0.8 + rough(v.x * 6, v.y * 6, v.z * 6) * 0.3)), painted(0.75), 0, T, 0);
  const custard = mesh(disc(1.29, (x, z) => 0.33 + (noise(x * 3, 1, z * 3) - 0.5) * 0.02, () => '#f8d667'), painted(0.3), 0, T, 0);
  const berry = lathe(soft([[0.001, -0.24], [0.07, -0.21], [0.16, -0.08], [0.2, 0.06], [0.17, 0.15], [0.08, 0.18], [0.001, 0.17]]), 30);
  const skin = mat('#cf1f2b', 0.22), seedMat = mat('#f5cf62', 0.5), straws = [];
  for (let i = 0; i < 11; i++) {
    const g = new Group(); const a = i / 11 * TAU; g.add(mesh(berry, skin));
    g.add(scatter(new THREE.SphereGeometry(0.012, 6, 5), seedMat, 44, (o, k) => { const y = -0.19 + (k / 44) * 0.32; const r = y < -0.08 ? mix(0.09, 0.165, (y + 0.19) / 0.11) : mix(0.165, 0.2, Math.min(1, (y + 0.08) / 0.14)); const b = k * 2.4; o.position.set(Math.cos(b) * r, y, Math.sin(b) * r); }));
    g.position.set(Math.cos(a) * 1.0, T + 0.5, Math.sin(a) * 1.0); g.rotation.set(Math.PI + between(-0.15, 0.15), a, between(-0.15, 0.15)); straws.push(g);
  }
  const blue = scatter(new THREE.SphereGeometry(0.115, 20, 16), mat('#ffffff', 0.55), 34, (o, i) => { const ring = i < 15 ? 0.66 : i < 26 ? 0.44 : i < 33 ? 0.2 : 0; const n = i < 15 ? 15 : i < 26 ? 11 : 7; const a = i / n * TAU; o.position.set(Math.cos(a) * ring, T + 0.43 + (0.66 - ring) * 0.18, Math.sin(a) * ring); o.scale.setScalar(between(0.88, 1.08)); return blend('#2b3c86', '#4c5fae', rnd()); });
  const mint = [0, 2.1, 4.2].map((a) => { const l = leaf(0.42, 0.15, '#3c8f3f', 0.25); l.position.set(0, T + 0.68, 0); l.rotation.y = a; return l; });
  return dish([stand], [part('Butter pastry', 0.25, [shell], -1), part('Vanilla custard', 0.75, [custard]), part('Strawberries', 1.2, straws, -1), part('Blueberries and mint', 1.65, [blue, ...mint])]);
}

/** The silver cover that lifts as you arrive. */
export function cover() {
  const steel = mat('#dfe4ea', 0.13, { metalness: 1, side: THREE.DoubleSide }); const g = new Group(); const pts = [[2.12, 0], [2.14, 0.05], [2.04, 0.07]];
  for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI / 2; pts.push([Math.max(0.001, Math.cos(a) * 2.02), 0.08 + Math.sin(a) * 1.72]); }
  g.add(mesh(lathe(pts, 96), steel), mesh(lathe([[0.001, 0], [0.12, 0], [0.07, 0.1], [0.09, 0.16], [0.18, 0.24], [0.18, 0.32], [0.1, 0.39], [0.001, 0.4]], 40), steel, 0, 1.78, 0));
  return g;
}

export const DISHES = [jollof, egusi, suya, pizza, sushi, tart];
