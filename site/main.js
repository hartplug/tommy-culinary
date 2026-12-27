import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { cover, DISHES } from './dishes.js';

const stage = document.getElementById('stage'), canvas = document.getElementById('view'), tags = document.getElementById('tags');
const steps = [...document.querySelectorAll('.step')];
const colors = steps.map((s) => new THREE.Color(s.dataset.color));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { document.body.classList.add('flat'); }
if (renderer) begin();

function begin() {
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(); const ground = colors[0].clone();
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

  const sun = new THREE.DirectionalLight('#fff3df', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  scene.add(sun, sun.target);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.26, color: '#0a0a20' })); cloth.rotation.x = -Math.PI / 2; cloth.receiveShadow = true; scene.add(cloth);

  // The table runs away from you, so the next covered dish is always in sight.
  const plates = DISHES.map((make, i) => {
    const { group, parts } = make(); const lid = cover(); const place = new THREE.Group();
    place.position.set(i * 2.7, 0, i * -6.2); place.add(group, lid); scene.add(place);
    const labels = parts.map((p) => { const el = document.createElement('span'); el.className = 'tag'; el.textContent = p.name; el.hidden = true; tags.append(el); const box = new THREE.Box3().setFromObject(p.group); return { el, side: p.side, box, group: p.group }; });
    return { group, parts, lid, place, labels, open: 0, turn: i % 2 ? 0.25 : -0.25, spin: i % 2 ? 0.25 : -0.25, apart: 0, wanted: 0, steps };
  });

  // Steam for the dishes that are served hot.
  const puff = document.createElement('canvas'); puff.width = puff.height = 64; const px = puff.getContext('2d'); const glow = px.createRadialGradient(32, 32, 0, 32, 32, 32); glow.addColorStop(0, 'rgba(255,255,255,.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); px.fillStyle = glow; px.fillRect(0, 0, 64, 64);
  const cloud = new THREE.CanvasTexture(puff);
  const steam = [0, 1, 3].flatMap((d) => Array.from({ length: 6 }, (_, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false, opacity: 0 })); plates[d].place.add(s); return { s, d, k }; }));

  let width = 0, height = 0, wide = true, at = 0, now = 0, visible = true, last = 0;
  const where = () => {
    // The camera rests at each dish and travels between them.
    const y = window.scrollY + height * 0.5; let i = 0;
    while (i < steps.length - 1 && steps[i + 1].offsetTop + steps[i + 1].offsetHeight / 2 < y) i++;
    if (i >= steps.length - 1) return steps.length - 1;
    const [a, b] = [steps[i], steps[i + 1]].map((s) => s.offsetTop + s.offsetHeight / 2);
    return i + smooth(0.24, 0.76, (y - a) / (b - a));
  };
  function fit() {
    width = stage.clientWidth; height = stage.clientHeight; wide = width > 820;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    // The dish sits beside the words on a wide screen, and above them on a phone.
    if (wide) camera.setViewOffset(width, height, -width * 0.2, 0, width, height); else camera.setViewOffset(width, height, 0, height * 0.2, width, height);
  }
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), v = new THREE.Vector3();
  function draw(dt, time) {
    at = where(); now = still.matches ? at : mix(now, at, 1 - Math.exp(-dt * 7));
    if (Math.abs(now - at) < 0.0005) now = at;
    // Step 0 is the greeting, seen from the head of the table. Step 1 is the first dish.
    const d = Math.max(0, now - 1), hello = 1 - smooth(0, 1, now);
    const [i, f] = [Math.floor(d), d - Math.floor(d)];
    const here = plates[i].place.position, next = plates[Math.min(i + 1, plates.length - 1)].place.position;
    look.lerpVectors(here, next, f);
    const near = plates[Math.min(Math.round(d), plates.length - 1)];
    const far = (wide ? 7.5 : Math.max(9.6, 7.6 / camera.aspect * 1.04)) + near.apart * 1.9;
    eye.set(look.x + hello * -2.4, 4.7 - hello * 1.5 + near.apart * 0.2, look.z + far - hello * 0.7);
    look.y = 0.35 + near.apart * 1.1 + hello * 0.55; look.x += hello * 0.35;
    camera.position.copy(eye); camera.lookAt(look);
    sun.position.set(look.x - 4.5, 10, look.z + 4); sun.target.position.set(look.x, 0, look.z - 1.5);
    const c = Math.min(Math.floor(now), colors.length - 1); ground.lerpColors(colors[c], colors[Math.min(c + 1, colors.length - 1)], now - c);
    plates.forEach((p, n) => {
      const away = Math.abs(d - n);
      p.open = n === 0 && now <= 1 ? 1 : 1 - smooth(0.12, 0.62, away);
      p.lid.position.set(p.open * 2.2, p.open * 5.2, p.open * -1.6); p.lid.rotation.z = p.open * -0.7; p.lid.visible = p.open < 0.985;
      p.group.visible = p.open > 0.001; p.place.visible = away < 5 && n > d - 0.7;
      if (away > 0.5) p.wanted = 0;
      p.apart = still.matches ? p.wanted : mix(p.apart, p.wanted, 1 - Math.exp(-dt * 6)); if (Math.abs(p.apart - p.wanted) < 0.002) p.apart = p.wanted;
      p.turn = mix(p.turn, p.spin, 1 - Math.exp(-dt * 9)); p.group.rotation.y = p.turn + (still.matches || p.apart ? 0 : Math.sin(time * 0.35 + n) * 0.05);
      p.parts.forEach((part) => { part.group.position.y = part.up * p.apart * 1.35; });
      p.labels.forEach(({ el, side, box, group }) => {
        el.hidden = p.apart < 0.6 || away > 0.3; if (el.hidden) return;
        // Each label stands beside its layer, so none covers the food.
        v.set(0, (box.min.y + box.max.y) / 2 + group.position.y, 0).add(p.place.position).project(camera);
        const reach = Math.min(width * (wide ? 0.17 : 0.27), 250); const x = (v.x + 1) / 2 * width + side * reach, half = el.offsetWidth / 2;
        el.style.transform = `translate(${Math.round(Math.min(width - half - 10, Math.max(half + 10, x)) - half)}px,${Math.round((1 - v.y) / 2 * height - el.offsetHeight / 2)}px)`;
        el.style.opacity = smooth(0.6, 1, p.apart);
      });
    });
    for (const { s, d: n, k } of steam) { const t = (time * 0.16 + k / 6) % 1; s.position.set(Math.sin(k * 2.1 + t * 2) * 0.45, 0.8 + t * 2.1, Math.cos(k * 1.7) * 0.4); s.scale.setScalar(0.7 + t * 1.3); s.material.opacity = still.matches ? 0 : Math.sin(t * Math.PI) * 0.3 * plates[n].open * (1 - plates[n].apart); }
    renderer.setClearColor(ground, 1); renderer.render(scene, camera);
  }
  const loop = (ms) => { if (!visible) { last = 0; return; } const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016; last = ms; draw(dt, ms / 1000); requestAnimationFrame(loop); };

  // Drag sideways to turn a dish. Up and down still scrolls the page.
  const current = () => plates[Math.min(plates.length - 1, Math.max(0, Math.round(now) - 1))];
  let held = null;
  canvas.addEventListener('pointerdown', (e) => { held = { x: e.clientX, from: current().spin, p: current(), id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (held?.id === e.pointerId) held.p.spin = held.from + (e.clientX - held.x) * 0.009; });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { held = null; });

  document.querySelectorAll('[data-apart]').forEach((button) => {
    const p = plates[Number(button.dataset.apart)];
    button.addEventListener('click', () => { p.wanted = p.wanted ? 0 : 1; });
    button.hidden = false;
    const tell = () => { const text = p.wanted ? 'Put it back together' : 'See what is in it'; if (button.textContent !== text) { button.textContent = text; button.setAttribute('aria-pressed', String(!!p.wanted)); } };
    setInterval(tell, 120); tell();
  });
  document.querySelectorAll('[data-turn]').forEach((button) => { button.hidden = false; button.addEventListener('click', () => { plates[Number(button.dataset.turn)].spin += Math.PI / 3; }); });

  const size = new ResizeObserver(fit); size.observe(stage); fit(); now = where();
  const seen = new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(loop); }); seen.observe(stage);
  draw(0.016, 0); document.body.classList.add('ready'); requestAnimationFrame(loop);
  // For checking the page where animation frames are slow.
  window.tableCheck = (n = 60) => { const t = performance.now(); for (let i = 0; i < n; i++) draw(0.05, 1 + i * 0.05); renderer.getContext().finish(); return { ms: (performance.now() - t) / n, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, now }; };
}

// Choose dishes, and the page writes the message.
const form = document.getElementById('ask'), out = document.getElementById('message'), note = document.getElementById('copied');
function write() {
  const picked = [...form.querySelectorAll('input[type=checkbox]:checked')].map((i) => i.value); const guests = form.guests.value, when = form.when.value;
  const list = picked.length > 1 ? `${picked.slice(0, -1).join(', ')} and ${picked.at(-1)}` : picked[0];
  const day = when ? new Date(`${when}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  out.value = `Hello Tommy, I would like you to cook${guests ? ` for ${guests} ${guests === '1' ? 'person' : 'people'}` : ''}${day ? ` on ${day}` : ''}. ${list ? `We would love ${list}.` : 'Please suggest a menu.'} Are you free, and what would it cost?`;
}
form.addEventListener('input', () => { write(); note.textContent = ''; });
form.addEventListener('submit', async (e) => { e.preventDefault(); try { await navigator.clipboard.writeText(out.value); note.textContent = 'Copied. Paste it into WhatsApp or an email.'; } catch { out.select(); note.textContent = 'Select the message above and copy it.'; } });
write();
