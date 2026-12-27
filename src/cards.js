import * as T from 'three';
export const CW = .0635, CH = .0921; const S = 1.0;
let faceMat, backMat, edgeMat, backGeo; const geos = new Map();
function shape(w = CW, h = CH, r = .0042) { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
const TH = .00032;
function face(z, uv, flip) { const g = new T.ShapeGeometry(shape(), 6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { let a = p.getX(i) / CW + .5, b = p.getY(i) / CH + .5; if (flip) a = 1 - a; u.setXY(i, uv[0] + a * uv[2], uv[1] + b * uv[3]); p.setZ(i, z); } if (flip) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } } g.computeVertexNormals(); return g; }
function backTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 742; const x = c.getContext('2d'); x.fillStyle = '#f7f4ec'; x.fillRect(0, 0, 512, 742); x.fillStyle = '#12403f'; x.beginPath(); x.roundRect(26, 26, 460, 690, 18); x.fill(); x.save(); x.clip();
  x.lineWidth = 2.2; for (let r = 0; r < 24; r++) for (let q = 0; q < 14; q++) { const px = q * 40 + (r % 2) * 20 - 10, py = r * 34 - 10; x.strokeStyle = 'rgba(226,190,120,.62)'; for (const k of [19, 13, 7]) { x.beginPath(); x.arc(px, py, k, Math.PI, 0); x.stroke(); } } x.restore();
  x.strokeStyle = '#e2be78'; x.lineWidth = 5; x.beginPath(); x.roundRect(40, 40, 432, 662, 12); x.stroke();
  x.fillStyle = '#12403f'; x.beginPath(); x.ellipse(256, 371, 88, 88, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#e2be78'; x.font = '700 112px Bricolage, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('V', 256, 380);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function initCards(atlas) { atlas.colorSpace = T.SRGBColorSpace; atlas.anisotropy = 8; const o = { roughness: .42, envMapIntensity: .6 }; faceMat = new T.MeshStandardMaterial({ map: atlas, ...o, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: .16 }); backMat = new T.MeshStandardMaterial({ map: backTexture(), ...o }); edgeMat = new T.MeshStandardMaterial({ color: 0xf3efe6, roughness: .7 }); backGeo = face(-TH / 2, [0, 0, 1, 1], true); }
export function setFaceGlow(v) { faceMat.emissive.setScalar(v); faceMat.emissiveMap = faceMat.map; faceMat.needsUpdate = true; }
export function makeCard(id) {
  const m = new T.Group(); const back = new T.Mesh(backGeo, backMat); back.castShadow = true; m.add(back); m.userData.card = null; setFace(m, id); return m;
}
export function setFace(m, id) {
  if (m.userData.card === id) return; m.userData.card = id; if (m.userData.f) m.remove(m.userData.f); m.userData.f = null; const k = id == null ? 'e' : id % 52;
  if (!geos.has(k)) { if (k === 'e') geos.set(k, face(TH / 2, [0, 0, 1, 1])); else { const s = Math.floor(k / 13), r = k % 13; geos.set(k, face(TH / 2, [r / 13 + .0006, 1 - (s + 1) / 4 + .0008, 1 / 13 - .0012, .25 - .0016])); } }
  const f = new T.Mesh(geos.get(k), k === 'e' ? edgeMat : faceMat); f.castShadow = true; f.receiveShadow = true; m.userData.f = f; m.add(f);
}
export function fanLayout(i, n, step = .15, maxSpan = 1.15, rad = .115) { const st = n > 1 ? Math.min(step, maxSpan / (n - 1)) : 0, a = -(i - (n - 1) / 2) * st; return { x: -Math.sin(a) * rad, y: Math.cos(a) * rad - rad, r: a, z: i * .0009 }; }
let dimMat; // kort som inte får läggas just nu
export function dim(m, on) { if (m.userData.dim === on || !m.userData.f) return; m.userData.dim = on; dimMat ??= Object.assign(faceMat.clone(), { color: new T.Color(0x6f7673), emissiveIntensity: .03 }); m.userData.f.material = on ? dimMat : faceMat; }
