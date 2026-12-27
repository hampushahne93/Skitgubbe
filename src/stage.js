import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildWorld, TOP } from './world.js'; import { Person, buildClips } from './person.js'; import { initCards, makeCard, setFace, fanLayout, dim } from './cards.js';
const ease = t => 1 - Math.pow(1 - t, 3), clamp = T.MathUtils.clamp, V = (x, y, z) => new T.Vector3(x, y, z);
// Platserna runt det fyrkantiga bordet sett från min stol: vänster, mittemot, höger (medurs)
const SIDES = [[0, 0, 0], [0, 1, 0], [1, 0, 1], [1, 1, 1], [1, 2, 1], [2, 1, 2], [2, 2, 2], [2, 3, 2], [3, 2, 3], [3, 3, 3], [3, 4, 3]];
export function layout(others) {
  const [l, t, r] = SIDES[others], k = Math.max(l, t, 1), h = k === 1 ? .62 : k === 2 ? .76 : k === 3 ? 1.04 : 1.32, d = h + .21, s = [];
  const spread = (i, n) => n === 1 ? -.12 : (i - (n - 1) / 2) * (n === 2 ? .7 : .66) - .1;
  for (let i = 0; i < l; i++) s.push({ x: -d, z: -spread(i, l) - (l === 1 ? .34 : .2), ry: Math.PI / 2 });
  for (let i = 0; i < t; i++) s.push({ x: (i - (t - 1) / 2) * (t === 2 ? .74 : .66), z: -d, ry: 0 });
  for (let i = 0; i < r; i++) s.push({ x: d, z: spread(i, r) - (r === 1 ? .1 : 0), ry: -Math.PI / 2 });
  return { h, me: { x: 0, z: d, ry: Math.PI }, seats: s };
}
export { T, V, ease, clamp, TOP, makeCard, setFace };
// Rummet, spelarna, handen och kameran. Det som händer mitt på bordet ligger i table.js
export class Stage {
  constructor(canvas, on) {
    this.on = on; const mobile = matchMedia('(pointer:coarse)').matches; this.hi = !mobile;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.06; r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; this.maxPR = Math.min(devicePixelRatio, mobile ? 1.6 : 2); r.setPixelRatio(this.maxPR);
    this.scene = new T.Scene(); this.scene.background = new T.Color(0x0c1212); this.cam = new T.PerspectiveCamera(58, 1, .04, 20); this.scene.add(this.cam);
    this.people = new Map(); this.src = {}; this.tw = []; this.marked = new Set(); this.targets = []; this.hand = []; this.yaw = 0; this.pitch = 0; this.dragYaw = 0; this.dragPitch = 0; this.t = 0; this.ray = new T.Raycaster(); this.mouse = new T.Vector2(9, 9); this.legal = new Set(); this.lastDrag = -9; this.mode = 'menu'; this.camPos = V(0, 1.5, 2); this.fps = [];
    this.input(canvas); addEventListener('resize', () => this.resize()); this.resize();
  }
  async load(progress) {
    const man = new T.LoadingManager(); man.onProgress = (_, a, b) => progress?.(a / b); const L = new T.TextureLoader(man); this.gl = new GLTFLoader(man).setMeshoptDecoder(MeshoptDecoder);
    const [cards, env, anim] = await Promise.all([L.loadAsync('/assets/cards.webp'), new HDRLoader(man).loadAsync('/assets/ljus.hdr'), fetch('/assets/anim.json').then(r => r.json()), document.fonts.load('700 40px Bricolage')]);
    env.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(this.r); this.scene.environment = pm.fromEquirectangular(env).texture; this.scene.environmentIntensity = 1.5; pm.dispose(); env.dispose();
    buildClips(anim); initCards(cards); this.w = await buildWorld(this.scene, L, this.gl, this.hi); this.w.setTable(.62);
    this.puck = new T.Mesh(new T.CylinderGeometry(.024, .024, .006, 40), [this.w.M.brass, this.puckTop(), this.w.M.brass]); this.puck.castShadow = true; this.puck.visible = false; this.scene.add(this.puck);
    this.props();
    this.handG = new T.Group(); this.scene.add(this.handG);
  }
  puckTop() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d2a656'; x.fillRect(0, 0, 128, 128); x.strokeStyle = x.fillStyle = '#3b2508'; x.lineWidth = 4; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.stroke(); x.font = '700 38px Bricolage, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GIV', 64, 68); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: t, metalness: .55, roughness: .4 }); }
  model(ch) {
    return this.src[ch] ??= this.gl.loadAsync(`/assets/${ch}.glb`).then(g => {
      const hair = []; g.scene.traverse(o => {
        if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const m = o.material; m.envMapIntensity = 1; for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = this.hi ? 8 : 4;
        if (m.name === 'opacity') { m.transparent = false; m.alphaTest = .5; m.side = T.DoubleSide; m.roughness = .62; hair.push(o); }
        if (m.name === 'head') { m.normalScale.setScalar(1.1); // huden släpper igenom lite varmt ljus
          m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            { float e = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5); float lum = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.4)); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.05, .02, .012) * (1. + 1.6 * e) + diffuseColor.rgb * vec3(.20, .06, .03) * lum * (1. - lum) * .6; }`); }; }
        if (m.name === 'body') m.normalScale.setScalar(1.15);
      });
      // håret ritas två gånger: en tät kärna och mjuka toppar ovanpå
      for (const o of hair) { const f = o.clone(); f.material = o.material.clone(); Object.assign(f.material, { name: 'opacity', transparent: true, depthWrite: false, alphaTest: .03 }); f.castShadow = false; f.renderOrder = 1; if (o.isSkinnedMesh) f.bind(o.skeleton, o.bindMatrix); o.parent.add(f); } return g.scene;
    });
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; const a = w / h; this.cam.fov = a > 1.5 ? 60 : a > 1 ? 66 : a > .7 ? 72 : 80; this.cam.updateProjectionMatrix(); this.portrait = a < 1; }
  input(c) {
    let d = null; const set = e => this.mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
    c.addEventListener('pointerdown', e => { set(e); d = { x: e.clientX, y: e.clientY, yaw: this.dragYaw, pitch: this.dragPitch, moved: false, touch: e.pointerType !== 'mouse' }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { set(e); if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 9) d.moved = true; if (d.moved && this.mode === 'play') { this.dragYaw = clamp(d.yaw + dx * .0032, -1.25, 1.25); this.dragPitch = clamp(d.pitch + dy * .0022, -.35, .4); this.lastDrag = this.t; } });
    const up = e => { set(e); if (d && !d.moved && e.type === 'pointerup') this.click(d.touch); if (d?.touch) this.mouse.set(9, 9); d = null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { if (!d) this.mouse.set(9, 9); });
  }
  hits(list) { this.ray.setFromCamera(this.mouse, this.cam); return this.ray.intersectObjects(list, false); }
  pick() { if (this.mouse.x > 2 || !this.hand.length) return null; const h = this.hits(this.hand.filter(c => c.m.visible).map(c => c.hit)); return h.length ? h.reduce((a, b) => b.object.userData.i > a.object.userData.i ? b : a).object.userData.c : null; }
  pickTable() { return this.mouse.x > 2 || !this.targets.length ? null : this.hits(this.targets)[0]?.object.userData.target ?? null; }
  click(touch) { const c = this.pick(); if (c) return this.on.card(c.id, touch); const t = this.pickTable(); if (t) this.on.target(t, touch); }
  target(m, data) { const o = new T.Mesh(this.tgG ??= new T.PlaneGeometry(.068, .096), this.tgM ??= new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide })); o.userData.target = data; m.add(o); m.userData.hit = o; }
  // ---- animationer
  tween(dur, fn, done, delay = 0) { this.tw.push({ t: -delay, d: dur, fn, done }); }
  fly(m, to, rot, dur, { arc = .12, scale = 1, delay = 0, done } = {}) { let p, q, s; const e = new T.Quaternion().setFromEuler(new T.Euler(...rot)); this.tween(dur, k => { if (!p) { p = m.position.clone(); q = m.quaternion.clone(); s = m.scale.x; m.visible = true; } const a = ease(k); m.position.lerpVectors(p, to, a); m.position.y += Math.sin(a * Math.PI) * arc; m.quaternion.slerpQuaternions(q, e, a); m.scale.setScalar(s + (scale - s) * a); }, done, delay); }
  // ---- tillstånd
  slotOf(i) { const S = this.S; if (S.me < 0) return this.L.seats[(i + (S.seats.length - 0)) % S.seats.length]; const d = (i - S.me + S.seats.length) % S.seats.length; return d === 0 ? this.L.me : this.L.seats[d - 1]; }
  wait(sec, fn) { this.tween(.001, () => { }, fn, sec); }
  sync(S) {
    const prev = this.S; this.S = S; const others = S.me < 0 ? S.seats.length : S.seats.length - 1; this.L = layout(Math.max(1, others)); this.w.setTable(this.L.h);
    this.syncPeople(S); const fresh = !prev || prev.code !== S.code || prev.me !== S.me || prev.phase === 'lobby'; for (const c of this.marked) if (S.hand && !S.hand.includes(c) && !this.keepMark?.(c)) this.marked.delete(c);
    this.game(S, fresh ? null : S.ev, fresh ? null : prev);
    const nd = S.dealer != null && S.phase !== 'lobby'; this.puck.visible = nd; if (nd) { const s = this.slotOf(S.dealer), f = this.dir(s), k = this.edge(s, S.dealer === S.me ? .27 : .1), o = S.dealer === S.me ? .34 : .26; this.puck.position.set(k.x + f.z * o, TOP + .0065, k.z - f.x * o); }
  }
  dir(s) { return { x: Math.sin(s.ry), z: Math.cos(s.ry) }; }
  edge(s, inn) { const f = this.dir(s); return { x: s.x + f.x * (.21 + inn), z: s.z + f.z * (.21 + inn) }; }
  syncPeople(S) {
    const keep = new Set(); S.seats.forEach((s, i) => {
      keep.add(s.pid); let e = this.people.get(s.pid); const sl = this.slotOf(i), own = i === S.me && S.phase !== 'lobby';
      if (!e || e.char !== s.char || e.own !== own) { if (e) this.drop(s.pid); e = { char: s.char, own, count: s.count, shown: 0, g: new T.Group() }; e.chair = this.w.chair(); e.mug = this.w.drink(i); e.g.add(e.chair, e.mug); e.chair.visible = !own; this.scene.add(e.g); this.people.set(s.pid, e); this.model(s.char).then(src => { if (this.people.get(s.pid) !== e) return; const p = e.p = new Person(src, s.char); p.own = own; e.g.add(p.root); if (own) p.body.traverse(o => { if (!o.isMesh) return; if (o.material.name !== 'body') o.visible = false; else { o.material = o.material.clone(); o.material.clippingPlanes = [this.clip ??= new T.Plane(V(0, 0, -1), 1), new T.Plane(V(0, -1, 0), 1.0)]; } }); }); }
      e.i = i; e.slot = sl; e.g.position.set(sl.x, 0, sl.z); e.g.rotation.y = sl.ry; e.mug.position.set(.34, TOP - .0008, .43); e.mug.visible = !own && S.seats.length < 8;
    }); for (const k of [...this.people.keys()]) if (!keep.has(k)) this.drop(k);
  }
  drop(k) { const e = this.people.get(k); if (!e) return; this.scene.remove(e.g); this.people.delete(k); }
  fanCards(e) { // visa rätt antal kort i handen hos de andra
    if (!e.p || e.own) return; const n = e.count | 0; e.p.hold = n > 0 ? 1 : 0; if (e.shown === n) return; const f = e.p.fan; while (f.children.length > n) f.remove(f.children[f.children.length - 1]); while (f.children.length < n) f.add(makeCard(null)); f.children.forEach((m, i) => { const l = fanLayout(i, n, .13, 1.05); m.position.set(-l.x, l.y, -l.z); m.rotation.set(0, Math.PI, l.r); }); e.shown = n;
  }
  setHand(ids, dealing) {
    const old = new Map(this.hand.map(c => [c.id, c])); this.hand = ids.map((id, i) => { let c = old.get(id); if (c) old.delete(id); else { const m = makeCard(id); const hit = new T.Mesh(this.hitG ??= new T.PlaneGeometry(.0635, .0921 + .05).translate(0, -.012, 0), this.hitM ??= new T.MeshBasicMaterial({ visible: false })); m.add(hit); c = { id, m, hit, lift: 0, x: 0, y: -.25, z: 0, r: 0 }; hit.userData.c = c; this.handG.add(m); m.visible = !dealing; } c.i = i; c.hit.userData.i = i; return c; });
    for (const c of old.values()) if (!c.gone) this.handG.remove(c.m);
  }
  // nya kort på handen visas först när de har kommit fram
  takeHand(S, delay = 0) { const old = new Set(this.hand.map(c => c.id)); this.setHand(S.hand, false); const f = this.hand.filter(c => !old.has(c.id)); if (delay) for (const c of f) { c.m.visible = false; c.y = .05; this.wait(delay, () => { c.m.visible = true; }); } return f; }
  hidden(i) { return this.hand.filter(c => !c.m.visible).length; }
  handAt(seat) { const own = seat === this.S.me, sl = this.slotOf(seat), p = this.edge(sl, own ? .1 : .12); return { own, sl, e: this.people.get(this.S.seats[seat].pid), pos: V(p.x, own ? 1.0 : .95, p.z), rot: [Math.PI / 2, 0, sl.ry] }; }
  setCount(i, n, delay = 0) { const e = this.people.get(this.S.seats[i].pid); if (!e) return; const go = () => { if (e.tag === t) e.count = n; }, t = e.tag = {}; delay ? this.wait(delay, go) : go(); }
  counts(S) { S.seats.forEach((s, i) => this.setCount(i, s.count)); }
  // startläge för ett kort som lämnar en hand
  fromHand(m, seat, id) { const { own, e, pos, sl } = this.handAt(seat), c = own && this.hand.find(c => c.id === id); if (c) { c.m.getWorldPosition(m.position); c.m.getWorldQuaternion(m.quaternion); m.scale.copy(c.m.getWorldScale(V())); } else if (e?.p && !own) { e.p.fan.getWorldPosition(m.position); e.p.fan.getWorldQuaternion(m.quaternion); m.quaternion.multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)); m.visible = false; } else { m.position.copy(pos); m.rotation.set(0, sl.ry, 0); } }
  dealHands(S, t0 = .25, span = null) {
    this.setHand(S.hand, true); const tag = this.dealTag = S.seq, n = S.seats.length, k = S.cards, from = this.edge(this.slotOf(S.dealer), .22), per = span ? span / (n * k) : Math.min(.05, .125 / n); S.seats.forEach((_, i) => this.setCount(i, 0));
    for (let c = 0; c < k; c++) for (let j = 0; j < n; j++) {
      const i = (S.dealer + 1 + j) % n, { sl, e, own } = this.handAt(i), to = this.edge(sl, own ? .1 : .12), m = makeCard(null); m.visible = false; m.position.set(from.x, TOP + .03, from.z); m.rotation.set(Math.PI / 2, 0, Math.random() * 6); this.scene.add(m);
      this.fly(m, V(to.x, own ? 1.0 : .92, to.z), [Math.PI / 2, 0, sl.ry], .34, { arc: .06, delay: t0 + (c * n + j) * per, done: () => { this.scene.remove(m); if (this.dealTag !== tag) return; if (e) e.count = c + 1; if (own && this.hand[c]) this.hand[c].m.visible = true; this.on.sound('deal'); } });
    } this.wait(t0 + n * k * per + .5, () => { for (const c of this.hand) c.m.visible = true; });
  }
  headPos(i) { const s = this.slotOf(i), e = this.people.get(this.S.seats[i]?.pid), v = V(s.x, 1.3, s.z); if (e?.p && !e.own) { e.p.b.Head.getWorldPosition(v); v.y += .08; } return v; }
  // ---- varje bildruta
  frame(dt) {
    this.t += dt; const S = this.S; this.w.update(this.t, dt); for (const w of [...this.tw]) { w.t += dt; if (w.t < 0) continue; const k = Math.min(1, w.t / w.d); w.fn(k); if (k >= 1) { this.tw.splice(this.tw.indexOf(w), 1); w.done?.(); } }
    if (!S || S.phase === 'lobby' || S.phase === 'end') this.gaze = null; else if (S.phase === 'deal') this.gaze = S.dealer; else { const g = this.look?.(S) ?? S.turn; if (g != null) this.gaze = g; }
    if (S) for (const e of this.people.values()) {
      this.fanCards(e); if (!e.p) continue; const act = S.phase === 'lobby' || this.mode === 'menu' ? null : S.turn; const own = e.i === act; e.glance = (e.glance ?? 0) - dt; if (e.glance < 0) { e.glance = 2 + Math.random() * 4; e.gk = Math.random(); }
      // alla tittar på den som ska lägga; mellan dragen ligger blicken kvar på den som nyss lade
      if (own) e.p.look.copy(e.p.fan.getWorldPosition(V()));
      else if (this.gaze != null && this.gaze < S.seats.length && this.gaze !== e.i) e.p.look.copy(this.gaze === S.me ? this.camPos : this.headPos(this.gaze));
      else if (this.gaze === e.i) e.p.look.set(0, TOP, 0);
      else { const n = S.seats.length, o = Math.floor(e.gk * 97) % n; e.p.look.copy(o === e.i ? V(0, 1, 0) : o === S.me ? this.camPos : this.headPos(o)); }
    }
    this.camera(dt); if (S && S.me >= 0) this.ownHand(dt); for (const e of this.people.values()) e.p?.update(Math.min(dt, .1)); this.r.render(this.scene, this.cam);
  }
  camera(dt) {
    const c = this.cam, S = this.S, k = 1 - Math.exp(-3.2 * dt); if (!this.L) return;
    if (this.mode === 'menu') { const a = Math.sin(this.t * .07) * .32 + .28; const R = this.L.h + 1.12; c.position.set(Math.sin(a) * R, 1.5 + Math.sin(this.t * .1) * .05, Math.cos(a) * R); c.lookAt(this.portrait ? 0 : -.42 * Math.cos(a), this.portrait ? .72 : 1.0, 0); this.camPos.copy(c.position); return; }
    const spec = S.me < 0, z = this.L.me.z; this.camPos.set(0, spec ? 1.75 : 1.5 + (this.portrait ? .1 : 0), spec ? z + .55 : z + .13); if (this.clip) this.clip.constant = z - .3;
    if (this.t - this.lastDrag > 3.5) { const q = 1 - Math.exp(-1.6 * dt); this.dragYaw -= this.dragYaw * q; this.dragPitch -= this.dragPitch * q; }
    let ty = 0; if (S.turn != null && S.turn !== S.me && this.turnHead || this.portrait && S.turn != null && S.turn !== S.me) { const s = this.slotOf(S.turn); ty = clamp(-Math.atan2(s.x, this.camPos.z - s.z) * (this.portrait ? .75 : .4), -.75, .75); }
    this.yaw += (ty - this.yaw) * k * .7; c.position.lerp(this.camPos.clone().setY(this.camPos.y + Math.sin(this.t * 1.1) * .0025), this.snap ? 1 : k * 1.3); this.snap = false;
    const mx = this.mouse.x < 2 && this.hi ? this.mouse.x : 0; this.px = (this.px ?? 0) + (mx * -.05 - (this.px ?? 0)) * k; c.rotation.set((spec ? -.42 : this.portrait ? -.42 : -.43) + this.dragPitch, this.yaw + this.dragYaw + this.px, 0, 'YXZ'); c.updateMatrixWorld();
  }
  ownHand(dt) {
    const S = this.S, e = this.people.get(S.seats[S.me].pid), n = this.hand.length, c = this.cam; const vh = 2 * Math.tan(c.fov * Math.PI / 360), D = .5, vw = vh * c.aspect;
    // fläkten följer blicken så att korten alltid går att läsa
    const small = innerHeight < 520, wide = (this.portrait ? .03 : .036) * Math.min(1, 9 / Math.max(1, n - 1)), sc = Math.min((this.portrait ? .2 : small ? .31 : .265) * vh * D / .0921, vw * D * (this.portrait ? .94 : .72) / (.0635 + (n - 1) * Math.max(.014, wide * (this.portrait ? .62 : .94)))); this.dip = (this.dip ?? 0) + ((this.lower ? small ? .45 : .36 : 0) - (this.dip ?? 0)) * (1 - Math.exp(-12 * dt)); const tgt = V(0, -vh * D * .5 + .0921 * sc * ((this.portrait ? .78 : small ? .3 : .35) - this.dip), -D).applyMatrix4(c.matrixWorld); this.handG.position.copy(tgt); this.handG.quaternion.copy(c.quaternion).multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -.16)); this.handG.scale.setScalar(sc); this.handG.updateMatrixWorld(true);
    const hov = this.pick(), tg = !hov && this.pickTable(); this.r.domElement.style.cursor = hov || tg ? 'pointer' : 'grab'; const k = 1 - Math.exp(-14 * dt), cu = Math.min(1, 9 / Math.max(1, n)), ok = this.okCard;
    this.hand.forEach((o, i) => { const u = i - (n - 1) / 2, good = !ok || ok(o.id), up = this.marked.has(o.id) ? this.lift ?? .026 : o === hov ? .016 : ok && good ? .007 : 0, st = Math.min(wide, (vw * D * (this.portrait ? .94 : .72) / sc - .0635) / Math.max(1, n - 1)), x = u * st, y = -u * u * .0011 * cu * cu + up, r = -u * .035 * cu; o.x += (x - o.x) * k; o.y += (y - o.y) * k; o.r += (r - o.r) * k; o.m.position.set(o.x, o.y, i * .0012); o.m.rotation.z = o.r; dim(o.m, !good); });
    if (e?.p) { const p = e.p; p.hold = n ? 1 : 0; p.look.set(0, 1, 0); if (n) { const L = p.root; L.updateWorldMatrix(true, false); const g = V(.03, -.05, -.02).applyMatrix4(this.handG.matrixWorld); L.worldToLocal(g); p.fan.position.copy(g); const q = this.handG.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)); p.fan.quaternion.copy(L.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)); } }
  }
  screen(m, dz = 0) { const v = m.position.clone(); v.z += dz; v.project(this.cam); return { x: v.x, y: v.y }; }
  tags() { const S = this.S, o = []; if (!S || !this.L) return o; S.seats.forEach((s, i) => { if (i === S.me) return; const v = this.headPos(i); v.y += .19; v.project(this.cam); const behind = v.z > 1; o.push({ i, x: behind ? (v.x > 0 ? -1.2 : 1.2) : v.x, y: v.y }); }); return o; }
  quality(dt) { this.fps.push(dt); if (this.fps.length < 50) return; const a = this.fps.sort((x, y) => x - y)[25]; this.fps = []; const p = this.r.getPixelRatio(); if (a > 1 / 28 && p > .8) this.r.setPixelRatio(Math.max(.8, p * .82)), this.resize(); else if (a < 1 / 57 && p < this.maxPR && (this.ups = (this.ups ?? 0) + 1) < 3) this.r.setPixelRatio(Math.min(this.maxPR, p * 1.1)), this.resize(); }
}
