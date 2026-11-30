// Tone Zone Survivors - MVP. Plain canvas, no build step. Open index.html.
(() => {
'use strict';
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let W, H;
// World zoom: the arena is drawn ZOOM x bigger so units read on a phone. 1.5 (phones/laptops) or 2 (big screens) keeps
// 2x sprites on whole device pixels (3 or 4 per art pixel). VW/VH = world units visible on screen; gameplay 'on screen' uses them.
let ZOOM = 1.5, VW, VH;
// Size to the visible viewport (visualViewport excludes the mobile URL bar; innerHeight can lag behind it).
function viewSize() { const v = window.visualViewport; return v ? { w: Math.round(v.width), h: Math.round(v.height) } : { w: innerWidth, h: innerHeight }; }
function resize() { const s = viewSize(); if (s.w === W && s.h === H) return; W = cv.width = s.w; H = cv.height = s.h; ZOOM = Math.min(W, H) >= 900 ? 2 : 1.5; VW = W / ZOOM; VH = H / ZOOM; }
addEventListener('resize', resize); addEventListener('orientationchange', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
resize();

// ---------- input ----------
const keys = {};
addEventListener('keydown', e => { unlockAudio(); keys[e.key.toLowerCase()] = true; onKey(e.key.toLowerCase()); syncAmbience(); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let touch = null; // {sx,sy,x,y}
// On-screen dash button (touch has no Shift/Space): 64px circle bottom-right, 48px+ hit target.
let touchUi = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function dashBtn() { return { x: W - 58, y: H - 66, r: 40 }; }
function hitDash(px, py) { const b = dashBtn(); return Math.hypot(px - b.x, py - b.y) <= b.r + 8; }
// PLANT button sits above DASH (touch has no F key).
function plantBtn() { return { x: W - 58, y: H - 162, r: 36 }; }
function hitPlant(px, py) { const b = plantBtn(); return Math.hypot(px - b.x, py - b.y) <= b.r + 8; }
function nextSeedBtn() { return { x: W - 150, y: H - 162, r: 26 }; }
function hitNextSeed(px, py) { const b = nextSeedBtn(); return Math.hypot(px - b.x, py - b.y) <= b.r + 8; }
// WARD button sits above PLANT (touch has no B key).
function wardBtn() { return { x: W - 58, y: H - 258, r: 32 }; }
function hitWard(px, py) { const b = wardBtn(); return Math.hypot(px - b.x, py - b.y) <= b.r + 8; }
// Pause button: 44px square under the kills plate (top-right, away from both thumbs).
function pauseBtn() { return { x: W - 62, y: 88, w: 52, h: 52 }; }
// The joystick follows ONE finger (by pointerId). A second finger on DASH or PAUSE must not move it
// or end it; before this, the dash finger hijacked the stick and the dash aimed at the button.
cv.addEventListener('pointerdown', e => {
  unlockAudio();
  if (e.pointerType === 'touch') touchUi = true;
  if (state === 'play' && inRect(pauseBtn(), e.clientX, e.clientY)) { state = 'pause'; return; }
  if (state === 'play' && touchUi && hitNextSeed(e.clientX, e.clientY)) { onKey('c'); return; }
  if (state === 'play' && touchUi && hitDash(e.clientX, e.clientY)) { onKey('shift'); return; }
  if (state === 'play' && touchUi && hitWard(e.clientX, e.clientY)) { onKey('b'); return; }
  if (state === 'play' && touchUi && hitPlant(e.clientX, e.clientY)) { onKey('f'); return; }
  if (state === 'play' && touch) return; // stick already held by another finger
  touch = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY };
  if (state !== 'play') onKey('tap', e);
});
cv.addEventListener('pointermove', e => { if (touch && e.pointerId === touch.id) { touch.x = e.clientX; touch.y = e.clientY; } });
const endTouch = e => { if (touch && e.pointerId === touch.id) touch = null; };
addEventListener('pointerup', e => { unlockAudio(); endTouch(e); }); addEventListener('pointercancel', endTouch);
// Auto-pause when the tab/app goes to the background (phone lock, app switch).
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') { state = 'pause'; touch = null; } syncAmbience(); });

// ---------- data ----------
const WEAPONS = {
  bolt:  { name: 'Magic Bolt', desc: 'Fires at nearest enemy', max: 6 },
  possess: { name: 'Possession', desc: 'Turns the nearest foe into your ghost', max: 6 },
  phantom: { name: 'Phantom Step', desc: 'Dashes leave a decoy that lures, then bursts', max: 6 },
  boomer: { name: 'Boomerang', desc: 'Flies out and returns, piercing', max: 6 },
  whip:  { name: 'Whip', desc: 'Wide arc slash at nearest foe', max: 6 },
  thorn: { name: 'Thornseed', desc: 'Brambles in your wake; crops grow thorns', max: 6 },
  zap:   { name: 'Lightning', desc: 'Strikes random foes on screen', max: 6 },
  mine:  { name: 'Mines', desc: 'Drops mines that blast foes', max: 6 },
  frost: { name: 'Frost Shards', desc: 'Ring of shards that slow foes', max: 6 },
};
const PASSIVES = {
  might:  { name: 'Might', desc: '+20% damage', max: 5 },
  speed:  { name: 'Swiftness', desc: '+12% move speed', max: 5 },
  health: { name: 'Vitality', desc: '+25 max HP, heal', max: 5 },
  magnet: { name: 'Magnet', desc: '+40% pickup range', max: 5 },
  haste:  { name: 'Haste', desc: '-10% cooldowns', max: 5 },
  soul:   { name: 'Soul Eater', desc: 'Kills heal 0.25 HP', max: 5 },
  luck:   { name: 'Luck', desc: '+30% pickup drop chance', max: 5 },
  rooted: { name: 'Rooted', desc: 'Stand still: -12% dmg, chop +40%', max: 5 },
  green:  { name: 'Green Thumb', desc: 'Crops grow 30% faster, +30% seeds', max: 5 },
};
// Evolution: a maxed weapon + its paired passive, opened via a boss coffin, jumps to level 8 (EVO).
const EVOLVE = { bolt: 'haste', possess: 'might', phantom: 'magnet', boomer: 'speed', whip: 'health', thorn: 'green', zap: 'soul', mine: 'luck', frost: 'rooted' };
const EVO_LVL = 8;
const ENEMY_TYPES = [
  { name: 'bat',   hp: 8,   speed: 70,  r: 9,  dmg: 6,  xp: 1, color: '#a78bfa', from: 0 },
  { name: 'ghoul', hp: 22,  speed: 55,  r: 12, dmg: 9,  xp: 2, color: '#6ee7b7', from: 45 },
  { name: 'imp',   hp: 14,  speed: 105, r: 8,  dmg: 8,  xp: 2, color: '#fb923c', from: 90 },
  { name: 'brute', hp: 90,  speed: 45,  r: 18, dmg: 16, xp: 8, color: '#f87171', from: 150 },
  { name: 'wisp',  hp: 6,   speed: 120, r: 6,  dmg: 5,  xp: 1, color: '#67e8f9', from: 120, pack: 5 }, // spawns in a swarm
  { name: 'bloat', hp: 40,  speed: 50,  r: 14, dmg: 10, xp: 3, color: '#bef264', from: 180, split: 3 }, // bursts into mini bloats
  { name: 'dasher', hp: 30, speed: 60,  r: 10, dmg: 12, xp: 4, color: '#f472b6', from: 200, lunges: true }, // periodic 3.5x speed lunge
  { name: 'troll', hp: 70, speed: 50,  r: 15, dmg: 14, xp: 6, color: '#65a30d', from: 270, regen: true }, // heals 8% max HP/s unless hit in the last 1.5s
  { name: 'wraith', hp: 60, speed: 80, r: 11, dmg: 14, xp: 7, color: '#c4b5fd', from: 300, spr: 'bat', blinks: true }, // 5:00 spike enemy: blinks 100px toward the player every 4s
  { name: 'golem', hp: 220, speed: 35,  r: 22, dmg: 22, xp: 15, color: '#94a3b8', from: 240 },
];
const BOSS_EVERY = 120; // seconds
const CLIMAX_AT = 540, SLAM_EVERY = 5, SLAM_WARN = 1, SLAM_R = 130; // 9:00 titan boss; telegraphed ground slam
const WIN_TIME = 600; // survive this long to win (10:00)
const HORDE_EVERY = 75; // seconds; ring of enemies closes in on the player
const ELITE_FROM = 180, ELITE_CHANCE = 0.04; // from 3:00, a normal spawn may be an elite
const LANE_WARN = 1.5, LANE_TIME = 3, LANE_RATE = 12, LANE_SPEED = 240, LANE_HALF = 70; // swarm lane: every other event

// ---------- state ----------
let state = 'title'; // title | play | levelup | dead | pause
let G; // game world
const best = +(localStorage.getItem('tzs_best') || 0);

// ---------- meta upgrades (gold persists in localStorage; buy on title with 1-3) ----------
const META = {
  hp:  { name: 'Toughness', desc: '+10 starting HP', max: 10, cost: l => 20 + l * 15 },
  dmg: { name: 'Power', desc: '+5% damage', max: 10, cost: l => 30 + l * 20 },
  spd: { name: 'Fleetfoot', desc: '+3% move speed', max: 8, cost: l => 25 + l * 20 },
};
const META_KEYS = Object.keys(META);
function loadMeta() { try { return JSON.parse(localStorage.getItem('tzs_meta')) || {}; } catch (err) { return {}; } }
const getGold = () => +(localStorage.getItem('tzs_gold') || 0);
function buyMeta(k) {
  const m = loadMeta(), l = m[k] || 0, d = META[k];
  if (!d || l >= d.max || getGold() < d.cost(l)) return false;
  localStorage.setItem('tzs_gold', getGold() - d.cost(l)); m[k] = l + 1; localStorage.setItem('tzs_meta', JSON.stringify(m));
  return true;
}

// ---------- characters (title: left/right to choose) ----------
const CHARS = [
  { name: 'Mage',   w: 'bolt',  desc: 'Magic Bolt. Balanced.',          hp: 0,  spd: 1,    dmg: 1,    color: '#f8fafc' },
  { name: 'Knight', w: 'whip',  desc: 'Whip. +30 HP, slower.',          hp: 30, spd: 0.92, dmg: 1,    color: '#93c5fd' },
  { name: 'Druid',  w: 'thorn', desc: 'Thornseed. +10% speed.',           hp: 0,  spd: 1.1,  dmg: 1,    color: '#86efac' },
  { name: 'Rogue',  w: 'boomer', desc: 'Boomerang. +15% dmg, -20 HP.',   hp: -20, spd: 1.05, dmg: 1.15, color: '#fda4af' },
  { name: 'Pyro',   w: 'mine',  desc: 'Mines. -10% speed.',              hp: 0,  spd: 0.9,  dmg: 1,    color: '#fdba74' },
  { name: 'Storm',  w: 'zap',   desc: 'Lightning splash.',              hp: 0,  spd: 1,    dmg: 1,    color: '#7dd3fc', zapSplash: 40 },
];
function charSpr(ch) { return 'player_' + ch.name.toLowerCase(); }
let charIdx = Math.min(CHARS.length - 1, +(localStorage.getItem('tzs_char') || 0));
let hard = localStorage.getItem('tzs_hard') === '1'; // Hard: +40% spawns, +50% gold
function toggleHard() { hard = !hard; try { localStorage.setItem('tzs_hard', hard ? '1' : '0'); } catch (err) {} }
function pickChar(d) { charIdx = (charIdx + d + CHARS.length) % CHARS.length; try { localStorage.setItem('tzs_char', charIdx); } catch (err) {} }

function newGame() {
  stopAmbience();
  const mu = loadMeta(), ch = CHARS[charIdx];
  G = {
    t: 0, kills: 0, spawnAcc: 0, nextBoss: BOSS_EVERY, nextHorde: HORDE_EVERY, hordeBanner: 0, bannerText: '', events: 0, lane: null,
    nextBell: 18, cam: { x: 0, y: 0 },
    p: { x: 0, y: 0, r: 10, hp: 120 + ch.hp + 10 * (mu.hp || 0), maxHp: 120 + ch.hp + 10 * (mu.hp || 0), speed: 140 * ch.spd * (1 + 0.03 * (mu.spd || 0)), dmgMul: ch.dmg * (1 + 0.05 * (mu.dmg || 0)), magnet: 60, cdMul: 1, hurt: 0, dashT: 0, dashCd: 0, face: { x: 1, y: 0 }, xp: 0, lvl: 1, need: 3, zapSplash: ch.zapSplash || 0 },
    w: { [ch.w]: 1 }, pa: {},
    enemies: [], shots: [], gems: [], booms: [], mines: [], bolts: [], hearts: [], vacs: [], bombs: [], ices: [], freeze: 0, chests: [], parts: [], shake: 0, fx: [], mineFx: [], texts: [],
    timers: { bolt: 0 }, brambles: [], decoys: [], souls: [],
    choices: [], gold: 0,
    rerolls: 1, // level-up rerolls left: one free per run, +1 per Luck level
    lvlT: 9, xpPulse: 0, // level-up moment: time since the card screen opened; XP bar glow
    cut: new Map(), chop: null, loot: [], crops: [], wards: [], seeds: 0, seedTypes: { pumpkin: 0, berry: 0, thorn: 0 }, seedType: 'pumpkin', wood: 0, harvests: 0, chopped: 0,
  };
}

// ---------- sound (WebAudio bleeps; M toggles mute) ----------
let ac = null, muted = false, lastSfx = 0;
let ambience = null;
function unlockAudio() {
  if (muted || typeof AudioContext === 'undefined') return;
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended' || ac.state === 'interrupted') ac.resume().catch(() => {});
  } catch (err) { muted = true; }
}
function stopAmbience() {
  if (!ambience) return;
  for (const o of ambience.voices) { o.stop(); o.disconnect(); }
  ambience.bus.disconnect(); ambience = null;
}
function syncAmbience() {
  if (muted || state !== 'play' || document.hidden || !ac || ac.state !== 'running') { stopAmbience(); return; }
  try {
    if (!ambience) {
      const bus = ac.createGain(); bus.gain.value = 1; bus.connect(ac.destination);
      ambience = { bus, voices: new Set() };
      for (const freq of [55, 82.5]) ambientTone(freq, 0.008);
    }
    if (G.t >= G.nextBell) {
      G.nextBell = G.t + 28 + Math.random() * 14;
      for (const [freq, vol] of [[220, 0.025], [587, 0.008]]) ambientTone(freq, vol, 4);
    }
  } catch (err) { stopAmbience(); muted = true; }
}
function ambientTone(freq, vol, dur = 0) {
  const a = ambience, now = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + 0.1);
  if (dur) g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(a.bus); a.voices.add(o);
  o.onended = () => { a.voices.delete(o); o.disconnect(); g.disconnect(); };
  o.start(now); if (dur) o.stop(now + dur);
}
function sfx(freq, dur = 0.08, type = 'square', vol = 0.04) {
  if (muted || typeof AudioContext === 'undefined') return;
  try {
    ac = ac || new AudioContext();
    const now = ac.currentTime; if (now - lastSfx < 0.02) return; lastSfx = now;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, now); o.frequency.exponentialRampToValueAtTime(freq * 0.5, now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(ac.destination); o.start(now); o.stop(now + dur);
  } catch (err) { muted = true; }
}
// Rising arpeggio (sfx() throttles notes closer than 20ms, so space them out).
function chime(notes) { notes.forEach((f, i) => setTimeout(() => sfx(f, 0.18, 'triangle', 0.05), i * 70)); }
const LVL_SLIDE = 0.28, LVL_GUARD = 0.35; // level-up: cards slide in over LVL_SLIDE s; taps ignored for LVL_GUARD s

// ---------- title screen layout (shared by render and tap hit-tests) ----------
// One centred column that fits 360px phones and desktop; every button is >= 44px tall.
function titleLayout() {
  const cw = Math.min(W - 24, 380), x = (W - cw) / 2;
  const total = 520, top = Math.max(8, Math.round((H - total) / 2)), sq = H < 560 ? 0.85 : 1;
  const L = { x, cw, top, sq };
  let y = top;
  L.titleY = y + 34; y += 96 * sq;
  L.portrait = { x: W / 2 - 44, y, w: 88, h: 88 };
  L.left = { x: x, y: y + 20, w: 52, h: 48 }; L.right = { x: x + cw - 52, y: y + 20, w: 52, h: 48 };
  y += 92;
  L.nameY = y + 14; L.descY = y + 34; y += 50 * sq;
  L.start = { x: x + 20, y, w: cw - 40, h: 54 }; y += 66 * sq;
  L.hard = { x, y, w: cw, h: 44 }; y += 54 * sq;
  L.goldY = y + 12; y += 26 * sq;
  L.meta = META_KEYS.map((k, i) => ({ x, y: y + i * 50 * sq, w: cw, h: 44 })); y += 150 * sq;
  L.bestY = y + 10;
  return L;
}
function pauseRects() {
  const pw = Math.min(W - 16, 320), px = (W - pw) / 2, py = H / 2 - 100;
  return { panel: { x: px, y: py, w: pw, h: 200 }, resume: { x: px + 20, y: py + 70, w: pw - 40, h: 52 }, menu: { x: px + 20, y: py + 134, w: pw - 40, h: 44 } };
}
function titleTap(px, py) {
  const L = titleLayout();
  if (inRect(L.left, px, py)) { pickChar(-1); sfx(440, 0.05, 'triangle', 0.04); return 'left'; }
  if (inRect(L.right, px, py)) { pickChar(1); sfx(440, 0.05, 'triangle', 0.04); return 'right'; }
  if (inRect(L.hard, px, py)) { toggleHard(); sfx(hard ? 180 : 360, 0.1, 'sawtooth', 0.04); return 'hard'; }
  const m = L.meta.findIndex(r => inRect(r, px, py));
  if (m >= 0) { buyMeta(META_KEYS[m]); return 'meta' + m; }
  if (inRect(L.start, px, py) || inRect(L.portrait, px, py)) { newGame(); state = 'play'; return 'start'; }
  return null;
}

function onKey(k, e) {
  if (k === 'm') { muted = !muted; return; }
  if (state === 'play' && (k === 'shift' || k === ' ') && G.p.dashCd <= 0 && G.p.face) { const mv = moveInput(), mm = Math.hypot(mv.x, mv.y); G.p.dashDir = mm > 0.05 ? { x: mv.x / mm, y: mv.y / mm } : { x: G.p.face.x, y: G.p.face.y }; G.p.dashT = 0.16; G.p.dashCd = 2.5 - 0.12 * (G.w.phantom || 0); if (G.w.phantom) spawnDecoy(); G.p.hurt = Math.max(G.p.hurt, 0.2); sfx(300, 0.08, 'triangle', 0.05); return; }
  if (state === 'play' && (k === 'f' || k === 'e')) { plant(); return; }
  if (state === 'play' && k === 'c') { cycleSeed(); return; }
  if (state === 'play' && k === 'b') { buildWard(); return; }
  if ((k === 'p' || k === 'escape') && (state === 'play' || state === 'pause')) { state = state === 'play' ? 'pause' : 'play'; return; }
  if (state === 'title' && (k === 'arrowleft' || k === 'a')) { pickChar(-1); return; }
  if (state === 'title' && (k === 'arrowright' || k === 'd')) { pickChar(1); return; }
  if (state === 'title' && k === 'h') { toggleHard(); return; }
  if (state === 'title' && k >= '1' && k <= '3') { buyMeta(META_KEYS[+k - 1]); return; }
  if (state === 'title' && k === 'tap' && e) { titleTap(e.clientX, e.clientY); return; }
  if (state === 'title' && (k === ' ' || k === 'enter')) { newGame(); state = 'play'; }
  else if (state === 'dead' && (k === 'escape' || k === 'm' || (k === 'tap' && e && e.clientY > H * 0.88))) { state = 'title'; }
  else if (state === 'dead' && (k === ' ' || k === 'enter' || k === 'tap')) { newGame(); state = 'play'; }
  else if (state === 'pause' && k === 'tap' && e) { const pr = pauseRects(); if (inRect(pr.menu, e.clientX, e.clientY)) state = 'title'; else state = 'play'; }
  else if (state === 'levelup') {
    let i = -1;
    if (k >= '1' && k <= '3') i = +k - 1;
    if (k === 'tap' && G.lvlT < LVL_GUARD) return; // a drag/tap already in flight must not pick a card
    if (k === 'tap' && e) i = pickAt(e.clientX, e.clientY);
    if (k === 'r' || (k === 'tap' && e && i < 0 && inRect(rerollRect(), e.clientX, e.clientY))) { reroll(); return; }
    if (i >= 0 && G.choices[i]) { applyChoice(G.choices[i]); state = 'play'; }
  }
}

// ---------- helpers ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
function nearest(from, maxD) {
  let best = null, bd = maxD * maxD;
  for (const e of G.enemies) { if (e.ally) continue; const d = dist2(from, e); if (d < bd) { bd = d; best = e; } }
  return best;
}
// Player damage: Rooted cuts it by 12% per level (max 60%) while standing still.
function hurtPlayer(d) {
  const p = G.p; if (p.rooted && !walking) d *= 1 - Math.min(0.6, 0.12 * p.rooted);
  d = Math.max(1, Math.round(d)); p.hp -= d; G.taken = (G.taken || 0) + d; return d;
}
function damage(e, amt, kx, ky) {
  if (e.ally) return; // possessed ghosts fight for you
  amt *= G.p.dmgMul * (G.p.fed > 0 ? 1.25 : 1); e.hp -= amt; e.flash = 0.08; e.hitT = 1.5;
  if (kx !== undefined) { e.x += kx; e.y += ky; }
  else if (!e.boss) { const dx = e.x - G.p.x, dy = e.y - G.p.y, d = Math.hypot(dx, dy) || 1; e.x += dx / d * 5; e.y += dy / d * 5; } // default nudge away from the player so hits read
  const big = !!(e.elite || e.boss || amt >= 30); // heavy hits read larger and gold
  G.texts.push({ x: e.x, y: e.y - e.r, s: Math.round(amt), t: big ? 0.7 : 0.5, big });
  if (e.hp <= 0 && (e.elite || e.boss)) G.hitstop = 0.06; // tiny freeze when a big enemy dies
  if (G.parts.length < 200) for (let i = 0; i < 2; i++) G.parts.push({ x: e.x, y: e.y, vx: rnd(-80, 80), vy: rnd(-80, 80), t: 0.3, c: e.color });
  if (e.hp <= 0 && G.parts.length < 200) for (let i = 0; i < 6; i++) G.parts.push({ x: e.x, y: e.y, vx: rnd(-140, 140), vy: rnd(-140, 140), t: 0.4, c: e.color }); // kill pop
  if (e.hp <= 0 && !e.boss && ['bat', 'ghoul', 'wraith'].includes(e.kind) && G.parts.length < 200) G.parts.push({ x: e.x, y: e.y - 4, vx: rnd(-8, 8), vy: -48, t: 0.9, c: '#a5f3fc', wisp: true }); // ghost wisp rises from slain undead
}

// ---------- level up ----------
function rollChoices() {
  const pool = [];
  for (const k in WEAPONS) { const l = G.w[k] || 0; if (l < WEAPONS[k].max) pool.push({ kind: 'w', k, lvl: l + 1 }); }
  const firstPick = G.p.lvl <= 2; // first level-up: three distinct weapons so the opening build is a real decision
  const fresh = pool.filter(c => !G.w[c.k]);
  if (firstPick && fresh.length >= 3) { fresh.sort(() => Math.random() - 0.5); return fresh.slice(0, 3); }
  for (const k in PASSIVES) { const l = G.pa[k] || 0; if (l < PASSIVES[k].max) pool.push({ kind: 'p', k, lvl: l + 1 }); }
  pool.sort(() => Math.random() - 0.5);
  return pool.slice(0, 3);
}
function applyChoice(c) {
  const p = G.p;
  if (c.kind === 'w') G.w[c.k] = c.lvl;
  else {
    G.pa[c.k] = c.lvl;
    if (c.k === 'might') p.dmgMul *= 1.2;
    if (c.k === 'speed') p.speed *= 1.12;
    if (c.k === 'health') { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 40); }
    if (c.k === 'magnet') p.magnet *= 1.4;
    if (c.k === 'haste') p.cdMul *= 0.9;
    if (c.k === 'soul') p.soulHeal = (p.soulHeal || 0) + 0.25;
    if (c.k === 'luck') { p.luck = (p.luck || 1) * 1.3; G.rerolls++; }
    if (c.k === 'rooted') p.rooted = (p.rooted || 0) + 1;
    if (c.k === 'green') p.green = (p.green || 1) + 0.3;
  }
}
const cardW = () => Math.min(W - 24, 360);
const choiceRects = () => [0, 1, 2].map(i => ({ x: W / 2 - cardW() / 2, y: H / 2 - 130 + i * 98, w: cardW(), h: 86 }));
const rerollRect = () => ({ x: W / 2 - cardW() / 2, y: H / 2 - 130 + 3 * 98, w: cardW(), h: 56 });
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
// Swap the three level-up cards for a fresh draw, spending one reroll.
function reroll() {
  if (G.rerolls <= 0) { sfx(140, 0.08, 'square', 0.03); return; }
  G.rerolls--; G.choices = rollChoices(); G.lvlT = LVL_SLIDE * 0.4; sfx(520, 0.12, 'triangle', 0.06);
}
function pickAt(x, y) { return choiceRects().findIndex(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h); }

// ---------- spawning / difficulty ----------
// Pacing: a clear spike at 5:00 (x1.6 for 30s, announced by a banner), then a relief window (x0.6 until 6:30).
const SURGE_AT = 300, SURGE_LEN = 30, RELIEF_LEN = 60;
function pacing(t) { return t < SURGE_AT ? 1 : t < SURGE_AT + SURGE_LEN ? 1.6 : t < SURGE_AT + SURGE_LEN + RELIEF_LEN ? 0.6 : 1; }
function spawnRate() { return (0.8 + G.t / 30 + (G.t / 130) ** 2) * pacing(G.t); } // enemies per second, ramps up
// Spawn ring: kept at the pre-zoom screen distance (always outside the smaller zoomed view) so arrival pacing is unchanged.
function spawnDist(extra) { return Math.hypot(W, H) / 2 + extra; }
function spawnEnemy(boss) {
  const types = ENEMY_TYPES.filter(t => G.t >= t.from);
  const base = boss ? { name: 'boss', hp: 600, speed: 60, r: 34, dmg: 25, xp: 40, color: '#fde047' } : types[(Math.random() * types.length) | 0];
  const a = rnd(0, Math.PI * 2), d = spawnDist(40);
  const hpScale = 1 + G.t / 90;
  const n = base.pack || 1;
  for (let i = 0; i < n; i++) G.enemies.push({ x: G.p.x + Math.cos(a) * d + (i ? rnd(-30, 30) : 0), y: G.p.y + Math.sin(a) * d + (i ? rnd(-30, 30) : 0), r: base.r, hp: base.hp * hpScale * (boss ? 1 + G.t / 240 : 1), speed: base.speed * (1 + Math.min(G.t / 600, 0.6)), dmg: base.dmg, xp: base.xp, color: base.color, flash: 0, boss, kind: base.name, spr: base.spr, maxHp: base.hp * hpScale * (boss ? 1 + G.t / 240 : 1) });
  if (!boss && n === 1 && G.t >= ELITE_FROM && Math.random() < ELITE_CHANCE) makeElite(G.enemies[G.enemies.length - 1]);
}
// Climax: a huge titan boss that periodically telegraphs a ground slam (ring fills for SLAM_WARN s, then hits anything inside).
function spawnTitan() {
  const a = rnd(0, Math.PI * 2), d = spawnDist(80), hp = 2500 + G.t * 4;
  G.enemies.push({ x: G.p.x + Math.cos(a) * d, y: G.p.y + Math.sin(a) * d, r: 52, hp, maxHp: hp, speed: 38, dmg: 30, xp: 120, color: '#f97316', flash: 0, boss: true, titan: true, kind: 'boss', sc: 3, st: SLAM_EVERY });
  G.hordeBanner = 3; G.bannerText = 'THE TITAN AWAKENS!'; G.shake = Math.max(G.shake, 0.5); sfx(80, 0.5, 'sawtooth', 0.08);
}
// Elite: 2.5x HP, bigger, gold ring; always drops a heart, 20% a coffin.
function makeElite(e) { e.elite = true; e.hp *= 2.5; e.maxHp *= 2.5; e.r = Math.round(e.r * 1.3); e.xp *= 3; e.dmg = Math.round(e.dmg * 1.25); return e; }

function spawnHorde() {
  const types = ENEMY_TYPES.filter(t => G.t >= t.from && !t.pack), base = types[types.length - 1 - ((Math.random() * Math.min(2, types.length)) | 0)];
  const n = Math.min(40, 20 + Math.floor(G.t / 20)), d = spawnDist(60), hpScale = 1 + G.t / 90;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    G.enemies.push({ x: G.p.x + Math.cos(a) * d, y: G.p.y + Math.sin(a) * d, r: base.r, hp: base.hp * hpScale, speed: base.speed * (1 + Math.min(G.t / 600, 0.6)), dmg: base.dmg, xp: base.xp, color: base.color, flash: 0, kind: base.name });
  }
  G.hordeBanner = 2.5; G.bannerText = 'THE DEAD RISE!'; G.shake = Math.max(G.shake, 0.3);
}
// Swarm lane: banner + edge arrows for LANE_WARN s, then a stream of fast wisps crosses the screen in a straight band.
const LANE_DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
function startLane(dir) {
  const d = dir || LANE_DIRS[(Math.random() * 4) | 0];
  G.lane = { d, cx: G.p.x, cy: G.p.y, warn: LANE_WARN, time: LANE_TIME, acc: 0 };
  G.hordeBanner = 2.5; G.bannerText = 'SPIRIT STAMPEDE!'; sfx(700, 0.25, 'square', 0.05);
}
function updateLane(dt) {
  const L = G.lane; if (!L) return;
  if (L.warn > 0) { L.warn -= dt; return; }
  L.time -= dt; L.acc += LANE_RATE * dt;
  const base = ENEMY_TYPES.find(t => t.name === 'wisp'), hpScale = 1 + G.t / 90, ext = (L.d.x ? VW : VH) / 2 + 40;
  while (L.acc >= 1) {
    L.acc--;
    const off = rnd(-LANE_HALF, LANE_HALF);
    const x = L.d.x ? G.p.x - L.d.x * ext : L.cx + off, y = L.d.y ? G.p.y - L.d.y * ext : L.cy + off;
    G.enemies.push({ x, y, r: base.r, hp: base.hp * hpScale, maxHp: base.hp * hpScale, speed: LANE_SPEED, dmg: base.dmg, xp: base.xp, color: base.color, flash: 0, kind: 'wisp', lane: L.d });
  }
  if (L.time <= 0) G.lane = null;
}

// ---------- farming ----------
// Dashing through a workable prop chops it at once (see updateFarm).
// The woodland props are workable: walk up to a tree, mushroom or grass tuft and you chop it
// automatically (trees take a moment, grass is cut just by running through it). Chopping drops
// wood (sold for gold at the end), seeds and sometimes a heart. F / PLANT sows a seed at your feet;
// it grows while you fight, enemies standing on it trample it, and walking over a ripe crop heals
// you and drops XP. Golden crops also give WELL FED (+25% damage for 20s).
const PROP_CELL = 112;
const FARM = {
  tree: { need: 1.6, reach: 26, col: '#7c4a2a' },
  mush: { need: 0.6, reach: 20, col: '#f97316' }, // drawn as a jack-o'-lantern
  grass: { need: 0.35, reach: 18, col: '#3f7a4a', regrow: 45 },
};
const CROP_GROW = 30, CROP_HP = 2, CROP_MAX = 12, FED_TIME = 20;
const HARVEST_MOON_AT = 240, HARVEST_WINDOW = 6;
const CROP_TYPES = ['pumpkin', 'berry', 'thorn'];
const CROP_INFO = { pumpkin: { color: '#f97316' }, berry: { color: '#38bdf8' }, thorn: { color: '#86efac' } };
function seedCount(type = G.seedType) { return G.seedTypes[type] || 0; }
function cycleSeed() {
  const start = CROP_TYPES.indexOf(G.seedType);
  for (let i = 1; i <= CROP_TYPES.length; i++) {
    const type = CROP_TYPES[(start + i) % CROP_TYPES.length];
    if (seedCount(type) > 0) { G.seedType = type; sfx(520, 0.06, 'triangle', 0.03); return type; }
  }
  return G.seedType;
}
function addSeed(type) {
  type = CROP_INFO[type] ? type : 'pumpkin';
  G.seedTypes[type] = (G.seedTypes[type] || 0) + 1; G.seeds++; G.seedType = type;
}
// Soul Garden: a foe slain within SOUL_R of a growing crop feeds it SOUL_GROW s of growth, so you farm by fighting
// on your field. A ripe crop is reaped with a burst (HARVEST_R, x1.4 for golden) that hits every foe around it.
const SOUL_R = 140, SOUL_GROW = 3, HARVEST_R = 120;
const WARD_COST = 3, WARD_MAX = 3, WARD_R = 126, WARD_SLOW = 0.65;
// Same hashed 112px grid the floor props have always used (r 0-1 = tree/rock/mush); r 2 adds grass.
function propAt(gx, gy) {
  const h = (Math.imul(gx, 374761393) ^ Math.imul(gy, 668265263)) >>> 0, r = h % 5;
  if (r > 2 || (gx === 0 && gy === 0)) return null;
  const k = (h >> 3) % 6, kind = r === 2 ? 'grass' : k < 3 ? 'tree' : k < 5 ? 'rock' : 'mush';
  return { kind, key: gx * 100003 + gy, x: gx * PROP_CELL + 16 + (h >> 8) % 80, y: gy * PROP_CELL + 16 + (h >> 16) % 80 };
}
function isCut(pr) { const c = G.cut.get(pr.key); return c !== undefined && (pr.kind !== 'grass' || G.t - c < FARM.grass.regrow); }
function updateHarvestMoon() {
  if (!G.harvestMoon && G.t >= HARVEST_MOON_AT) {
    G.harvestMoon = true; G.harvestHordeAt = G.t + HARVEST_WINDOW;
    for (const c of G.crops) c.age = Math.max(c.age, c.grow);
    const cx = Math.floor(G.p.x / PROP_CELL), cy = Math.floor(G.p.y / PROP_CELL);
    for (let gx = cx - 3; gx <= cx + 3; gx++) for (let gy = cy - 3; gy <= cy + 3; gy++) {
      const pr = propAt(gx, gy); if (!pr || pr.kind !== 'grass' || isCut(pr)) continue;
      G.cut.set(pr.key, G.t);
      G.loot.push({ kind: 'seed', cropType: 'berry', x: pr.x, y: pr.y });
      burst(pr.x, pr.y, '#fbbf24', 4, 45);
    }
    G.hordeBanner = HARVEST_WINDOW; G.bannerText = 'HARVEST MOON! REAP BEFORE THE HORDE';
    sfx(880, 0.4, 'triangle', 0.06);
  }
  if (G.harvestHordeAt && G.t >= G.harvestHordeAt) {
    G.harvestHordeAt = 0; spawnHorde();
  }
}
function burst(x, y, c, n, sp = 90) { if (G.parts.length < 200) for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: rnd(-sp, sp), vy: rnd(-sp, sp), t: 0.35, c }); }
function dropFarm(pr) {
  const L = G.p.luck || 1, S = L * (G.p.green || 1), drop = (k, cropType) => G.loot.push({ kind: k, cropType, x: pr.x + rnd(-14, 14), y: pr.y + rnd(-10, 10) });
  if (pr.kind === 'tree') {
    for (let i = 0, n = 2 + (Math.random() < 0.5); i < n; i++) drop('wood');
    if (Math.random() < 0.4 * S) drop('seed', 'thorn');
    if (Math.random() < 0.1 * L) G.hearts.push({ x: pr.x, y: pr.y, heal: 15 });
    G.shake = Math.max(G.shake, 0.12); sfx(130, 0.22, 'triangle', 0.06);
  } else if (pr.kind === 'mush') {
    if (Math.random() < 0.5 * L) G.hearts.push({ x: pr.x, y: pr.y, heal: 15 });
    if (Math.random() < 0.3 * S) drop('seed', 'pumpkin');
    sfx(380, 0.1, 'sine', 0.05);
  } else {
    if (Math.random() < 0.25 * S) drop('seed', 'berry');
    if (Math.random() < 0.12 * L) G.hearts.push({ x: pr.x, y: pr.y, heal: 8 });
    sfx(600, 0.04, 'square', 0.025);
  }
  G.chopped++; burst(pr.x, pr.y, FARM[pr.kind].col, pr.kind === 'tree' ? 10 : 5, 120);
}
function plant() {
  const p = G.p;
  const type = G.seedType;
  if (seedCount(type) <= 0 || G.seeds <= 0 || G.crops.length >= CROP_MAX || G.crops.some(c => dist2(c, p) < 22 * 22)) { sfx(140, 0.08, 'square', 0.03); return false; }
  G.seedTypes[type]--; G.seeds--; G.crops.push({ x: Math.round(p.x), y: Math.round(p.y + 6), kind: type, age: 0, grow: CROP_GROW, hp: CROP_HP, golden: Math.random() < 0.15, fireT: 0 });
  sfx(480, 0.12, 'triangle', 0.05); burst(p.x, p.y + 6, '#7c4a2a', 4, 50);
  if (!G.soulHint) { G.soulHint = true; G.hordeBanner = 3; G.bannerText = 'SLAY FOES NEAR CROPS TO GROW THEM'; }
  return true;
}
function buildWard() {
  const p = G.p;
  if (G.wood < WARD_COST || G.wards.length >= WARD_MAX || G.wards.some(w => dist2(w, p) < 72 * 72)) { sfx(140, 0.08, 'square', 0.03); return false; }
  G.wood -= WARD_COST; G.wards.push({ x: Math.round(p.x), y: Math.round(p.y + 8) });
  burst(p.x, p.y, '#fbbf24', 8, 70); sfx(260, 0.16, 'triangle', 0.05);
  return true;
}
function harvest(c) {
  const p = G.p, heal = c.kind === 'pumpkin' ? (c.golden ? 40 : 20) : 0;
  p.hp = Math.min(p.maxHp, p.hp + heal); G.harvests++;
  G.gems.push({ x: c.x, y: c.y - 8, v: c.kind === 'berry' ? (c.golden ? 12 : 6) : c.golden ? 8 : 3, big: c.golden || c.kind === 'berry' });
  if (Math.random() < 0.5) G.loot.push({ kind: 'seed', cropType: c.kind, x: c.x + 10, y: c.y });
  G.texts.push({ x: p.x, y: p.y - 16, s: heal ? 'HARVEST +' + heal : (c.kind === 'berry' ? 'SOULBERRY +XP' : 'THORNS STRIKE'), t: 1 });
  const br = HARVEST_R * (c.golden ? 1.4 : 1), bd = (c.kind === 'thorn' ? 42 : 30) + G.t / 5;
  const burstDmg = bd * (c.golden ? 2 : 1);
  for (const e of G.enemies) if (dist2(c, e) < (br + e.r) ** 2) { const a = Math.atan2(e.y - c.y, e.x - c.x); damage(e, e.boss ? burstDmg / 2 : burstDmg, Math.cos(a) * 30, Math.sin(a) * 30); }
  if (c.golden) { p.fed = FED_TIME; G.texts.push({ x: p.x, y: p.y - 30, s: 'WELL FED! +25% DMG', t: 1.6, big: true }); } // after the burst, so golden = exactly 2x
  G.mineFx.push({ x: c.x, y: c.y, r: br, t: 0.35, max: 0.35, col: '190,242,100' }); G.shake = Math.max(G.shake, 0.25);
  sfx(c.golden ? 880 : 620, 0.2, 'triangle', 0.07); burst(c.x, c.y, c.golden ? '#fbbf24' : CROP_INFO[c.kind].color, 8, 110);
}
function updateFarm(dt) {
  const p = G.p;
  if (!G.farmHint && G.t >= 2) { G.farmHint = true; G.hordeBanner = 3; G.bannerText = 'DASH THROUGH TREES FOR SEEDS'; }
  p.fed = Math.max(0, (p.fed || 0) - dt);
  const cx = Math.floor(p.x / PROP_CELL), cy = Math.floor(p.y / PROP_CELL);
  // dash-chop: everything workable the dash sweeps through is cut instantly
  if (p.dashT > 0) for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const pr = propAt(gx, gy); if (!pr || !FARM[pr.kind] || isCut(pr)) continue;
    const reach = p.r + FARM[pr.kind].reach + 8;
    if (dist2(p, pr) < reach * reach) { G.cut.set(pr.key, G.t); if (G.chop && G.chop.key === pr.key) G.chop = null; G.dashChops = (G.dashChops || 0) + 1; dropFarm(pr); }
  }
  // chop the nearest workable prop in reach; progress resets if you leave it
  let target = null, bd = Infinity;
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const pr = propAt(gx, gy); if (!pr || !FARM[pr.kind] || isCut(pr)) continue;
    const d = dist2(p, pr), reach = p.r + FARM[pr.kind].reach;
    if (d < reach * reach && d < bd) { bd = d; target = pr; }
  }
  if (!target) G.chop = null;
  else {
    if (!G.chop || G.chop.key !== target.key) G.chop = { key: target.key, x: target.x, y: target.y, kind: target.kind, prog: 0, need: FARM[target.kind].need, tick: 0 };
    const c = G.chop; c.prog += dt * (p.rooted && !walking ? 1 + 0.4 * p.rooted : 1); c.tick -= dt;
    if (c.tick <= 0) { c.tick = 0.22; sfx(target.kind === 'tree' ? 200 : 450, 0.04, 'square', 0.03); burst(target.x, target.y, FARM[target.kind].col, 2, 60); }
    if (c.prog >= c.need) { G.cut.set(target.key, G.t); G.chop = null; dropFarm(target); }
  }
  // loot (seeds, wood) is pulled in by the magnet like gems
  const mr2 = p.magnet * p.magnet;
  for (const l of G.loot) {
    const d2 = dist2(p, l);
    if (d2 < mr2 || l.pull) { l.pull = true; const a = Math.atan2(p.y - l.y, p.x - l.x); l.x += Math.cos(a) * 300 * dt; l.y += Math.sin(a) * 300 * dt; }
    if (d2 < (p.r + 8) ** 2) {
      l.dead = true; sfx(l.kind === 'seed' ? 760 : 300, 0.06, 'triangle', 0.04);
      if (l.kind === 'seed') { addSeed(l.cropType); if (!G.plantHint) { G.plantHint = true; G.texts.push({ x: p.x, y: p.y - 30, s: touchUi ? 'TAP PLANT TO SOW' : 'PRESS F TO PLANT', t: 2.5, big: true }); } }
      else G.wood++;
    }
  }
  G.loot = G.loot.filter(l => !l.dead && dist2(p, l) < 1600 * 1600);
  // crops grow; enemies standing on a growing crop trample it; walk over a ripe one to harvest
  for (const c of G.crops) {
    if (c.age < c.grow) {
      c.age += dt * (p.green || 1); c.hurt = false; c.thornT = (c.thornT || 0) - dt;
      if (c.kind === 'thorn') {
        c.fireT -= dt;
        if (c.fireT <= 0) {
          const foe = nearest(c, 110);
          if (foe) { damage(foe, 8 + G.t / 60); c.fireT = 0.9; burst(c.x, c.y, CROP_INFO.thorn.color, 3, 45); }
          else c.fireT = 0.15;
        }
      }
      for (const e of G.enemies) if (!e.ally && dist2(c, e) < (e.r + 6) ** 2) {
        c.hp -= dt; c.hurt = true;
        if (G.w.thorn && c.thornT <= 0) { c.thornT = 0.5; damage(e, 6 + 3 * G.w.thorn); } // Thornseed: tramplers get pricked
        break;
      }
      if (c.hp <= 0) { c.dead = true; burst(c.x, c.y, '#3f7a4a', 6, 80); G.texts.push({ x: c.x, y: c.y - 12, s: 'TRAMPLED', t: 0.8 }); }
    } else if (dist2(p, c) < (p.r + 12) ** 2) { c.dead = true; harvest(c); }
  }
  G.crops = G.crops.filter(c => !c.dead);
  for (const s of G.souls) s.t += dt;
  G.souls = G.souls.filter(s => s.t < 0.4);
}
// A slain foe's soul flies into the nearest growing crop within SOUL_R and speeds it up.
function feedCrops(e) {
  let best = null, bd = SOUL_R * SOUL_R;
  for (const c of G.crops) if (c.age < c.grow) { const d = dist2(c, e); if (d < bd) { bd = d; best = c; } }
  if (!best) return false;
  best.age = Math.min(best.grow, best.age + SOUL_GROW * (G.p.green || 1)); G.souled = (G.souled || 0) + 1;
  if (G.souls.length < 60) G.souls.push({ sx: e.x, sy: e.y, c: best, t: 0 });
  return true;
}

// ---------- new powers ----------
// Possession: the nearest non-boss foe becomes a ghost ally for a few seconds. Allies hunt other foes, hit what they
// touch, ignore the player and your weapons, and when the possession ends the body drops as a normal kill.
function possess(e, l) {
  e.ally = 4 + l * 0.8; e.allyDmg = 8 + l * 4; e.lane = null; e.prey = null; e.atk = 0;
  if (G.parts.length < 200) G.parts.push({ x: e.x, y: e.y - 4, vx: 0, vy: -30, t: 0.6, c: '#a5f3fc', wisp: true });
  sfx(240, 0.25, 'sine', 0.05);
}
// Phantom Step: a decoy of you that pulls nearby foes (DECOY_PULL) until it bursts.
const DECOY_PULL = 220;
function spawnDecoy() {
  const l = G.w.phantom || 1, life = 1.6 + l * 0.15;
  G.decoys.push({ x: G.p.x, y: G.p.y, t: life, max: life, r: 70 + l * 8, dmg: 20 + l * 8 });
  G.timers.phantom = (5 - l * 0.4) * G.p.cdMul; sfx(520, 0.15, 'sine', 0.04);
}

// ---------- update ----------
// Movement vector from keys or the touch stick (length <= 1; 8px dead zone, full speed at 60px).
function moveInput() {
  let dx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let dy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if (touch) { dx = touch.x - touch.sx; dy = touch.y - touch.sy; const tm = Math.hypot(dx, dy); if (tm > 8) { const k = Math.min(tm, 60) / 60; dx = dx / tm * k; dy = dy / tm * k; } else { dx = dy = 0; } }
  const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  return { x: dx, y: dy };
}
function update(dt) {
  const p = G.p;
  G.t += dt;
  // movement
  let { x: dx, y: dy } = moveInput();
  const fm = Math.hypot(dx, dy); if (fm > 0.05) p.face = { x: dx / fm, y: dy / fm };
  walking = fm > 0.05; // read by drawPlayer to pick the walk animation
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.dashT > 0) { const dd = p.dashDir || p.face; p.dashT -= dt; p.x += dd.x * p.speed * 4 * dt; p.y += dd.y * p.speed * 4 * dt; }
  else { p.x += dx * p.speed * dt; p.y += dy * p.speed * dt; }
  p.hurt = Math.max(0, p.hurt - dt);
  G.cam.x = p.x - VW / 2; G.cam.y = p.y - VH / 2;
  updateHarvestMoon();
  updateFarm(dt);

  // spawn
  G.spawnAcc += spawnRate() * (hard ? 1.4 : 1) * dt;
  while (G.spawnAcc >= 1 && G.enemies.length < 800) { G.spawnAcc--; spawnEnemy(false); }
  if (G.t >= G.nextHorde) { G.nextHorde += HORDE_EVERY; G.events++; G.events % 2 ? spawnHorde() : startLane(); }
  updateLane(dt);
  if (!G.surged && G.t >= SURGE_AT) { G.surged = true; G.hordeBanner = 2.5; G.bannerText = 'THE WITCHING HOUR!'; G.shake = Math.max(G.shake, 0.4); }
  G.hordeBanner = Math.max(0, G.hordeBanner - dt);
  if (!G.titan && G.t >= CLIMAX_AT) { G.titan = true; spawnTitan(); }
  if (G.t >= G.nextBoss) { G.nextBoss += BOSS_EVERY; spawnEnemy(true); }

  // weapons
  const wb = G.w.bolt;
  if (wb) {
    G.timers.bolt -= dt;
    if (G.timers.bolt <= 0) {
      G.timers.bolt = 0.9 * p.cdMul;
      const n = 1 + Math.floor((wb - 1) / 2) + (wb >= 6 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const t = nearest(p, 500);
        if (!t) break;
        const a = Math.atan2(t.y - p.y, t.x - p.x) + (i - (n - 1) / 2) * 0.18;
        G.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, dmg: 8 + wb * 3, life: 1.6, pierce: wb >= 4 ? 2 : 1 });
      }
    }
  }
  const wp = G.w.possess;
  if (wp) {
    G.timers.possess = (G.timers.possess || 0) - dt;
    if (G.timers.possess <= 0) {
      G.timers.possess = 0.3;
      const free = G.enemies.filter(e => !e.boss && !e.ally && dist2(p, e) < 280 * 280).sort((a, b) => dist2(p, a) - dist2(p, b));
      if (free.length) { G.timers.possess = (4.4 - wp * 0.35) * p.cdMul; for (const e of free.slice(0, wp >= 6 ? 2 : 1)) possess(e, wp); }
    }
  }
  const wbm = G.w.boomer;
  if (wbm) {
    G.timers.boomer = (G.timers.boomer || 0) - dt;
    if (G.timers.boomer <= 0) {
      const t = nearest(p, 600);
      if (t) {
        G.timers.boomer = (2.2 - wbm * 0.15) * p.cdMul;
        const a = Math.atan2(t.y - p.y, t.x - p.x);
        G.booms.push({ x: p.x, y: p.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, age: 0, dmg: 10 + wbm * 3 });
      }
    }
  }
  for (const b of G.booms) {
    b.age += dt;
    const k = b.age < 0.7 ? 1 : 0; // outbound, then home on player
    if (!k) { const a = Math.atan2(p.y - b.y, p.x - b.x); b.vx = Math.cos(a) * 380; b.vy = Math.sin(a) * 380; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const e of G.enemies) if (dist2(b, e) < (e.r + 9) ** 2 && !(e.boomHit > G.t)) { e.boomHit = G.t + 0.35; damage(e, b.dmg); }
    if (!k && dist2(b, p) < (p.r + 8) ** 2) b.dead = true;
    if (b.age > 4) b.dead = true;
  }
  G.booms = G.booms.filter(b => !b.dead);
  const ww = G.w.whip;
  if (ww) {
    G.timers.whip = (G.timers.whip || 0) - dt;
    if (G.timers.whip <= 0) {
      const t = nearest(p, 220);
      if (t) {
        G.timers.whip = (1.5 - ww * 0.1) * p.cdMul;
        const a = Math.atan2(t.y - p.y, t.x - p.x), reach = 80 + ww * 12, half = 0.9 + ww * 0.1;
        G.slash = { x: p.x, y: p.y, a, reach, half, t: 0.15 };
        for (const e of G.enemies) {
          if (dist2(p, e) > (reach + e.r) ** 2) continue;
          let d = Math.atan2(e.y - p.y, e.x - p.x) - a; d = Math.atan2(Math.sin(d), Math.cos(d));
          if (Math.abs(d) <= half) damage(e, 14 + ww * 5, Math.cos(a) * 12, Math.sin(a) * 12);
        }
      } else G.timers.whip = 0.1;
    }
  }
  if (G.slash) { G.slash.t -= dt; if (G.slash.t <= 0) G.slash = null; }
  const wz = G.w.zap;
  if (wz) {
    G.timers.zap = (G.timers.zap || 0) - dt;
    if (G.timers.zap <= 0 && G.enemies.length) {
      G.timers.zap = (2.0 - wz * 0.12) * p.cdMul;
      const n = 1 + Math.ceil(wz / 2), rx = VW / 2 + 40, ry = VH / 2 + 40;
      const vis = G.enemies.filter(e => !e.ally && Math.abs(e.x - p.x) < rx && Math.abs(e.y - p.y) < ry);
      for (let i = 0; i < n && vis.length; i++) {
        const e = vis.splice((Math.random() * vis.length) | 0, 1)[0];
        damage(e, 18 + wz * 6);
        G.bolts.push({ x: e.x, y: e.y, t: 0.2 });
        if (p.zapSplash) for (const o of G.enemies) if (o !== e && dist2(o, e) < (p.zapSplash + o.r) ** 2) { damage(o, (18 + wz * 6) / 2); G.bolts.push({ x: o.x, y: o.y, t: 0.12 }); }
      }
    }
  }
  const wf = G.w.frost;
  if (wf) {
    G.timers.frost = (G.timers.frost || 0) - dt;
    if (G.timers.frost <= 0) {
      G.timers.frost = (2.2 - wf * 0.1) * p.cdMul;
      const n = 3 + wf, off = Math.random() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = off + i * Math.PI * 2 / n;
        G.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, dmg: 5 + wf * 2, life: 0.9, pierce: 1, frost: true });
      }
    }
  }
  const wm = G.w.mine;
  if (wm) {
    G.timers.mine = (G.timers.mine || 0) - dt;
    if (G.timers.mine <= 0 && G.mines.length < 3 + wm) { G.timers.mine = (2.4 - wm * 0.2) * p.cdMul; G.mines.push({ x: p.x, y: p.y, age: 0 }); }
  }
  for (const m of G.mines) {
    m.age += dt;
    if (m.age < 0.5) continue;
    if (G.enemies.some(e => !e.ally && dist2(m, e) < (e.r + 16) ** 2)) {
      m.dead = true; const br = 60 + wm * 6;
      for (const e of G.enemies) if (dist2(m, e) < (br + e.r) ** 2) damage(e, 25 + wm * 8, (e.x - m.x) * 0.1, (e.y - m.y) * 0.1);
      G.mineFx.push({ x: m.x, y: m.y, r: br, t: 0.25, max: 0.25 });
    }
    if (m.age > 20) m.dead = true;
  }
  G.mines = G.mines.filter(m => !m.dead);
  for (const f of G.mineFx) f.t -= dt;
  G.mineFx = G.mineFx.filter(f => f.t > 0);
  for (const b of G.bolts) b.t -= dt;
  G.bolts = G.bolts.filter(b => b.t > 0);
  const wt = G.w.thorn;
  if (wt) {
    G.timers.thorn = (G.timers.thorn || 0) - dt;
    if (G.timers.thorn <= 0) {
      G.timers.thorn = (1.4 - wt * 0.08) * p.cdMul;
      if (!G.brambles.some(b => dist2(b, p) < 24 * 24)) G.brambles.push({ x: p.x, y: p.y + 4, t: 4 + wt * 0.6, r: 18 + wt * 2, tick: 0 });
      if (G.brambles.length > 8 + wt) G.brambles.shift();
    }
  }
  for (const b of G.brambles) {
    b.t -= dt; b.tick -= dt; const hit = b.tick <= 0; if (hit) b.tick = 0.5;
    for (const e of G.enemies) if (!e.ally && dist2(b, e) < (b.r + e.r) ** 2) { e.slow = Math.max(e.slow || 0, 0.3); if (hit) damage(e, 4 + (wt || 1) * 2); }
  }
  G.brambles = G.brambles.filter(b => b.t > 0);
  if (G.w.phantom) { G.timers.phantom = (G.timers.phantom === undefined ? 3 : G.timers.phantom) - dt; if (G.timers.phantom <= 0) spawnDecoy(); }
  for (const d of G.decoys) {
    d.t -= dt;
    if (d.t <= 0) {
      for (const e of G.enemies) if (dist2(d, e) < (d.r + e.r) ** 2) { const a = Math.atan2(e.y - d.y, e.x - d.x); damage(e, d.dmg, Math.cos(a) * 20, Math.sin(a) * 20); }
      G.mineFx.push({ x: d.x, y: d.y, r: d.r, t: 0.3, max: 0.3, col: '165,243,252' }); sfx(180, 0.2, 'triangle', 0.05);
    }
  }
  G.decoys = G.decoys.filter(d => d.t > 0);

  // shots
  for (const s of G.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    for (const e of G.enemies) {
      if (s.life > 0 && !e.ally && dist2(s, e) < (e.r + 5) ** 2) {
        damage(e, s.dmg); if (s.frost) e.slow = Math.max(e.slow || 0, 1.5); s.pierce--; if (s.pierce <= 0) s.life = 0;
        if (s.life <= 0) break;
      }
    }
  }
  G.shots = G.shots.filter(s => s.life > 0);

  // enemies
  const grid = new Map(), CELL = 48;
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i]; e.idx = i;
    const k = Math.floor(e.x / CELL) * 100003 + Math.floor(e.y / CELL);
    const c = grid.get(k); if (c) c.push(e); else grid.set(k, [e]);
  }
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    // target: allies hunt the nearest foe; other foes chase a nearby phantom decoy, else the player
    let tx = p.x, ty = p.y;
    if (e.ally) { if (!e.prey || e.prey.hp <= 0 || e.prey.ally) e.prey = nearest(e, 400); if (e.prey) { tx = e.prey.x; ty = e.prey.y; } }
    else if (G.decoys.length && !e.boss) for (const d of G.decoys) if (dist2(d, e) < DECOY_PULL * DECOY_PULL) { tx = d.x; ty = d.y; break; }
    const a = Math.atan2(ty - e.y, tx - e.x);
    const warded = !e.ally && G.wards.some(w => dist2(w, e) < WARD_R * WARD_R);
    const sp = (G.freeze > 0 ? 0 : e.slow > 0 ? 0.6 : 1) * (warded ? WARD_SLOW : 1) * (e.ally ? 1.4 : 1); e.slow = Math.max(0, (e.slow || 0) - dt);
    let lm = 1;
    if (e.kind === 'troll') { e.hitT = (e.hitT || 0) - dt; if (e.hitT <= 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.08 * dt); }
    if (e.kind === 'dasher') { e.ct = (e.ct === undefined ? rnd(1, 3) : e.ct) - dt; if (e.ct <= 0) { e.ct = 3; e.lunge = 0.5; } if (e.lunge > 0) { e.lunge -= dt; lm = 3.5; } }
    if (e.kind === 'wraith') { e.bt = (e.bt === undefined ? rnd(1, 4) : e.bt) - dt; if (e.bt <= 0) { e.bt = 4; e.x += Math.cos(a) * 100; e.y += Math.sin(a) * 100; e.flash = 0.15; } }
    if (e.titan) {
      e.st -= dt;
      if (e.st <= 0 && !e.slam) { e.slam = { x: p.x, y: p.y, t: SLAM_WARN }; e.st = SLAM_EVERY; }
      if (e.slam) { e.slam.t -= dt; lm = 0.3; if (e.slam.t <= 0) { if (p.hurt <= 0 && dist2(p, e.slam) < (SLAM_R + p.r) ** 2) { hurtPlayer(35); p.hurt = 0.6; } G.shake = Math.max(G.shake, 0.5); sfx(70, 0.3, 'sawtooth', 0.08); e.slam = null; } }
    }
    if (e.lane) { e.x += e.lane.x * e.speed * sp * dt; e.y += e.lane.y * e.speed * sp * dt; }
    else { e.x += Math.cos(a) * e.speed * sp * lm * dt; e.y += Math.sin(a) * e.speed * sp * lm * dt; }
    e.flash = Math.max(0, e.flash - dt);
    // soft separation via spatial hash (cells of CELL px; each pair resolved once via index order)
    const cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const cell = grid.get(gx * 100003 + gy); if (!cell) continue;
      for (const o of cell) {
        if (o === e || o.idx < i) continue;
        const dx = e.x - o.x, dy = e.y - o.y, min = e.r + o.r;
        if (dx * dx + dy * dy < min * min) { const d = Math.hypot(dx, dy) || 1, k = (min - d) / 2 / d; e.x += dx * k; e.y += dy * k; o.x -= dx * k; o.y -= dy * k; }
      }
    }
    if (e.ally) {
      e.ally -= dt; e.atk -= dt;
      if (e.atk <= 0) { let hit = false; for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) { const cell = grid.get(gx * 100003 + gy); if (cell) for (const o of cell) if (!o.ally && o.hp > 0 && dist2(e, o) < (e.r + o.r + 6) ** 2) { damage(o, e.allyDmg); hit = true; } } if (hit) e.atk = 0.4; }
      if (e.ally <= 0) { e.hp = 0; e.ally = 0; }
      continue;
    }
    if (p.hurt <= 0 && dist2(p, e) < (e.r + p.r) ** 2) { hurtPlayer(e.dmg); p.hurt = 0.6; G.shake = Math.min(0.5, 0.12 + e.dmg * 0.01); sfx(120, 0.15, 'sawtooth', 0.06); }
  }
  for (const e of G.enemies) if (e.hp <= 0) {
    if (e.kind === 'bloat') for (let k = 0; k < 3; k++) G.enemies.push({ x: e.x + rnd(-14, 14), y: e.y + rnd(-14, 14), r: 7, hp: e.maxHp * 0.15, maxHp: e.maxHp * 0.15, speed: e.speed * 1.8, dmg: 4, xp: 1, color: e.color, flash: 0, kind: 'minibloat' });
    feedCrops(e); if (p.soulHeal) p.hp = Math.min(p.maxHp, p.hp + p.soulHeal);
    G.kills++; if (e.boss) G.bosses = (G.bosses || 0) + 1; else if (e.elite) G.elites = (G.elites || 0) + 1; sfx(260 + Math.random() * 80, 0.06);
    G.gems.push({ x: e.x, y: e.y, v: e.xp, big: e.boss });
    if (e.boss || e.elite || Math.random() < 0.025 * (G.p.luck || 1)) G.hearts.push({ x: e.x + 8, y: e.y, heal: e.boss ? 60 : e.elite ? 30 : 20 });
    if (Math.random() < 0.006 * (G.p.luck || 1)) G.vacs.push({ x: e.x - 8, y: e.y });
    if (Math.random() < 0.004 * (G.p.luck || 1)) G.ices.push({ x: e.x, y: e.y + 8 });
    if (Math.random() < 0.004 * (G.p.luck || 1)) G.bombs.push({ x: e.x + 8, y: e.y - 8 });
    if (e.boss || (e.elite && Math.random() < 0.2)) G.chests.push({ x: e.x - 12, y: e.y });
    if (e.boss) for (let k = 0; k < 8; k++) G.gems.push({ x: e.x + rnd(-30, 30), y: e.y + rnd(-30, 30), v: 5 });
  }
  G.enemies = G.enemies.filter(e => e.hp > 0);
  // despawn very far
  const despawnR = Math.max(1600, spawnDist(200));
  G.enemies = G.enemies.filter(e => e.boss || dist2(p, e) < despawnR * despawnR);

  // gems
  const mr2 = p.magnet * p.magnet;
  for (const g of G.gems) {
    const d2 = dist2(p, g);
    if (d2 < mr2 || g.pull) { g.pull = true; const a = Math.atan2(p.y - g.y, p.x - g.x); g.x += Math.cos(a) * 320 * dt; g.y += Math.sin(a) * 320 * dt; }
    if (d2 < (p.r + 6) ** 2) { g.dead = true; p.xp += g.v * (p.xpMul || 1); }
  }
  G.gems = G.gems.filter(g => !g.dead);
  // merge far-away small gems when too many pile up (keeps XP, saves frame time)
  if (G.gems.length > 300) {
    let pool = 0; const keep = [];
    for (const g of G.gems) { if (!g.pull && !g.big && g.v < 5 && dist2(p, g) > 500 * 500) pool += g.v; else keep.push(g); }
    if (pool) keep.push({ x: p.x + rnd(-1, 1) * 500 + 520, y: p.y + rnd(-1, 1) * 500, v: pool, big: pool >= 5 });
    G.gems = keep;
  }
  if (p.xp >= p.need && state === 'play') {
    p.xp -= p.need; p.lvl++; p.need = Math.round(p.need * 1.22 + 2);
    G.choices = rollChoices();
    if (G.choices.length) { state = 'levelup'; G.lvlT = 0; G.xpPulse = 0.6; chime([523, 659, 784, 1047]); }
  }
  for (const h of G.hearts) if (dist2(p, h) < (p.r + 10) ** 2 || (dist2(p, h) < mr2 && p.hp < p.maxHp)) {
    if (dist2(p, h) < (p.r + 10) ** 2) { h.dead = true; sfx(520, 0.15, 'sine', 0.06); p.hp = Math.min(p.maxHp, p.hp + h.heal); G.texts.push({ x: p.x, y: p.y - 16, s: '+' + h.heal, t: 0.8 }); }
    else { const a = Math.atan2(p.y - h.y, p.x - h.x); h.x += Math.cos(a) * 200 * dt; h.y += Math.sin(a) * 200 * dt; }
  }
  G.hearts = G.hearts.filter(h => !h.dead);
  for (const v of G.vacs) if (dist2(p, v) < (p.r + 12) ** 2) {
    v.dead = true; sfx(700, 0.25, 'triangle', 0.07); for (const g of G.gems) g.pull = true; G.texts.push({ x: p.x, y: p.y - 16, s: 'VACUUM!', t: 1 });
  }
  G.vacs = G.vacs.filter(v => !v.dead);
  for (const b of G.bombs) if (dist2(p, b) < (p.r + 12) ** 2) {
    b.dead = true; sfx(90, 0.4, 'sawtooth', 0.09); G.shake = 0.5; G.texts.push({ x: p.x, y: p.y - 16, s: 'BOMB!', t: 1 });
    for (const e of G.enemies) if (Math.abs(e.x - p.x) < VW / 2 + 40 && Math.abs(e.y - p.y) < VH / 2 + 40) damage(e, e.boss ? 120 : 9999);
  }
  G.bombs = G.bombs.filter(b => !b.dead);
  for (const f of G.ices) if (dist2(p, f) < (p.r + 12) ** 2) { f.dead = true; G.freeze = 4; sfx(900, 0.2, 'sine', 0.06); G.texts.push({ x: p.x, y: p.y - 16, s: 'FREEZE!', t: 1 }); }
  G.ices = G.ices.filter(f => !f.dead);
  G.freeze = Math.max(0, G.freeze - dt);
  for (const c of G.chests) if (dist2(p, c) < (p.r + 14) ** 2) {
    c.dead = true; sfx(880, 0.3, 'triangle', 0.07);
    const evo = Object.keys(G.w).filter(k => G.w[k] === WEAPONS[k].max && G.pa[EVOLVE[k]]);
    const up = Object.keys(G.w).filter(k => G.w[k] < WEAPONS[k].max);
    if (evo.length) { const k = evo[(Math.random() * evo.length) | 0]; G.w[k] = EVO_LVL; G.shake = 0.4; G.texts.push({ x: p.x, y: p.y - 24, s: WEAPONS[k].name + ' EVOLVED!', t: 2 }); }
    else if (up.length) { const k = up[(Math.random() * up.length) | 0]; G.w[k]++; G.texts.push({ x: p.x, y: p.y - 24, s: WEAPONS[k].name + ' +1!', t: 1.4 }); }
    else { p.hp = p.maxHp; G.texts.push({ x: p.x, y: p.y - 24, s: 'Full heal!', t: 1.4 }); }
  }
  G.chests = G.chests.filter(c => !c.dead);
  for (const q of G.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.t -= dt; }
  G.parts = G.parts.filter(q => q.t > 0);
  G.shake = Math.max(0, G.shake - dt);
  for (const t of G.texts) { t.t -= dt; t.y -= 24 * dt; }
  G.texts = G.texts.filter(t => t.t > 0);

  if (p.hp <= 0 || G.t >= WIN_TIME) {
    G.won = p.hp > 0;
    state = 'dead'; sfx(G.won ? 660 : 90, 0.6, G.won ? 'triangle' : 'sawtooth', 0.08);
    const score = Math.floor(G.t);
    G.gold = Math.round((G.kills + Math.floor(G.t / 10) + (G.won ? 200 : 0) + G.wood) * (hard ? 1.5 : 1)); // wood sells for 1 gold
    localStorage.setItem('tzs_gold', getGold() + G.gold);
    G.newBest = score > +(localStorage.getItem('tzs_best') || 0);
    if (G.newBest) { localStorage.setItem('tzs_best', score); localStorage.setItem('tzs_bestbuild', buildSummary().wl); }
  }
}

// ---------- render ----------
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function buildSummary() {
  const wl = Object.keys(G.w).map(k => WEAPONS[k].name + (G.w[k] >= EVO_LVL ? ' (EVO)' : ' ' + G.w[k])).join(', ');
  const pl = Object.keys(G.pa).map(k => PASSIVES[k].name + ' ' + G.pa[k]).join(', ');
  return { wl, pl };
}
// Dark navy plate with a thin gold rim behind HUD readouts (cheap: one fill + one stroke, no allocation).
// Pixel bar: Ink border, dark trough, fill with a light top row and shaded bottom row (2 shade steps).
function pixBar(x, y, w, h, f, col) {
  ctx.fillStyle = '#0b1020'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1e2a4a'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  const fw = Math.round((w - 4) * f); if (fw <= 0) return;
  ctx.fillStyle = col; ctx.fillRect(x + 2, y + 2, fw, h - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 2, y + 2, fw, 2);
  ctx.fillStyle = 'rgba(11,16,32,0.35)'; ctx.fillRect(x + 2, y + h - 4, fw, 2);
}
function hudPlate(x, y, w, h) { ctx.fillStyle = 'rgba(8,12,30,0.62)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(251,191,36,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
// Pixel font (src/sprites.js): size maps to an integer glyph scale; shrinks to fit the canvas width.
function text(s, x, y, size, color = '#fff', align = 'center', maxW = W - 12) {
  s = String(s).toUpperCase();
  let k = size < 13 ? 1 : size < 27 ? 2 : size < 40 ? 3 : 4;
  while (k > 1 && SPR.fontWidth(s, k) > maxW) k--;
  SPR.drawText(ctx, s, x, y - 7 * k, k, color, align);
}
// Greedy word wrap for the pixel font: lines of at most maxW px at scale k (6px advance per glyph).
function wrapLines(s, maxW, k) {
  const per = Math.max(1, Math.floor(maxW / (6 * k))), lines = [];
  let line = '';
  for (const word of String(s).split(/\s+/)) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= per) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}
// Procedural "sprites": body shape + per-type features, eyes face the player.
function drawHeart(x, y) { drawPickup('heart', '#f43f5e', x, y, 2); }
const SPR = window.TZS_SPRITES;
let walking = false; // set in update() from movement input; render only reads it
// Player: baked pixel sprite (src/sprites.js), body tinted per character, drawn at 2x.
function drawPlayer(p) {
  const moved = walking;
  const spr = SPR.variant(charSpr(CHARS[charIdx]), CHARS[charIdx].color);
  const flash = p.hurt > 0 && ((p.hurt * 20) | 0) % 2;
  const flip = p.face && p.face.x < 0;
  ctx.fillStyle = 'rgba(11,16,32,.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r + 2, p.r, 4, 0, 0, 7); ctx.fill();
  if (moved) SPR.drawSprite(ctx, spr, 'walk', (G.t * 10) | 0, p.x, p.y - 4, 2, { flash, flip });
  else SPR.drawSprite(ctx, spr, 'idle', (G.t * 2) | 0, p.x, p.y - 4, 2, { flash, flip });
}
const ENEMY_SPR = {};
function drawEnemy(e) {
  const S = window.TZS_SPRITES, kk = e.spr || e.kind, base = S && S.baked[kk];
  if (!base) return;
  const col = e.ally ? '#a5f3fc' : e.color, spr = ENEMY_SPR[kk + col] || (ENEMY_SPR[kk + col] = S.variant(kk, col));
  const f = Math.floor(G.t * (e.kind === 'bat' || e.kind === 'wisp' ? 12 : 7) + e.x * 0.07);
  const k = e.sc || (e.boss ? 2 : e.elite ? (e.r <= 19 ? 3 : 4) : e.r <= 15 ? 2 : 3);
  if (e.elite) {
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -G.t * 20;
    ctx.beginPath(); ctx.arc(e.x, e.y, k * 8 + 4, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    // Three chunky crown pixels keep elites readable when the gold ring overlaps a crowd.
    const cy = e.y - k * 8 - 8, cw = Math.max(3, k * 2);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(Math.round(e.x - cw * 2), Math.round(cy), cw, cw * 2);
    ctx.fillRect(Math.round(e.x - cw / 2), Math.round(cy - cw), cw, cw * 3);
    ctx.fillRect(Math.round(e.x + cw), Math.round(cy), cw, cw * 2);
    ctx.fillRect(Math.round(e.x - cw * 2), Math.round(cy + cw * 2), cw * 4, cw);
  }
  if (e.ally) { ctx.strokeStyle = 'rgba(165,243,252,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, k * 8 + 2, 0, 7); ctx.stroke(); ctx.globalAlpha = 0.8; }
  S.drawSprite(ctx, spr, 'walk', f, e.x, e.y, k, { flash: e.flash > 0 });
  ctx.globalAlpha = 1;
}
function drawBannerArt(x, y, lane) {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = lane ? '#67e8f9' : '#f87171';
  if (lane) {
    for (const d of [-1, 0, 1]) { ctx.fillRect(d * 7 - 2, -2, 5, 4); ctx.fillRect(d * 7 + (d < 0 ? -5 : 2), -7, 3, 14); }
  } else {
    ctx.fillRect(-10, -8, 20, 16); ctx.fillStyle = '#0b1020';
    ctx.fillRect(-6, -3, 4, 4); ctx.fillRect(2, -3, 4, 4); ctx.fillRect(-4, 5, 8, 3);
  }
  ctx.restore();
}
// Pixel chevrons on the edge the swarm enters from, centred on the lane band; they blink during the warning.
function drawLaneArrows(L) {
  if (L.warn > 0 && ((L.warn * 6) | 0) % 2) return;
  const z = 4, horiz = !!L.d.x;
  const bx = horiz ? (L.d.x > 0 ? 16 : W - 16) : Math.round((L.cx - G.cam.x) * ZOOM), by = horiz ? Math.round((L.cy - G.cam.y) * ZOOM) : (L.d.y > 0 ? 96 : H - 16);
  for (const o of [-LANE_HALF * 0.7 * ZOOM, 0, LANE_HALF * 0.7 * ZOOM]) for (let c = 0; c < 2; c++) for (let i = 0; i < 4; i++) for (const sg of [-1, 1]) {
    const along = (c * 5 + i) * z, perp = o + sg * (3 - i) * z;
    const x = bx + L.d.x * along + (horiz ? 0 : perp), y = by + L.d.y * along + (horiz ? perp : 0);
    ctx.fillStyle = '#0b1020'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, z + 2, z + 2);
    ctx.fillStyle = '#67e8f9'; ctx.fillRect(Math.round(x), Math.round(y), z, z);
  }
}
function circle(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

const PICK_SPR = {};
function pickupSpr(kind, color) { return PICK_SPR[kind + color] || (PICK_SPR[kind + color] = SPR.variant(kind, color)); }
function drawPickup(kind, color, x, y, scale) { SPR.drawSprite(ctx, pickupSpr(kind, color), 'idle', 0, x, y, scale); }
function drawGem(g) {
  drawPickup('gem', g.v >= 5 ? '#f0abfc' : '#38bdf8', g.x, g.y, g.big ? 3 : 2);
}
function drawChest(c) {
  const y = c.y + Math.sin(G.t * 3) * 1.5;
  ctx.fillStyle = 'rgba(11,16,32,.4)'; ctx.beginPath(); ctx.ellipse(c.x, c.y + 11, 14, 4, 0, 0, 7); ctx.fill();
  drawPickup('chest', '#b45309', c.x, y, 3);
}

function drawBolt(s) {
  const a = Math.atan2(s.vy, s.vx);
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a);
  ctx.fillStyle = 'rgba(254,240,138,.25)'; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-2, -4); ctx.lineTo(-2, 4); ctx.fill();
  drawPickup('bolt', '#fde047', 0, 0, 2);
  ctx.restore();
}
function drawBoom(b) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.age * 18);
  drawPickup('boom', '#fdba74', 0, 0, 2);
  ctx.restore();
}
// --- woodland floor art: cached once, reused every frame ---
// Midnight/navy tiles with moss patches, stones, grass tufts and faint gold/cyan motes.
// The pattern is 4x4 cells of 64px (256px total) and every decoration stays inside its cell,
// so the tile repeats seamlessly. Decorations use cell indices (i, j) modulo 4.
let FLOOR_PAT = null, SHADOW_IMG = null;
// ---------- spooky atmosphere ----------
const PROPS = ['deadtree', 'grave', 'grave', 'cross', 'deadtree', 'pumpkin', 'grave', 'rock'];
let GLOW_IMG = null, FOG_IMG = null, VIG = null;
function softBlob(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
// Flickering warm pool of light under jack-o'-lanterns (cached gradient, one drawImage).
function pumpkinGlow(x, y, ph) {
  GLOW_IMG = GLOW_IMG || softBlob(64, [[0, 'rgba(249,115,22,0.55)'], [0.5, 'rgba(249,115,22,0.15)'], [1, 'rgba(249,115,22,0)']]);
  const r = 34 + Math.sin(ph) * 3 + Math.sin(ph * 2.7) * 2;
  ctx.drawImage(GLOW_IMG, x - r, y - r * 0.7, r * 2, r * 1.4);
}
// Ground fog: a few big translucent banks on a world grid, drifting slowly with a parallax lag.
// Kept faint (<= ~12% alpha) so enemies stay readable through it (ART.md readability rule).
function drawFog(cx, cy, t) {
  if (window.__tzsNoFog) return;
  FOG_IMG = FOG_IMG || softBlob(128, [[0, 'rgba(196,181,253,0.16)'], [0.6, 'rgba(148,163,184,0.07)'], [1, 'rgba(148,163,184,0)'] ]);
  const S = 260, ox = cx * 0.8 - t * 14, oy = cy * 0.8;
  for (let gy = Math.floor(oy / S) - 1; gy <= Math.floor((oy + H) / S) + 1; gy++) for (let gx = Math.floor(ox / S) - 1; gx <= Math.floor((ox + W) / S) + 1; gx++) {
    const h = (Math.imul(gx, 2654435761) ^ Math.imul(gy, 40503)) >>> 0;
    if (h % 3 === 0) continue;
    const sz = 300 + (h >> 4) % 220, x = gx * S + (h >> 8) % S - ox, y = gy * S + (h >> 16) % S - oy + Math.sin(t * 0.4 + gx) * 12;
    ctx.drawImage(FOG_IMG, x - sz / 2, y - sz * 0.3, sz, sz * 0.6);
  }
}
// Moonlit vignette: darkens the corners so the centre (the player) reads as lit. Cached per size.
function drawVignette() {
  if (window.__tzsNoFog) return;
  if (!VIG || VIG.width !== W || VIG.height !== H) {
    VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H;
    const g = VIG.getContext('2d'), R = Math.hypot(W, H) / 2, gr = g.createRadialGradient(W / 2, H / 2, R * 0.35, W / 2, H / 2, R);
    gr.addColorStop(0, 'rgba(8,6,20,0)'); gr.addColorStop(1, 'rgba(8,6,20,0.45)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  ctx.drawImage(VIG, 0, 0);
}
function drawMoon(x, y, r) {
  GLOW_MOON = GLOW_MOON || softBlob(128, [[0, 'rgba(226,232,240,0.35)'], [0.4, 'rgba(196,181,253,0.12)'], [1, 'rgba(196,181,253,0)']]);
  ctx.drawImage(GLOW_MOON, x - r * 3, y - r * 3, r * 6, r * 6);
  circle(x, y, r, '#e2e8f0'); circle(x - r * 0.3, y - r * 0.2, r * 0.22, '#cbd5e1'); circle(x + r * 0.35, y + r * 0.3, r * 0.15, '#cbd5e1');
}
let GLOW_MOON = null;
// ---------- night lighting (ART.md slice 7) ----------
// Darkness is a 1/4-res light map filled with the night tint, with soft holes punched at every light (player,
// jack-o'-lanterns, ripe crops, magic), scaled up smooth. Coloured lights add a faint glow from a second 1/4-res map ('lighter').
// The tint drifts over the run: indigo night -> blood moon at the 9:00 titan -> grey-pink dawn at the 10:00 win.
const LM_S = 4, LIGHT_MAX = 96, LIGHTS = [];
const NIGHT = [[0, 10, 8, 30, 0.44], [300, 12, 6, 34, 0.5], [CLIMAX_AT, 70, 6, 20, 0.56], [WIN_TIME - 20, 60, 8, 24, 0.54], [WIN_TIME, 96, 56, 70, 0.2]];
let LM = null, GL = null, HOLE_IMG = null, LN = 0, litN = 0;
const TINT_IMG = {};
function nightTint(t) {
  let i = 1;
  while (i < NIGHT.length - 1 && t > NIGHT[i][0]) i++;
  const a = NIGHT[i - 1], b = NIGHT[i], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k];
}
function light(x, y, r, col, a) {
  if (LN >= LIGHT_MAX) return;
  const L = LIGHTS[LN] || (LIGHTS[LN] = {});
  LN++; L.x = x; L.y = y; L.r = r; L.col = col; L.a = a;
}
function drawLighting(tx, ty) {
  litN = LN; LN = 0;
  if (window.__tzsNoFog) return;
  const w = Math.ceil(W / LM_S), h = Math.ceil(H / LM_S), z = ZOOM / LM_S, [r, g, b, a] = nightTint(G.t);
  if (!LM || LM.width !== w || LM.height !== h) { LM = document.createElement('canvas'); LM.width = w; LM.height = h; }
  HOLE_IMG = HOLE_IMG || softBlob(64, [[0, 'rgba(0,0,0,1)'], [0.45, 'rgba(0,0,0,0.8)'], [1, 'rgba(0,0,0,0)']]);
  const lg = LM.getContext('2d');
  lg.clearRect(0, 0, w, h); lg.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`; lg.fillRect(0, 0, w, h);
  lg.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < litN; i++) { const L = LIGHTS[i], R = L.r * z; lg.globalAlpha = L.a; lg.drawImage(HOLE_IMG, (L.x + tx) * z - R, (L.y + ty) * z - R, R * 2, R * 2); }
  lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over';
  if (!GL || GL.width !== w || GL.height !== h) { GL = document.createElement('canvas'); GL.width = w; GL.height = h; }
  const gg = GL.getContext('2d');
  gg.clearRect(0, 0, w, h); gg.globalCompositeOperation = 'lighter';
  for (let i = 0; i < litN; i++) {
    const L = LIGHTS[i];
    if (!L.col) continue;
    const img = TINT_IMG[L.col] || (TINT_IMG[L.col] = softBlob(32, [[0, `rgba(${L.col},0.3)`], [0.5, `rgba(${L.col},0.1)`], [1, `rgba(${L.col},0)`]])), R = L.r * z * 0.75;
    gg.globalAlpha = L.a; gg.drawImage(img, (L.x + tx) * z - R, (L.y + ty) * z - R, R * 2, R * 2);
  }
  gg.globalAlpha = 1; gg.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true; ctx.drawImage(LM, 0, 0, w * LM_S, h * LM_S);
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(GL, 0, 0, w * LM_S, h * LM_S); ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function button(r, label, size, fg, bg, edge) {
  ctx.fillStyle = bg; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  text(label, r.x + r.w / 2, r.y + r.h / 2 + 7, size, fg, 'center', r.w - 12);
}
function renderTitle(now) {
  const L = titleLayout(), ch = CHARS[charIdx], tsec = now / 1000;
  ctx.fillStyle = woodlandFloor(); ctx.save(); ctx.translate(-((tsec * 6) % 256), 0); ctx.fillRect(0, 0, W + 256, H); ctx.restore();
  drawMoon(W - Math.min(70, W * 0.16), Math.min(80, H * 0.1), 22);
  // graveyard skyline along the bottom
  for (let i = 0, n = Math.ceil(W / 56) + 1; i < n; i++) { const k = PROPS[(i * 7 + 3) % PROPS.length]; if (k === 'pumpkin') pumpkinGlow(i * 56 + 20, H - 26, tsec * 7 + i); SPR.drawSprite(ctx, SPR.baked[k], 'idle', 0, i * 56 + 20, H - 34, 3); }
  drawFog(tsec * 20, 0, tsec);
  drawVignette();
  text('TONE ZONE', W / 2, L.titleY, 36, '#fde047');
  text('SURVIVORS', W / 2, L.titleY + 34, 36, '#fde047');
  text('survive the night', W / 2, L.titleY + 58, 14, '#c4b5fd');
  // character portrait (tap to start) with arrows to cycle
  const P = L.portrait;
  ctx.fillStyle = 'rgba(8,12,30,0.6)'; ctx.fillRect(P.x, P.y, P.w, P.h); ctx.strokeStyle = ch.color; ctx.lineWidth = 2; ctx.strokeRect(P.x + 1, P.y + 1, P.w - 2, P.h - 2);
  SPR.drawSprite(ctx, SPR.variant(charSpr(ch), ch.color), 'idle', (tsec * 2) | 0, P.x + P.w / 2, P.y + P.h / 2 - 2, 5);
  button(L.left, '<', 24, '#fde047', 'rgba(8,12,30,0.6)', 'rgba(251,191,36,0.5)');
  button(L.right, '>', 24, '#fde047', 'rgba(8,12,30,0.6)', 'rgba(251,191,36,0.5)');
  text(ch.name, W / 2, L.nameY, 20, ch.color);
  text(ch.desc, W / 2, L.descY, 14, '#cbd5e1', 'center', L.cw);
  const pulse = 0.5 + 0.5 * Math.sin(tsec * 4);
  button(L.start, touchUi ? 'TAP TO START' : 'START (SPACE)', 22, '#0b1020', `rgb(${110 + pulse * 30 | 0},231,183)`, '#ecfdf5');
  button(L.hard, hard ? 'HARD MODE: ON (+40% foes, +50% gold)' : 'HARD MODE: OFF' + (touchUi ? '' : '  (H)'), 14, hard ? '#fca5a5' : '#94a3b8', hard ? 'rgba(127,29,29,0.6)' : 'rgba(8,12,30,0.6)', hard ? '#ef4444' : 'rgba(148,163,184,0.4)');
  text('Gold: ' + getGold() + (touchUi ? '  -  tap to buy' : '  -  1-3 to buy'), W / 2, L.goldY, 14, '#fde047');
  const mu = loadMeta();
  META_KEYS.forEach((k, i) => {
    const d = META[k], l = mu[k] || 0, can = l < d.max && getGold() >= d.cost(l), r = L.meta[i];
    button(r, '', 14, '#fff', can ? 'rgba(6,78,59,0.55)' : 'rgba(8,12,30,0.6)', can ? '#6ee7b7' : 'rgba(100,116,139,0.5)');
    text(`${d.name} ${l}/${d.max}`, r.x + 10, r.y + 20, 14, can ? '#d1fae5' : '#94a3b8', 'left', r.w * 0.6);
    text(d.desc, r.x + 10, r.y + 36, 12, '#94a3b8', 'left', r.w * 0.6);
    text(l >= d.max ? 'MAX' : d.cost(l) + 'G', r.x + r.w - 10, r.y + 28, 16, can ? '#fde047' : '#64748b', 'right');
  });
  const b = +(localStorage.getItem('tzs_best') || 0);
  text(b ? 'Best survival: ' + fmt(b) : (touchUi ? 'Drag to move. Weapons fire on their own.' : 'WASD / arrows to move. Weapons fire on their own.'), W / 2, L.bestY, 12, '#94a3b8', 'center', L.cw);
}
function woodlandFloor() {
  if (FLOOR_PAT) return FLOOR_PAT;
  // 16x16 baked pixel tiles drawn at 2x = 512px seamless pattern (see sprites.js tiles):
  // coarse periodic noise picks grass/night/dirt patches, a wavy path ribbon winds down the middle.
  const N = 16, c = document.createElement('canvas'), T = SPR.tiles;
  c.width = c.height = N * 32;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const hash = (i, j) => (Math.imul(((i % 4) + 4) % 4 + 1, 73856093) ^ Math.imul(((j % 4) + 4) % 4 + 7, 19349663)) >>> 0;
  const lat = (i, j) => (hash(i, j) % 1000) / 1000;
  const noise = (i, j) => { // bilinear value noise over a 4-cell lattice, periodic in 16
    const x = i / 4, y = j / 4, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = lat(xi, yi), b = lat(xi + 1, yi), cc = lat(xi, yi + 1), d = lat(xi + 1, yi + 1);
    return (a + (b - a) * sx) * (1 - sy) + (cc + (d - cc) * sx) * sy;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0, v = h % 9, n = noise(i, j);
    const dx = Math.abs(i - (8 + Math.round(2.5 * Math.sin(j * Math.PI / 8))));
    let t;
    if (dx <= 1) t = 10 + (h >> 5) % 2; // path
    else if (dx === 2 && (h >> 3) % 3) t = 8 + (h >> 7) % 2; // dirt verge
    else if (n > 0.58) t = 6 + (h >> 5) % 2; // grass patch
    else if (n < 0.3) t = 8 + (h >> 5) % 2; // bare dirt patch
    else t = v < 3 ? 0 : v - 2 > 5 ? 5 : v - 2 < 1 ? 1 : v - 2;
    g.drawImage(T[t], i * 32, j * 32, 32, 32);
  }
  FLOOR_PAT = ctx.createPattern(c, 'repeat');
  return FLOOR_PAT;
}
// cached radial shadow sprite; drawImage per entity instead of a fresh path each frame
function groundShadow(x, y, r) {
  if (!SHADOW_IMG) {
    SHADOW_IMG = document.createElement('canvas'); SHADOW_IMG.width = SHADOW_IMG.height = 32;
    const g = SHADOW_IMG.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }
  ctx.drawImage(SHADOW_IMG, x - r * 1.1, y - r * 0.55, r * 2.2, r * 1.1);
}
function render() {
  ctx.imageSmoothingEnabled = false; // resets on canvas resize
  ctx.fillStyle = '#1b1b26'; ctx.fillRect(0, 0, W, H);
  if (state === 'title') { renderTitle(performance.now()); return; }
  const { cam, p } = G;
  const sh = G.shake * 14;
  const tx = -cam.x + rnd(-sh, sh), ty = -cam.y + rnd(-sh, sh);
  ctx.save(); ctx.scale(ZOOM, ZOOM); ctx.translate(tx, ty); SPR.setView(ZOOM, tx, ty);
  // themed floor: one cached 4x4-tile pattern (see woodlandFloor), filled over the visible area
  ctx.fillStyle = woodlandFloor(); ctx.fillRect(cam.x - 64, cam.y - 64, VW + 128, VH + 128);
  // props: sparse trees/rocks/mushrooms on a hashed 112px grid, view-culled, drawn under all units
  if (!window.__tzsNoProps) for (let gy = Math.floor((cam.y - 40) / 112), ey = Math.floor((cam.y + VH + 40) / 112); gy <= ey; gy++) for (let gx = Math.floor((cam.x - 40) / 112), ex = Math.floor((cam.x + VW + 40) / 112); gx <= ex; gx++) {
    const pr = propAt(gx, gy);
    if (!pr || isCut(pr)) continue;
    const { kind } = pr, wob = G.chop && G.chop.key === pr.key ? Math.round(Math.sin(G.t * 50) * 1.5) : 0; // shudders while being chopped
    if (kind === 'grass') { SPR.drawSprite(ctx, SPR.baked.grass, 'idle', 0, pr.x + wob, pr.y, 2); continue; }
    // spooky skin over the farming kinds: tree -> dead tree, mushroom -> jack-o'-lantern, rock -> headstone/cross
    const skin = kind === 'tree' ? 'deadtree' : kind === 'mush' ? 'pumpkin' : kind === 'rock' ? (pr.key & 1 ? 'cross' : 'grave') : kind;
    if (skin === 'pumpkin') { const ph = G.t * 7 + gx * 3.1 + gy; pumpkinGlow(pr.x, pr.y + 6, ph); light(pr.x, pr.y + 4, 80 + Math.sin(ph) * 6, '249,115,22', 0.85); }
    groundShadow(pr.x, pr.y + 12, kind === 'tree' ? 14 : 10);
    SPR.drawSprite(ctx, SPR.baked[skin], 'idle', 0, pr.x + wob, pr.y, 2);
  }
  for (const w of G.wards) {
    ctx.strokeStyle = 'rgba(251,191,36,0.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w.x, w.y, WARD_R, 0, 7); ctx.stroke();
    groundShadow(w.x, w.y + 14, 10);
    ctx.fillStyle = '#78350f'; ctx.fillRect(w.x - 2, w.y - 5, 4, 24);
    ctx.fillStyle = '#a16207'; ctx.fillRect(w.x - 11, w.y - 8, 22, 4); ctx.fillRect(w.x - 7, w.y - 18, 14, 12);
    ctx.fillStyle = '#451a03'; ctx.fillRect(w.x - 9, w.y - 16, 18, 3);
    ctx.fillStyle = '#fde047'; ctx.fillRect(w.x - 4, w.y - 13, 2, 2); ctx.fillRect(w.x + 2, w.y - 13, 2, 2);
    light(w.x, w.y - 12, 34, '251,191,36', 0.55);
  }
  // crops: sprout (small, then bigger) until ripe; a ripe crop bobs inside a pulsing ring; growth bar under unripe ones
  // brambles (Thornseed): dark thorny patch that fades out over its last second
  for (const b of G.brambles) { ctx.globalAlpha = Math.min(1, b.t); ctx.fillStyle = 'rgba(88,28,135,0.28)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); SPR.drawSprite(ctx, SPR.baked.grass, 'idle', 0, b.x - 6, b.y, 2); SPR.drawSprite(ctx, SPR.baked.grass, 'idle', 0, b.x + 7, b.y - 3, 2); ctx.globalAlpha = 1; }
  // soul range: kills inside the faint ring around a growing crop feed it
  ctx.strokeStyle = 'rgba(165,243,252,0.16)'; ctx.lineWidth = 2;
  for (const c of G.crops) if (c.age < c.grow) { ctx.beginPath(); ctx.arc(c.x, c.y, SOUL_R, 0, 7); ctx.stroke(); }
  for (const c of G.crops) {
    const f = Math.min(1, c.age / c.grow), ripe = f >= 1;
    if (ripe) {
      light(c.x, c.y, c.golden ? 72 : 56, c.golden ? '253,224,71' : '253,186,116', 0.8);
      ctx.strokeStyle = c.golden ? '#fde047' : CROP_INFO[c.kind].color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y, 14 + Math.sin(G.t * 6) * 2, 0, 7); ctx.stroke();
      drawPickup('crop', c.golden ? '#fbbf24' : CROP_INFO[c.kind].color, c.x, c.y - 2 + Math.sin(G.t * 4) * 1.5, 3);
    } else {
      SPR.drawSprite(ctx, SPR.baked.sprout, 'idle', 0, c.x, c.y, f < 0.5 ? 2 : 3, { flash: c.hurt && ((G.t * 16) | 0) % 2 });
      if (f >= 0.5 && c.kind === 'pumpkin') {
        ctx.fillStyle = CROP_INFO.pumpkin.color; ctx.fillRect(c.x - 5, c.y - 6, 10, 7); ctx.fillRect(c.x - 3, c.y - 8, 6, 2);
        ctx.fillStyle = '#365314'; ctx.fillRect(c.x - 1, c.y - 10, 2, 3);
      } else if (f >= 0.5 && c.kind === 'berry') {
        ctx.fillStyle = '#365314'; ctx.fillRect(c.x - 1, c.y - 12, 2, 7); ctx.fillRect(c.x - 4, c.y - 10, 8, 2);
        ctx.fillStyle = CROP_INFO.berry.color; ctx.fillRect(c.x - 6, c.y - 8, 4, 4); ctx.fillRect(c.x + 2, c.y - 8, 4, 4); ctx.fillRect(c.x - 2, c.y - 5, 4, 4);
      } else if (f >= 0.5 && c.kind === 'thorn') {
        ctx.strokeStyle = CROP_INFO.thorn.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c.x, c.y + 2); ctx.lineTo(c.x, c.y - 12);
        ctx.moveTo(c.x, c.y - 8); ctx.lineTo(c.x - 6, c.y - 12); ctx.moveTo(c.x, c.y - 4); ctx.lineTo(c.x + 6, c.y - 9); ctx.stroke();
      }
      pixBar(c.x - 12, c.y + 14, 24, 5, f, '#bef264');
    }
  }
  for (const l of G.loot) drawPickup(l.kind, '#fcd34d', l.x, l.y + Math.sin(G.t * 5 + l.x) * 1.5, 2);
  if (G.chop) pixBar(G.chop.x - 16, G.chop.y - 30, 32, 6, G.chop.prog / G.chop.need, '#bef264');
  // soft ground shadows for enemies go under every sprite (player shadow is drawn in drawPlayer)
  // (shadows outside the visible area are culled; crowded scenes can hold hundreds of enemies)
  const vx0 = cam.x - 160, vy0 = cam.y - 160, vx1 = cam.x + VW + 160, vy1 = cam.y + VH + 160; // margin > largest shadow (boss r*1.1)
  for (const e of G.enemies) if (e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1) groundShadow(e.x, e.y + e.r * 0.6, e.r);
  for (const g of G.gems) drawGem(g);
  for (const h of G.hearts) drawHeart(h.x, h.y + Math.sin(G.t * 5 + h.x) * 1.5);
  for (const b of G.bombs) drawPickup('bomb', '#374151', b.x, b.y + Math.sin(G.t * 5 + b.x) * 1.5, 2);
  for (const f of G.ices) drawPickup('ice', '#7dd3fc', f.x, f.y + Math.sin(G.t * 5 + f.x) * 1.5, 2);
  for (const v of G.vacs) drawPickup('vac', '#38bdf8', v.x, v.y + Math.sin(G.t * 5 + v.x) * 1.5, 2);
  for (const c of G.chests) { drawChest(c); light(c.x, c.y, 54, '253,224,71', 0.6); }
  for (const e of G.enemies) {
    if (!e.boss && !(e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1)) continue; // view cull (bosses keep drawing for the HP bar)
    if (e.ally) light(e.x, e.y, 44, '165,243,252', 0.7);
    if (e.slam) { light(e.slam.x, e.slam.y, SLAM_R * 1.1, '239,68,68', 0.6); const f = 1 - Math.max(0, e.slam.t) / SLAM_WARN; ctx.fillStyle = 'rgba(239,68,68,' + (0.15 + 0.25 * f) + ')'; ctx.beginPath(); ctx.arc(e.slam.x, e.slam.y, SLAM_R, 0, 7); ctx.fill(); ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.slam.x, e.slam.y, SLAM_R * f, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(e.slam.x, e.slam.y, SLAM_R, 0, 7); ctx.stroke(); }
    drawEnemy(e);
    if (e.boss) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 3, 0, 7); ctx.stroke();
      const bw = e.r * 2.4, f = Math.max(0, e.hp / e.maxHp); ctx.fillStyle = '#000a'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw, 6); ctx.fillStyle = '#ef4444'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw * f, 6); }
  }
  for (const q of G.parts) { if (q.wisp) { ctx.globalAlpha = Math.min(1, q.t * 1.6); const wx = Math.round(q.x + Math.sin(q.t * 9) * 3), wy = Math.round(q.y); ctx.fillStyle = '#0b1020'; ctx.fillRect(wx - 4, wy - 7, 8, 12); ctx.fillStyle = q.c; ctx.fillRect(wx - 3, wy - 6, 6, 6); ctx.fillRect(wx - 2, wy, 4, 3); ctx.fillRect(wx - 1, wy + 3, 2, 2); ctx.fillStyle = '#0b1020'; ctx.fillRect(wx - 2, wy - 4, 1, 2); ctx.fillRect(wx + 1, wy - 4, 1, 2); ctx.globalAlpha = 1; continue; } const z = q.t > 0.15 ? 4 : 2, px = Math.round(q.x / 2) * 2, py = Math.round(q.y / 2) * 2; ctx.fillStyle = '#0b1020'; ctx.fillRect(px - z / 2 - 1, py - z / 2 - 1, z + 2, z + 2); ctx.fillStyle = q.c; ctx.fillRect(px - z / 2, py - z / 2, z, z); }
  for (const b of G.booms) { drawBoom(b); light(b.x, b.y, 38, '253,186,116', 0.6); }
  for (const m of G.mines) { drawPickup('mine', m.age < 0.5 ? '#78350f' : '#f59e0b', m.x, m.y, 2); }
  for (const b of G.bolts) {
    ctx.globalAlpha = Math.min(1, b.t / 0.2 + 0.3);
    light(b.x, b.y - 60, 150, '253,224,71', ctx.globalAlpha);
    let x = b.x + rnd(-10, 10), y = b.y - 260;
    for (let i = 1; i <= 6; i++) {
      const nx = i === 6 ? b.x : b.x + rnd(-14, 14), ny = b.y - 260 + i * 260 / 6, n = 6;
      for (let k = 0; k < n; k++) { const px = Math.round((x + (nx - x) * k / n) / 3) * 3, py = Math.round((y + (ny - y) * k / n) / 3) * 3; ctx.fillStyle = '#0b1020'; ctx.fillRect(px - 5, py - 1, 10, 6); ctx.fillStyle = '#fde047'; ctx.fillRect(px - 3, py, 6, 4); }
      x = nx; y = ny;
    }
    ctx.globalAlpha = 1;
  }
  for (const s of G.shots) { drawBolt(s); light(s.x, s.y, 42, '253,224,71', 0.55); }
  if (G.slash) { const k = G.slash; ctx.fillStyle = 'rgba(253,230,138,' + (k.t / 0.15 * 0.6) + ')'; ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.arc(k.x, k.y, k.reach, k.a - k.half, k.a + k.half); ctx.closePath(); ctx.fill(); }
  for (const d of G.decoys) { // Phantom Step decoy: a flickering ghost of the player with its burst radius closing in
    light(d.x, d.y, 70, '165,243,252', 0.75);
    const f = d.t / d.max; ctx.strokeStyle = 'rgba(165,243,252,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.3 + 0.7 * f), 0, 7); ctx.stroke();
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(G.t * 20); SPR.drawSprite(ctx, SPR.variant(charSpr(CHARS[charIdx]), '#a5f3fc'), 'idle', 0, d.x, d.y - 4, 2); ctx.globalAlpha = 1;
  }
  for (const s of G.souls) { const k = Math.min(1, s.t / 0.35), x = s.sx + (s.c.x - s.sx) * k, y = s.sy + (s.c.y - 6 - s.sy) * k - Math.sin(k * Math.PI) * 24; drawPickup('orb', '#a5f3fc', x, y, 1); light(x, y, 26, '165,243,252', 0.8); }
  for (const f of G.mineFx) { light(f.x, f.y, f.r * 1.2, f.col || '245,158,11', f.t / f.max); ctx.fillStyle = 'rgba(' + (f.col || '245,158,11') + ',' + (f.t / f.max * 0.6) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - f.t / f.max * 0.4), 0, 7); ctx.fill(); }
  drawPlayer(p);
  light(p.x, p.y, 165, null, 1); light(p.x, p.y - 4, 60, '196,181,253', 0.5);
  for (const t of G.texts) text(t.s, t.x, t.y, t.big ? 18 : 12, t.big ? '#fde047' : '#fff', 'center', VW);
  ctx.restore(); SPR.setView(1, 0, 0);

  drawLighting(tx, ty);
  drawFog(cam.x, cam.y, G.t);
  drawVignette();
  if (G.freeze > 0) { ctx.fillStyle = 'rgba(125,211,252,' + Math.min(0.18, G.freeze * 0.1) + ')'; ctx.fillRect(0, 0, W, H); }
  // HUD (screen space). Everything is 2x pixel font or bigger; bars are 18px. Narrow screens (phones) stack the
  // seeds/weapon list under the top plates so nothing overlaps at 390px.
  const narrow = W < 480;
  pixBar(0, 0, W, 18, Math.min(1, p.xp / p.need), '#38bdf8');
  if (G.xpPulse > 0) { ctx.fillStyle = 'rgba(253,224,71,' + (G.xpPulse / 0.6 * 0.7).toFixed(3) + ')'; ctx.fillRect(0, 0, W, 18 + Math.round(G.xpPulse * 10)); }
  text('LV ' + p.lvl, W / 2, 16, 14);
  const hpW = narrow ? Math.min(112, W / 2 - 82) : 220;
  pixBar(10, 26, hpW, 18, Math.max(0, p.hp / p.maxHp), '#ef4444');
  if (!narrow) text(Math.ceil(Math.max(0, p.hp)) + '/' + p.maxHp, 10 + hpW + 8, 42, 14, '#fca5a5', 'left');
  const cw = 140;
  hudPlate(W / 2 - cw / 2, 24, cw, 54);
  text(fmt(G.t), W / 2, 54, 28);
  text('/ ' + fmt(WIN_TIME), W / 2, 73, 14, '#94a3b8');
  const rw = narrow ? Math.min(124, W / 2 - cw / 2 - 12) : 210;
  hudPlate(W - rw - 8, 24, rw, 54);
  text((narrow ? 'K ' : 'Kills ') + G.kills, W - 16, 46, 14, '#fff', 'right', rw - 12);
  const dashTxt = p.dashCd > 0 ? 'Dash ' + p.dashCd.toFixed(1) : (narrow ? 'Dash OK' : 'Dash READY');
  text(dashTxt, W - 16, 70, 14, p.dashCd > 0 ? '#94a3b8' : '#6ee7b7', 'right', rw - 12);
  if (G.hordeBanner > 0) {
    const by = narrow ? Math.round(H * 0.28) : 104, laneBanner = G.bannerText.indexOf('STAMPEDE') >= 0;
    drawBannerArt(28, by - 7, laneBanner); drawBannerArt(W - 28, by - 7, laneBanner);
    wrapLines(G.bannerText, W - 62, 2).forEach((l, i) => text(l, W / 2, by + i * 22, 22, laneBanner ? '#67e8f9' : '#f87171', 'center', W - 62)); // wrap, never shrink to 1x
  }
  if (G.lane) drawLaneArrows(G.lane);
  { const pb = pauseBtn(); ctx.fillStyle = 'rgba(8,12,30,0.62)'; ctx.fillRect(pb.x, pb.y, pb.w, pb.h); ctx.strokeStyle = 'rgba(251,191,36,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(pb.x + 0.5, pb.y + 0.5, pb.w - 1, pb.h - 1);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(pb.x + 16, pb.y + 14, 6, 24); ctx.fillRect(pb.x + 30, pb.y + 14, 6, 24); }
  if (touch && state === 'play') { // faint stick ring so the player sees where their thumb anchored
    const tx = touch.x - touch.sx, ty = touch.y - touch.sy, tm = Math.hypot(tx, ty), k = tm > 60 ? 60 / tm : 1;
    ctx.strokeStyle = 'rgba(226,232,240,0.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(touch.sx, touch.sy, 60, 0, 7); ctx.stroke();
    circle(touch.sx + tx * k, touch.sy + ty * k, 22, 'rgba(226,232,240,0.35)');
  }
  if (touchUi) {
    const b = dashBtn(), rdy = p.dashCd <= 0;
    ctx.fillStyle = rdy ? 'rgba(16,185,129,0.6)' : 'rgba(30,41,59,0.65)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    ctx.strokeStyle = rdy ? '#6ee7b7' : '#64748b'; ctx.lineWidth = 3; ctx.stroke();
    text(rdy ? 'DASH' : p.dashCd.toFixed(1), b.x, b.y + 7, 14, '#fff', 'center');
    const pb = plantBtn(), has = seedCount() > 0;
    ctx.fillStyle = has ? 'rgba(101,163,13,0.6)' : 'rgba(30,41,59,0.55)'; ctx.beginPath(); ctx.arc(pb.x, pb.y, pb.r, 0, 7); ctx.fill();
    ctx.strokeStyle = has ? '#bef264' : '#64748b'; ctx.lineWidth = 3; ctx.stroke();
    text('PLANT', pb.x, pb.y + 2, 14, has ? '#fff' : '#94a3b8', 'center'); text(`${G.seedType[0].toUpperCase()} x${seedCount()}`, pb.x, pb.y + 20, 13, has ? '#bef264' : '#64748b', 'center');
    const sb = nextSeedBtn(); ctx.fillStyle = has ? 'rgba(30,41,59,0.75)' : 'rgba(30,41,59,0.55)'; ctx.beginPath(); ctx.arc(sb.x, sb.y, sb.r, 0, 7); ctx.fill();
    ctx.strokeStyle = has ? '#7dd3fc' : '#64748b'; ctx.lineWidth = 3; ctx.stroke(); text('NEXT', sb.x, sb.y - 2, 11, has ? '#fff' : '#64748b', 'center'); text(G.seedType[0].toUpperCase(), sb.x, sb.y + 13, 12, has ? '#7dd3fc' : '#64748b', 'center');
    const wb = wardBtn(), canBuild = G.wood >= WARD_COST && G.wards.length < WARD_MAX;
    ctx.fillStyle = canBuild ? 'rgba(161,98,7,0.72)' : 'rgba(30,41,59,0.55)'; ctx.beginPath(); ctx.arc(wb.x, wb.y, wb.r, 0, 7); ctx.fill();
    ctx.strokeStyle = canBuild ? '#fbbf24' : '#64748b'; ctx.lineWidth = 3; ctx.stroke();
    text('WARD', wb.x, wb.y + 1, 13, canBuild ? '#fff' : '#94a3b8', 'center'); text(WARD_COST + ' WOOD', wb.x, wb.y + 18, 10, canBuild ? '#fde68a' : '#64748b', 'center');
  }
  let y = narrow ? 104 : 70; const lw = narrow ? W - 90 : W / 2 - cw / 2 - 20;
  text(`Seeds P${seedCount('pumpkin')} B${seedCount('berry')} T${seedCount('thorn')}  Wood ${G.wood}` + (p.fed > 0 ? ` Fed ${Math.ceil(p.fed)}` : '') + (touchUi ? '' : '  C: Seed  B: Ward'), 10, y, 14, p.fed > 0 ? '#fde047' : '#bef264', 'left', lw); y += 20;
  for (const k in G.w) { text(`${WEAPONS[k].name} ${G.w[k] >= EVO_LVL ? 'EVO' : G.w[k]}`, 10, y, 14, '#fde047', 'left', lw); y += 18; }
  for (const k in G.pa) { text(`${PASSIVES[k].name} ${G.pa[k]}`, 10, y, 14, '#a7f3d0', 'left', lw); y += 18; }

  if (state === 'levelup') {
    const lt = G.lvlT || 0;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.65 * Math.min(1, lt / 0.15)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    if (lt < 0.18) { ctx.fillStyle = 'rgba(253,224,71,' + (0.45 * (1 - lt / 0.18)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    text(touchUi ? 'LEVEL UP! Tap one' : 'LEVEL UP! Pick one (1-3)', W / 2, H / 2 - 150 - Math.round(Math.max(0, 1 - lt / 0.2) * 20), 22, '#fde047');
    choiceRects().forEach((r0, i) => {
      const c = G.choices[i]; if (!c) return;
      // cards slide up from below, staggered; ease-out
      const f = Math.min(1, Math.max(0, (lt - i * 0.05) / LVL_SLIDE)), ease = 1 - (1 - f) ** 3;
      const r = { x: r0.x, y: r0.y + Math.round((1 - ease) * (H - r0.y + 40)), w: r0.w, h: r0.h };
      const d = c.kind === 'w' ? WEAPONS[c.k] : PASSIVES[c.k];
      ctx.fillStyle = '#2d2d44'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = c.kind === 'w' ? '#fde047' : '#6ee7b7'; ctx.lineWidth = 2; ctx.strokeRect(r.x, r.y, r.w, r.h);
      text(`${i + 1}. ${d.name} (Lv ${c.lvl})`, r.x + 12, r.y + 32, 20, '#fff', 'left', r.w - 20);
      // Long descriptions wrap to two lines at the card's 2x scale rather than shrinking to the tiny 1x font.
      const lines = wrapLines(d.desc, r.w - 20, 2);
      if (lines.length === 1) text(lines[0], r.x + 12, r.y + 62, 14, '#bbb', 'left', r.w - 20);
      else if (lines.length === 2) lines.forEach((l, j) => text(l, r.x + 12, r.y + 56 + j * 18, 14, '#bbb', 'left', r.w - 20));
      else text(d.desc, r.x + 12, r.y + 62, 14, '#bbb', 'left', r.w - 20);
    });
    const rr = rerollRect(), has = G.rerolls > 0;
    ctx.fillStyle = has ? '#2d2d44' : '#1e1e2e'; ctx.fillRect(rr.x, rr.y, rr.w, rr.h);
    ctx.strokeStyle = has ? '#93c5fd' : '#475569'; ctx.lineWidth = 2; ctx.strokeRect(rr.x, rr.y, rr.w, rr.h);
    text(has ? `R. Reroll (${G.rerolls} left)` : 'No rerolls left', W / 2, rr.y + 36, 18, has ? '#93c5fd' : '#64748b');
  }
  if (state === 'pause') {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, H);
    const pr = pauseRects();
    hudPlate(pr.panel.x, pr.panel.y, pr.panel.w, pr.panel.h);
    text('PAUSED', W / 2, pr.panel.y + 46, 36, '#fde047');
    button(pr.resume, touchUi ? 'RESUME' : 'RESUME (P / ESC)', 18, '#0b1020', '#6ee7b7', '#ecfdf5');
    button(pr.menu, 'QUIT TO MENU', 14, '#cbd5e1', 'rgba(8,12,30,0.6)', 'rgba(148,163,184,0.5)');
  }
  if (state === 'dead') {
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 0, W, H);
    // Lines stack top-down with a running y (no fixed offsets that collide). Long lines wrap at 2x; text() only drops
    // to 1x if a single word cannot fit.
    const pw = Math.min(W - 16, 560), px = (W - pw) / 2, iw = pw - 28;
    const { wl, pl } = buildSummary(), bb = localStorage.getItem('tzs_bestbuild');
    const rows = [];
    const add = (str, size, col, gap = 8) => { const k = size < 27 ? 2 : size < 40 ? 3 : 4; for (const l of wrapLines(str, iw, k)) rows.push({ l, size, col, h: 8 * k + 4 }); rows[rows.length - 1].h += gap; };
    add(G.won ? 'DAWN BREAKS!' : 'YOU DIED', 40, G.won ? '#fde047' : '#ef4444', 14);
    add(`${fmt(G.t)}  ${G.kills} kills  LV ${p.lvl}`, 18, '#fff');
    add('Best ' + fmt(+(localStorage.getItem('tzs_best') || 0)) + '  Gold +' + G.gold, 16, '#cbd5e1');
    if (G.newBest) add('NEW BEST!', 20, '#fde047');
    add(`Bosses ${G.bosses || 0}  Elites ${G.elites || 0}  Hurt ${Math.round(G.taken || 0)}`, 14, '#e2e8f0');
    add(`Farm: ${G.chopped} chopped  ${G.harvests} harvests  ${G.souled || 0} souls sown  ${G.wood} wood`, 14, '#bef264');
    if (wl) add('Weapons: ' + wl, 14, '#93c5fd', 4);
    if (pl) add('Passives: ' + pl, 14, '#a7f3d0', 4);
    if (bb && !G.newBest) add('Best run: ' + bb, 14, '#fcd34d', 4);
    add(touchUi ? 'TAP TO RETRY' : 'SPACE OR TAP TO RETRY', 20, '#6ee7b7', 0);
    let tot = 24; for (const r of rows) tot += r.h;
    // If it would not fit, shrink the middle detail lines to 1x rather than overflow.
    if (tot > H - 60) { tot = 24; for (const r of rows) { if (r.size === 14) { r.size = 12; r.h = Math.round(r.h / 2) + 2; } tot += r.h; } }
    let y = Math.max(8, Math.round((H - 40 - tot) / 2));
    hudPlate(px, y, pw, tot);
    y += 12;
    for (const r of rows) { const k = r.size < 13 ? 1 : r.size < 27 ? 2 : r.size < 40 ? 3 : 4; text(r.l, W / 2, y + 7 * k + 2, r.size, r.col, 'center', iw); y += r.h; }
    text('Esc / tap bottom: menu', W / 2, H - 14, 14, '#94a3b8');
  }
}

// ---------- loop ----------
let last = performance.now();
const SHEET = /[?&]sprites=1/.test(location.search); // sprite-sheet review page
function frame(now) {
  if (SHEET) { SPR.drawSheet(ctx, W, H, now / 1000); requestAnimationFrame(frame); return; }
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play') { if (G.hitstop > 0) G.hitstop -= dt; else update(dt); }
  if (G && state === 'levelup') G.lvlT += dt;
  if (G && G.xpPulse > 0) G.xpPulse -= dt;
  syncAmbience();
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// test hook
window.__tzs = { keys, get state() { return state; }, set state(v) { state = v; }, get G() { return G; }, start() { newGame(); state = 'play'; }, update, render, press: onKey, dashBtn, hitDash, set touchUi(v) { touchUi = v; }, buildSummary, rollChoices, damage, spawnRate, makeElite, spawnEnemy, startLane, wrapLines, WEAPONS, PASSIVES, propAt, plant, buildWard, plantBtn, hitPlant, nextSeedBtn, hitNextSeed, cycleSeed, dropFarm, setSeeds(n, type = 'pumpkin') { G.seeds = n; G.seedTypes = { pumpkin: 0, berry: 0, thorn: 0, [type]: n }; G.seedType = type; }, wardBtn, hitWard, feedCrops, possess, spawnDecoy, get zoom() { return ZOOM; }, nightTint, get lights() { return litN; }, get view() { return { w: VW, h: VH }; } , titleLayout, titleTap, choiceRects, pauseBtn, pauseRects, setTouch(v) { touch = v; }, get charIdx() { return charIdx; }, get hard() { return hard; } };
})();
