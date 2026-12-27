import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const V = () => new T.Vector3(), Q = () => new T.Quaternion();
const FPS = 10; let clips = null;
export function buildClips(json) {
  clips = {};
  for (const n in json) {
    const tr = []; for (const k in json[n].t) { const [b, p] = k.split('|'), v = json[n].t[k], w = p === 'q' ? 4 : 3, c = v.length / w; const times = Array.from({ length: c }, (_, i) => i / FPS); const nm = b.replace(/ /g, '_'); tr.push(p === 'q' ? new T.QuaternionKeyframeTrack(nm + '.quaternion', times, v) : new T.VectorKeyframeTrack(nm + '.position', times, v)); }
    clips[n] = new T.AnimationClip(n, (json[n].n - 1) / FPS, tr);
  }
}
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new T.Matrix4();
const smooth = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// x = fingrarnas riktning, y = handflatans normal
function basis(x, y, out) { v1.copy(x).normalize(); v2.copy(y).addScaledVector(v1, -y.dot(v1)).normalize(); v3.crossVectors(v1, v2); m1.makeBasis(v1, v2, v3); return out.setFromRotationMatrix(m1); }

export class Person {
  constructor(src, char) {
    this.root = new T.Group(); this.body = clone(src); this.root.add(this.body); this.g = char[0]; this.char = char;
    this.b = {}; this.body.traverse(o => { if (o.name.startsWith('Bip01')) this.b[o.name.replace('Bip01_', '').replace('Bip01', 'root')] = o; });
    this.mixer = new T.AnimationMixer(this.body); this.act = {}; this.cur = null;
    this.mod = ['Neck', 'Head', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'Spine1'].map(n => ({ o: this.b[n], q: this.b[n].quaternion.clone() }));
    this.idle(['idle_neutral_01', 'idle_neutral_02', 'idle_waiting_01'][Math.random() * 3 | 0], 0); this.mixer.setTime(Math.random() * 20);
    this.finger = {}; for (const n in this.b) if (/Finger/.test(n)) this.finger[n] = this.b[n].quaternion.clone();
    // handlägen i figurens eget rum (y upp, z mot bordet)
    this.fan = new T.Group(); this.fan.position.set(.0, .985, .33); this.fan.rotation.set(-.42, 0, 0); this.root.add(this.fan);
    this.fanY = .985; this.grip = V().set(.085, -.09, .06).applyQuaternion(this.fan.quaternion.clone().invert()); this.own = false;
    this.R = { pos: V().set(-.2, .797, .36), x: V().set(.45, -.12, .85), z: V().set(0, -1, 0) }; this.rGoal = { pos: this.R.pos.clone(), x: this.R.x.clone(), z: this.R.z.clone() };
    this.w = 1; this.wGoal = 1; this.hold = 1; this.holdW = 1; this.look = V().set(0, .9, 1.2); this.lookNow = this.look.clone(); this.yaw = 0; this.pitch = 0; this.t = Math.random() * 9; this.blinkAt = 1 + Math.random() * 4; this.reach = null;
    this.lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(n => this.b[n]).filter(Boolean).map(o => ({ o, q: o.quaternion.clone() }));
    this.curl('L', .12, .5, .35, .1); this.curl('R', .12, .3, .2);
  }
  action(n) { n = this.g + '_' + n; return this.act[n] ??= this.mixer.clipAction(clips[n]); }
  idle(n, fade = .8) { const a = this.action(n); this.next = 12 + Math.random() * 14; if (a === this.cur) return; a.reset().setLoop(T.LoopPingPong).fadeIn(fade).play(); this.cur?.fadeOut(fade); this.cur = a; this.next = 12 + Math.random() * 14; }
  once(n) { const a = this.action(n); a.reset(); a.setLoop(T.LoopOnce); a.clampWhenFinished = true; a.fadeIn(.35).play(); if (this.cur !== a) this.cur?.fadeOut(.35); this.cur = a; this.next = a.getClip().duration; }
  curl(s, a, b, c, thumb = .3) {
    const e = new T.Euler(), f = (n, z, y = 0) => { const r = this.finger[s + '_' + n]; if (r) this.b[s + '_' + n].quaternion.copy(r).multiply(q1.setFromEuler(e.set(0, y, z))); };
    for (let i = 1; i < 5; i++) { f('Finger' + i, a * (1 + (i - 2) * .08)); f('Finger' + i + '1', b); f('Finger' + i + '2', c); }
    f('Finger0', 0, 0); f('Finger01', thumb); f('Finger02', thumb * .6);
  }
  shrug() { this.wGoal = 0; this.once('gestic_shrug_01'); this.wBack = 3.2; }
  // lägg ett kort: handen går till fläkten, ut över bordet (världspunkt) och tillbaka
  play(world) { this.reach = { t: 0, to: this.root.worldToLocal(world.clone()) }; }
  update(dt, still) {
    this.t += dt; for (const m of this.mod) m.o.quaternion.copy(m.q); this.mixer.update(dt); for (const m of this.mod) m.q.copy(m.o.quaternion);
    if ((this.next -= dt) < 0) this.idle(['idle_neutral_01', 'idle_neutral_02', 'idle_waiting_01', 'idle_look_around'][Math.random() * 4 | 0]);
    if (this.wBack && (this.wBack -= dt) <= 0) { this.wBack = 0; this.wGoal = 1; }
    this.w = smooth(this.w, this.wGoal, 5, dt); this.holdW = smooth(this.holdW, this.hold, 5, dt);
    // blick
    this.lookNow.lerp(this.look, 1 - Math.exp(-4 * dt)); const h = this.b.Head; this.root.updateWorldMatrix(true, true);
    this.root.worldToLocal(v4.copy(this.lookNow)); v5.set(0, 1.28, .08); v4.sub(v5);
    const yaw = T.MathUtils.clamp(Math.atan2(v4.x, v4.z), -1.4, 1.4), pit = T.MathUtils.clamp(Math.atan2(v4.y, Math.hypot(v4.x, v4.z)), -.6, .3);
    // överkroppen följer med lite när någon tittar åt sidan
    const sp = this.b.Spine1, up = V().set(0, 1, 0).applyQuaternion(this.root.getWorldQuaternion(Q())); this.setWorld(sp, Q().setFromAxisAngle(up, yaw * .2).multiply(sp.getWorldQuaternion(Q())));
    h.getWorldQuaternion(q1); this.root.getWorldQuaternion(q2).invert(); v1.set(0, 1, 0).applyQuaternion(q1).applyQuaternion(q2); const y0 = Math.atan2(v1.x, v1.z), p0 = Math.asin(T.MathUtils.clamp(v1.y, -1, 1));
    this.turnHead(yaw - y0 * .93, (pit - p0) * .85);
    // blinkning
    this.blinkAt -= dt; const bl = this.blinkAt < 0 ? Math.sin(Math.min(1, -this.blinkAt / .16) * Math.PI) : 0; if (this.blinkAt < -.16) this.blinkAt = 1.8 + Math.random() * 4; for (const l of this.lids) l.o.quaternion.copy(l.q).multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -bl * (this.lid ?? .5)));
    this.arms(dt);
  }
  turnHead(yaw, pit) {
    this.root.getWorldQuaternion(q2); const up = v1.set(0, 1, 0).applyQuaternion(q2).clone(), right = v1.set(1, 0, 0).applyQuaternion(q2).clone();
    for (const [n, k] of [['Neck', .4], ['Head', .6]]) { const o = this.b[n]; o.getWorldQuaternion(q3); q1.setFromAxisAngle(up, yaw * k).multiply(Q().setFromAxisAngle(right, -pit * k)); q3.premultiply(q1); this.setWorld(o, q3); }
    // räta upp huvudet så det inte hänger åt sidan
    const H = this.b.Head; H.getWorldQuaternion(q3); const f = V().set(0, 1, 0).applyQuaternion(q3), u = V().set(1, 0, 0).applyQuaternion(q3), side = V().crossVectors(up, f).normalize(); const roll = Math.asin(T.MathUtils.clamp(u.dot(side), -1, 1)); q3.premultiply(q1.setFromAxisAngle(f, roll * .75)); this.setWorld(H, q3);
  }
  setWorld(o, q) { o.parent.getWorldQuaternion(q2).invert(); o.quaternion.copy(q2.multiply(q)); o.updateMatrixWorld(true); }
  arms(dt) {
    const w = this.w; const br = Math.sin(this.t * 1.5) * .004; if (w < .01) return;
    if (!this.own) {
      // håll korten så nära att armen är naturligt böjd
      const f = this.fan.position.set(0, this.fanY + br, .33), g = V().copy(this.grip).applyQuaternion(this.fan.quaternion).add(f), sh = this.root.worldToLocal(this.b.L_UpperArm.getWorldPosition(V())), d = g.clone().sub(sh), l = d.length();
      this.len ??= this.b.L_Forearm.position.length() + this.b.L_Hand.position.length(); const sc = this.b.L_Forearm.getWorldScale(V()).x; const max = this.len * sc * .84; const want = l > max ? l - max : 0; this.pull = smooth(this.pull ?? want, want, 6, dt); f.addScaledVector(d.normalize(), -this.pull);
    } this.fan.updateMatrixWorld(true);
    // vänster: håller fläkten eller vilar på bordet
    const hw = this.holdW, L = this.Lp ??= { a: V(), x: V(), z: V() };
    L.a.copy(this.grip).multiplyScalar(this.own ? 1.15 : 1).applyQuaternion(this.fan.quaternion).add(this.fan.position).lerp(v1.set(.2, .797, .36), 1 - hw); L.a.y += br; L.x.set(-.6, .78, -.1).lerp(v1.set(-.45, -.12, .85), 1 - hw); L.z.set(.1, .3, -1).lerp(v1.set(0, -1, 0), 1 - hw);
    this.arm('L', L.a, L.x, L.z, v4.set(.55, -.8, -.25), w);
    // höger
    const r = this.R, g = this.rGoal; g.pos.set(-.2, .797, .36); g.x.set(.45, -.12, .85); g.z.set(0, -1, 0); let sp = 9;
    if (this.reach) { const s = this.reach; s.t += dt; sp = 14; if (s.t < .28) { g.pos.set(-.09, 1.0, .33); g.x.set(.6, .6, .3); g.z.set(.7, -.5, -.3); } else if (s.t < .72) { g.pos.copy(s.to); g.pos.y = .86; const l = Math.hypot(g.pos.x + .16, g.pos.z); const m = Math.min(1, .5 / l); g.pos.x = -.16 + (g.pos.x + .16) * m; g.pos.z *= m; g.x.set(.15, -.3, .95); } else if (s.t > 1) this.reach = null; }
    const k = 1 - Math.exp(-sp * dt); r.pos.lerp(g.pos, k); r.x.lerp(g.x, k).normalize(); r.z.lerp(g.z, k).normalize();
    this.arm('R', r.pos, r.x, r.z, v4.set(-.6, -.75, -.25), w);
  }
  arm(s, pos, x, z, pole, w) {
    const U = this.b[s + '_UpperArm'], F = this.b[s + '_Forearm'], H = this.b[s + '_Hand'], M = this.root.matrixWorld, rq = this.root.getWorldQuaternion(Q());
    const t = pos.clone().applyMatrix4(M), p = pole.clone().applyQuaternion(rq), S = U.getWorldPosition(V()), E = F.getWorldPosition(V()), W = H.getWorldPosition(V()); t.lerp(W, 1 - w);
    const a = S.distanceTo(E), b = E.distanceTo(W), d = t.clone().sub(S), l = Math.min(d.length(), (a + b) * .995); d.normalize(); const ca = (a * a + l * l - b * b) / (2 * a * l), n = p.addScaledVector(d, -p.dot(d)).normalize();
    const el = S.clone().addScaledVector(d, a * ca).addScaledVector(n, a * Math.sqrt(Math.max(0, 1 - ca * ca))), end = S.clone().addScaledVector(d, l); if (w < 1) el.lerp(E, 1 - w);
    const aim = (o, from, to) => { const o0 = o.getWorldPosition(V()), q = Q().setFromUnitVectors(from.clone().sub(o0).normalize(), to.clone().sub(o0).normalize()); this.setWorld(o, q.multiply(o.getWorldQuaternion(Q()))); };
    aim(U, E, el); aim(F, H.getWorldPosition(V()), end);
    const hq = basis(x, z, Q()).premultiply(rq); 
    // fördela vridningen på underarmen så handleden inte knyter sig
    const fx = V().set(1, 0, 0).applyQuaternion(F.getWorldQuaternion(q3)).normalize(); const hy0 = V().set(0, 0, 1).applyQuaternion(H.getWorldQuaternion(Q())), hy1 = V().set(0, 0, 1).applyQuaternion(hq); hy0.addScaledVector(fx, -hy0.dot(fx)).normalize(); hy1.addScaledVector(fx, -hy1.dot(fx)).normalize();
    const an = Math.atan2(V().crossVectors(hy0, hy1).dot(fx), hy0.dot(hy1)); this.setWorld(F, Q().setFromAxisAngle(fx, an * .55 * w).multiply(F.getWorldQuaternion(Q())));
    this.setWorld(H, H.getWorldQuaternion(Q()).slerp(hq, w));
  }
}
