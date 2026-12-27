// Allt runt spelet: uppkoppling, menyer, chatt, skyltar. Det som är eget för spelet kommer in som G från main.js
import { TableScene } from './table.js'; import * as snd from './sound.js'; import G from './game.js';
const $ = s => document.querySelector(s), ui = $('#ui'), hud = $('#hud'), tags = $('#tags'), dlg = $('#dlg');
export { $, snd };
export function h(tag, a, ...kids) { const [t, ...c] = tag.split('.'), e = document.createElement(t || 'div'); if (c.length) e.className = c.join(' '); for (const k in a ?? {}) k.startsWith('on') ? e.addEventListener(k.slice(2), a[k]) : k === 'html' ? e.innerHTML = a[k] : a[k] === true ? e.setAttribute(k, '') : a[k] !== false && a[k] != null && e.setAttribute(k, a[k]); e.append(...kids.flat().filter(x => x != null && x !== false)); return e; }
export const get = (k, d) => { try { return localStorage.getItem(G.id + '.' + k) ?? d; } catch { return d; } }; export const put = (k, v) => { try { localStorage.setItem(G.id + '.' + k, v); } catch { } };
const FACES = ['m1', 'f1', 'm3', 'f6', 'm2', 'f3', 'm5', 'f2', 'm6', 'f4', 'm4', 'f5'], face = c => `/assets/face_${c}.webp`;
const me = { name: get('namn', ''), char: get('figur', FACES[Math.random() * 12 | 0]) }; let solo = { size: +get('antal', 4), level: get('niva', 'normal') }; solo.size = Math.min(G.max, Math.max(2, solo.size));
export let S = null; export const A = { get S() { return S; }, get scene() { return scene; }, send, toast, bubble, quiet: () => bubbles.clear(), render: () => S && render(), name: i => i === S.me ? 'Du' : S.seats[i]?.name };
let ws, my = null, want = null, tries = 0, sheet = null, chat = false, deadline = 0, codeInUrl = new URLSearchParams(location.search).get('bord')?.toUpperCase().slice(0, 5), menuView = 'home', seen = -1, helpShown = false;
function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }
let scene; try { scene = new TableScene($('#c'), { card: (c, t) => G.card(A, c, t), target: (c, t) => G.target?.(A, c, t), sound: snd.play }); } catch (e) { $('#load p').textContent = 'Webbläsaren kan inte visa 3D. Prova Chrome, Edge eller Safari med grafikacceleration påslagen.'; $('.bar').hidden = true; throw e; }

// ---- uppkoppling
function connect() { return new Promise((ok, no) => { if (ws?.readyState === 1) return ok(); ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); const w = ws; w.onopen = () => { tries = 0; ok(); }; w.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch (x) { console.error(x); } }; w.onerror = () => no(new Error('nät')); w.onclose = e => { if (w !== ws) return; if (e.code === 4001) { S = null; my = null; menu(); return toast('Du spelar redan i en annan flik.', 5000); } if (my) again(); }; }); }
function send(o) { return ws?.readyState === 1 && ws.send(JSON.stringify(o)); }
function again() { if (++tries > 40) { my = null; S = null; menu(); return toast('Tappade kontakten med servern.'); } toast('Ansluter igen …', 4000); setTimeout(() => { if (my) enter({ t: 'join', code: my.code, token: my.token }, true).catch(() => { }); }, Math.min(6000, 600 * tries)); }
async function enter(o, silent) { want = o; try { if (!silent) toast('Ansluter till bordet …', 60000); await connect(); send({ ...o, name: me.name, char: me.char }); } catch (e) { if (!silent) toast('Får ingen kontakt med servern. Försök igen om en liten stund.', 5000); throw e; } }
const tokens = () => { try { return JSON.parse(get('platser', '{}')); } catch { return {}; } };
function onMsg(m) {
  if (m.t === 'you') { my = m; const t = tokens(); t[m.code] = m.token; put('platser', JSON.stringify(Object.fromEntries(Object.entries(t).slice(-12)))); sessionStorage.setItem(G.id + '.bord', m.code); $('#toast').classList.remove('on'); }
  else if (m.t === 'error') { if (m.code === 'noroom') { forget(); } S = null; menu(); toast(m.msg, 5500); }
  else if (m.t === 'say') heard(m);
  else if (m.t === 'state') { const first = !S; S = m; deadline = m.left != null ? performance.now() + m.left : 0; if (first && m.phase !== 'lobby') scene.snap = true; if (m.seq !== seen) { seen = m.seq; events(m); } render(first); }
}
function forget() { sessionStorage.removeItem(G.id + '.bord'); my = null; codeInUrl = null; history.replaceState(null, '', '/'); }
function events(m) {
  const e = m.ev; if (!e) { G.state?.(A, m); return; }
  if (e.k === 'join' && e.name !== me.name) toast(e.took ? `${e.name} hoppade in och tog över efter ${e.took}` : `${e.name} satte sig vid bordet`);
  if (e.k === 'leave') toast(`${e.name} lämnade bordet`);
  if (e.k === 'deal') { sheet = null; if (m.me < 0) toast('Du får en stol från nästa giv', 5000); } if (e.k === 'score') { sheet = null; setTimeout(() => { if (S?.phase === 'score') { sheet = 'round'; render(); } }, 700); } G.event(A, m, e); G.state?.(A, m);
}
// ---- pratbubblor
const bubbles = new Map(); function bubble(pid, text) { bubbles.set(pid, { text, till: performance.now() + 2600 + text.length * 55 }); }
// ---- chatt: ligger utanför det som ritas om, så att det man skriver aldrig försvinner
const PHR = G.phrases, cbox = $('#chat'), clog = h('div.log', { role: 'log' }), cin = h('input', { type: 'text', maxlength: 140, placeholder: 'Skriv något …', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Skriv ett meddelande' });
const say = t => { t = t.trim(); if (!t) return; send({ t: 'say', text: t }); if (innerWidth < 900) openChat(false); }; // på mobil: visa korten igen direkt
const cform = h('form', { onsubmit: e => { e.preventDefault(); say(cin.value); cin.value = ''; } }, cin, h('button.btn.pri', { type: 'submit' }, 'Skicka'));
const cpanel = h('div.cpanel', { hidden: true }, h('div.chead', null, 'Chatt', h('button', { 'aria-label': 'Stäng chatten', onclick: () => openChat(false) }, '×')), clog, h('div.quick', null, PHR.map(p => h('button', { onclick: () => say(p) }, p))), cform), cbtn = h('button.copen', { onclick: () => openChat(true) }, 'Säg något');
cbox.append(cpanel, cbtn); cpanel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') openChat(false); });
function openChat(v) { chat = v; cpanel.hidden = !v; cbtn.hidden = v; cbtn.classList.remove('new'); cbtn.textContent = 'Säg något'; if (v) { clog.scrollTop = clog.scrollHeight; cin.focus(); } else cin.blur(); }
function heard(m) { const mine = m.pid === my?.pid; bubble(m.pid, m.text); clog.append(h('p' + (mine ? '.mine' : ''), null, h('b', null, mine ? 'Du' : m.name), ' ' + m.text)); while (clog.children.length > 60) clog.firstChild.remove(); clog.scrollTop = clog.scrollHeight; if (!chat && !mine) { cbtn.classList.add('new'); cbtn.textContent = 'Nytt i chatten'; } if (!mine) snd.play('msg'); }
visualViewport?.addEventListener('resize', () => { cbox.style.setProperty('--kb', Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'); });

// ---- meny
const back = (v = 'home') => h('button.link', { onclick: () => { menuView = v; menu(); } }, '← Tillbaka');
function named(fn) { return () => { const i = ui.querySelector('input[name=namn]'); if (i) me.name = i.value.trim().slice(0, 16); if (!me.name) { toast('Skriv ditt namn först'); i?.focus(); return; } put('namn', me.name); put('figur', me.char); fn(); }; }
const who = () => h('div.who', null, h('button.face', { 'aria-label': 'Byt figur', onclick: () => { const i = ui.querySelector('input[name=namn]'); if (i) me.name = i.value; menuView = 'faces'; menu(); } }, h('img', { src: face(me.char), alt: '' }), h('span', null, 'Byt')), h('label', null, 'Ditt namn', h('input', { type: 'text', name: 'namn', maxlength: 16, value: me.name, placeholder: 'Skriv ditt namn', autocomplete: 'nickname', oninput: e => me.name = e.target.value })));
const seg = (o, v, fn) => h('div.seg', null, Object.entries(o).map(([k, t]) => h('button', { 'aria-pressed': String(k === v), onclick: () => fn(k) }, t))), LV = { easy: 'Lätt', normal: 'Normal', hard: 'Svår' };
const step = (v, lo, hi, fn) => h('div.step', null, h('button', { 'aria-label': 'Färre', onclick: () => v > lo && fn(v - 1) }, '−'), h('b', null, v + ' spelare'), h('button', { 'aria-label': 'Fler', onclick: () => v < hi && fn(v + 1) }, '+'));
const joinCode = c => enter({ t: 'join', code: c, token: tokens()[c] }).catch(() => { });
function menu() {
  const lob = S?.phase === 'lobby', inGame = S && !lob; scene.mode = inGame ? 'play' : 'menu'; hud.hidden = !inGame; cbox.hidden = !S || !!S.solo; if (!S) { clog.replaceChildren(); openChat(false); } ui.hidden = !!inGame; if (inGame) return; if (!S) demo(); let m;
  if (lob) {
    const host = S.host === my?.pid, url = location.origin + '/?bord=' + S.code, share = async () => { try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: G.title, text: 'Kom och spela ' + G.title + '!', url }); else { await navigator.clipboard.writeText(url); toast('Länken är kopierad. Skicka den till polarna!'); } } catch { } };
    m = h('div.menu', null, h('h2', null, 'Ditt bord'), h('div.inv', null, h('b', null, S.code), url), h('button.btn' + (host && S.seats.length > 1 ? '' : '.pri'), { onclick: share }, 'Dela inbjudningslänk'),
      h('div.list', null, S.seats.map(s => h('div', null, h('img', { src: face(s.char), alt: '' }), s.name, h('em', null, s.pid === S.host ? 'Värd' : s.on ? '' : 'Tappat kontakten'))), S.size > S.seats.length && h('div.empty', null, `${S.size - S.seats.length} ${S.size - S.seats.length === 1 ? 'plats fylls' : 'platser fylls'} av bottar`)),
      host ? [step(S.size, Math.max(2, S.seats.length), G.max, v => send({ t: 'config', size: v })), S.size > S.seats.length && seg(LV, S.level, k => send({ t: 'config', level: k })), h('button.btn.pri', { onclick: () => send({ t: 'start' }) }, 'Starta partiet'), h('p', null, 'Polare kan hoppa in även när partiet är igång.')] : h('p', null, 'Väntar på att värden startar partiet …'), h('button.link', { onclick: leave }, 'Lämna bordet'));
  } else if (menuView === 'faces') m = h('div.menu', null, h('h2', null, 'Vem är du vid bordet?'), h('div.faces', null, FACES.map(c => h('button', { 'aria-pressed': String(c === me.char), 'aria-label': 'Figur', onclick: () => { me.char = c; put('figur', c); menuView = 'home'; menu(); } }, h('img', { src: face(c), alt: '' })))), back());
  else if (menuView === 'solo') m = h('div.menu', null, h('h2', null, 'Spela mot bottar'), step(solo.size, 2, G.max, v => { solo.size = v; put('antal', v); menu(); }), seg(LV, solo.level, k => { solo.level = k; put('niva', k); menu(); }), h('button.btn.pri', { onclick: () => enter({ t: 'create', solo: true, ...solo }).catch(() => { }) }, 'Sätt dig vid bordet'), back());
  else if (codeInUrl) m = h('div.menu', null, h('h1', null, G.title), h('p', null, `Du är bjuden till bord ${codeInUrl}. Är partiet redan igång hoppar du rakt in.`), who(), h('button.btn.pri', { onclick: named(() => joinCode(codeInUrl)) }, 'Sätt dig vid bordet'), h('button.link', { onclick: () => { forget(); menu(); } }, 'Till startmenyn'));
  else if (menuView === 'code') m = h('div.menu', null, h('h2', null, 'Gå med vid ett bord'), h('label', null, 'Bordskod', h('input', { type: 'text', name: 'kod', maxlength: 5, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'T.ex. K7M2P', style: 'text-transform:uppercase;letter-spacing:.15em' })), h('button.btn.pri', { onclick: () => { const c = ui.querySelector('input[name=kod]').value.trim().toUpperCase(); c.length === 5 ? joinCode(c) : toast('Koden är fem tecken'); } }, 'Gå med'), back());
  else m = h('div.menu', null, h('h1', null, G.title), who(), h('button.btn.pri.big', { onclick: named(() => enter({ t: 'create', size: 4, level: solo.level }).catch(() => { })) }, h('span', null, 'Spela med polare', h('small', null, 'Skapa ett bord och skicka länken'))), h('button.btn.big', { onclick: named(() => { menuView = 'solo'; menu(); }) }, h('span', null, 'Spela mot bottar', h('small', null, 'Starta direkt, 2–' + G.max + ' vid bordet'))), h('div.row', null, h('button.btn', { onclick: named(() => { menuView = 'code'; menu(); }) }, 'Ange kod'), h('button.btn', { onclick: rules }, 'Spelregler')));
  ui.replaceChildren(m);
}
function leave() { send({ t: 'leave' }); forget(); S = null; sheet = null; menuView = 'home'; scene.S && (scene.S = null); menu(); }
let demoOn = false; function demo() { if (scene.S?.demo) return; const n = ['m2', 'f1', 'm3', 'f4']; scene.sync({ demo: true, seq: -1, code: 'demo', me: -1, hand: [], turn: 1, dealer: 0, seats: n.map((c, i) => ({ pid: 'd' + i, name: '', char: c, on: true, score: 0, ...G.demo.seat(i) })), ...G.demo.state }); }
function rules() { dlg.replaceChildren(h('div.paper', null, h('h2', null, 'Så spelar du ' + G.title), h('div.rules', { html: G.rules }), h('button.btn', { onclick: () => dlg.close() }, 'Stäng'))); dlg.showModal(); }
// ---- spelvyn
const I = { list: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/></svg>', inv: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M18 8v6M15 11h6"/></svg>', on: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/></svg>', q: '<svg viewBox="0 0 24 24"><path d="M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500v.1"/><circle cx="12" cy="12" r="9"/></svg>', out: '<svg viewBox="0 0 24 24"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>' };
const tool = (i, t, fn, lab) => h('button', { 'aria-label': t, title: t, onclick: fn, html: I[i] + (lab ? `<span>${lab}</span>` : '') });
async function invite() { const url = location.origin + '/?bord=' + S.code; try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: G.title, text: 'Hoppa in och spela ' + G.title + '!', url }); else { await navigator.clipboard.writeText(url); toast('Länken är kopierad. Polaren hoppar rakt in i partiet.', 3500); } } catch { toast(url, 8000); } }
function render(first) {
  if (scene.ready) scene.sync(S); if (S.phase === 'lobby') { history.replaceState(null, '', S.solo ? '/' : '/?bord=' + S.code); return menu(); }
  if (scene.mode !== 'play' || first) { menu(); history.replaceState(null, '', S.solo ? '/' : '/?bord=' + S.code); }
  const mine = S.turn === S.me && S.me >= 0, m = S.seats[S.me]; if (mine && !render.was) snd.play('turn'); render.was = mine;
  const own = m && G.own(A, m), k = [h('div.top', null, h('div.info', null, h('b', null, `Giv ${S.round + 1}`), h('span', null, G.status(A))), h('div.tools', null, !S.solo && tool('inv', 'Bjud in', invite, 'Bjud in'), tool('q', 'Spelregler', rules), tool(snd.soundOn() ? 'on' : 'off', 'Ljud', () => { snd.setSound(!snd.soundOn()); render(); }), tool('out', 'Lämna', () => { if (S.phase === 'score' || confirm(S.solo ? 'Avsluta partiet?' : 'Lämna bordet? En bot tar över din plats.')) leave(); }))),
    h('div.mid', null, S.phase === 'score' ? null : S.me < 0 ? h('div.say', null, 'Du får en stol när nästa giv börjar') : S.phase === 'deal' ? h('div.say', null, 'Korten delas ut') : G.middle(A, mine), deadline && (S.turn != null || G.clock?.(S)) ? h('div.time', null, h('i', { id: 'tick' })) : null)];
  if (own) k.push(h('div.own', null, h('b', null, own[0]), h('span', null, own[1])));
  if (sheet === 'round' && S.phase === 'score') { const host = S.host === my?.pid; k.push(h('div.sheet', null, h('div.paper', null, h('h2', null, G.headline(A)), h('div.pod.tw', null, G.result(A).map(r => h('div' + (r.top ? '.top1' : ''), null, h('img', { src: face(S.seats[r.i].char), alt: '' }), h('span', null, h('b', null, A.name(r.i)), h('small', null, r.sub)), h('em', null, r.right)))), h('div.btns', null, host && !S.solo && h('button.btn.sec', { onclick: () => send({ t: 'lobby' }) }, 'Ändra bordet'), m && h('button.btn', { disabled: m.ready, onclick: () => send({ t: 'ready' }) }, m.ready ? 'Väntar på de andra …' : 'Spela en till'))))); }
  hud.replaceChildren(...k.filter(Boolean));
}
// ---- skyltar för korten på bordet: valör och färg i stort
export const RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SYM = ['\u2660\uFE0E', '\u2665\uFE0E', '\u2663\uFE0E', '\u2666\uFE0E']; const markEls = new Map();
function drawMarks() {
  const on = S && scene.mode === 'play' && scene.S && !scene.S.demo && !sheet && S.phase !== 'lobby', list = on ? scene.marks() : [], keep = new Set();
  for (const k of list) { const s = k.card == null ? 0 : Math.floor(k.card / 13), key = (k.text ?? k.card) + '|' + k.cls + '|' + (k.n ?? ''); keep.add(k.id); let e = markEls.get(k.id); if (!e) { e = h('div'); markEls.set(k.id, e); tags.append(e); } if (e.key !== key) { e.key = key; e.className = `mark ${k.cls}${s % 2 ? ' red' : ''}`; e.replaceChildren(...(k.text != null ? [k.text] : [RANK[k.card % 13], h('i', null, SYM[s]), k.n > 1 ? h('small', null, '×' + k.n) : ''])); } e.style.left = (k.x + 1) / 2 * innerWidth + 'px'; e.style.top = (1 - k.y) / 2 * innerHeight + 'px'; }
  for (const [k, e] of markEls) if (!keep.has(k)) { e.remove(); markEls.delete(k); }
}
// ---- namnskyltar
const tagEls = new Map(); function drawTags() {
  drawMarks();
  if (!S || scene.mode !== 'play' || !scene.S || scene.S.demo) { if (tagEls.size) { for (const e of tagEls.values()) e.remove(); tagEls.clear(); } return; } const now = performance.now(), keep = new Set();
  for (const t of scene.tags()) { const s = scene.S.seats[t.i]; if (!s) continue; keep.add(s.pid); let e = tagEls.get(s.pid); if (!e) { e = h('div.tag'); tagEls.set(s.pid, e); tags.append(e); } const b = bubbles.get(s.pid), bt = b && b.till > now ? b.text : ''; const line = !s.on ? 'Tappat kontakten' : G.tag(A, s, t.i), key = [s.name, line, bt, scene.S.turn === t.i].join('|');
    if (e.key !== key) { e.key = key; e.className = 'tag' + (scene.S.turn === t.i ? ' turn' : '') + (s.on ? '' : ' off'); e.replaceChildren(s.name, h('span', null, line), ...(bt ? [h('div.bub', null, bt)] : [])); e.w = e.offsetWidth / 2 + 6; e.bub = e.querySelector('.bub'); e.bw = e.bub ? e.bub.offsetWidth / 2 + 6 : 0; }
    let x = Math.min(innerWidth - e.w, Math.max(e.w, (t.x + 1) / 2 * innerWidth)); if (innerHeight < 520) x = x < 200 ? e.w + 8 : x > innerWidth - 260 ? innerWidth - e.w - 8 : x; const y = Math.min(innerHeight * .5, Math.max((innerHeight < 520 ? x > 190 && x < innerWidth - 280 : x > 290 && x < innerWidth - 400) ? 56 : innerHeight < 520 ? 104 : 118, (1 - t.y) / 2 * innerHeight)); e.style.left = x + 'px'; e.style.top = y + 'px'; if (e.bub) e.bub.style.marginLeft = Math.max(0, e.bw - x) - Math.max(0, x + e.bw - innerWidth) + 'px'; }
  for (const [k, e] of tagEls) if (!keep.has(k)) { e.remove(); tagEls.delete(k); }
  // skyltar som hamnar på varandra flyttas isär
  const a = [...tagEls.values()].map(e => ({ e, x: parseFloat(e.style.left), y: parseFloat(e.style.top) })).sort((p, q) => p.x - q.x); for (let i = 1; i < a.length; i++) for (let j = 0; j < i; j++) if (Math.abs(a[i].x - a[j].x) < a[i].e.w + a[j].e.w - 6 && Math.abs(a[i].y - a[j].y) < 44) { a[i].y = a[j].y + 46; a[i].e.style.top = a[i].y + 'px'; }
  const tk = $('#tick'); if (tk && deadline) tk.style.transform = `scaleX(${Math.max(0, (deadline - now) / 60000)})`;
}
const fit = () => hud.style.setProperty('--hand', (innerHeight < 520 ? 32 : 23) + 'vh'); fit(); addEventListener('resize', fit);
let last = 0; function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000 || .016); last = t; scene.frame(dt); if (!document.hidden && t > 4000 && !window.__still) scene.quality(dt); drawTags(); }
(async () => {
  addEventListener('contextmenu', e => e.target.tagName !== 'INPUT' && e.preventDefault());
  try { await scene.load(p => $('.bar i').style.width = Math.round(p * 85) + '%'); } catch (e) { console.error(e); $('#load p').textContent = 'Något gick fel när spelet laddades. Ladda om sidan.'; return; }
  scene.ready = true; menu(); if (S) render(); window.__spel = { scene, drawTags, get S() { return S; } }; $('.bar i').style.width = '100%'; if (!window.__still) requestAnimationFrame(loop); $('#load').classList.add('off');
  const c = sessionStorage.getItem(G.id + '.bord'), t = c && tokens()[c]; if (t && me.name && (!codeInUrl || codeInUrl === c)) joinCode(c);
})();
