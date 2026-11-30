// Headless smoke test: node tests/smoke.js  (needs playwright + chromium)
// Env: CHROMIUM=/path/to/chrome overrides the browser; NODE_PATH points at a dir containing 'playwright'.
const fs = require('fs');
const path = require('path');
const executablePath = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
let runnable = false;
try { fs.accessSync(executablePath, fs.constants.X_OK); runnable = fs.statSync(executablePath).isFile(); } catch (e) {}
if (!runnable) {
  console.error('smoke: no browser at ' + executablePath + '. Set CHROMIUM=/path/to/chromium or run `npx playwright install chromium` and point CHROMIUM at it.');
  process.exit(2);
}
let chromium = null;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  console.error("smoke: cannot load 'playwright'. Install it (npm i -g playwright) and run with NODE_PATH=$(npm root -g) node tests/smoke.js");
  process.exit(2);
}
(async () => {
  const b = await chromium.launch({ executablePath });
  const pg = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  const r = await pg.evaluate(() => {
    const t = window.__tzs; t.start();
    for (let i = 0; i < 60 * 60; i++) { t.update(1 / 60); if (t.state === 'levelup') t.press('1'); if (t.state === 'dead') break; }
    t.render();
    return { state: t.state, time: t.G.t, kills: t.G.kills, lvl: t.G.p.lvl, hp: t.G.p.hp, enemies: t.G.enemies.length };
  });
  const meta = await pg.evaluate(() => {
    const t = window.__tzs; localStorage.setItem('tzs_gold', 100); localStorage.removeItem('tzs_meta');
    t.state = 'title'; t.press('1');
    const g = +localStorage.getItem('tzs_gold'); t.start();
    return { gold: g, maxHp: t.G.p.maxHp };
  });
  if (meta.gold !== 80 || meta.maxHp !== 130) { console.log('meta upgrade failed', JSON.stringify(meta)); errs.push('meta'); }
  const chr = await pg.evaluate(() => {
    const t = window.__tzs; t.state = 'title'; t.press('arrowright'); t.start();
    const o = { w: Object.keys(t.G.w).join(), maxHp: t.G.p.maxHp };
    t.state = 'title'; t.press('arrowleft'); return o;
  });
  if (chr.w !== 'whip' || chr.maxHp !== 160) { console.log('char select failed', JSON.stringify(chr)); errs.push('char'); }
  const hm = await pg.evaluate(() => { const t = window.__tzs; t.state = 'title'; t.press('h'); t.start(); t.update(0.1); t.render(); t.state = 'title'; t.press('h'); return true; });
  const win = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); t.G.t = 599.99; t.G.p.hp = t.G.p.maxHp = 1e9; t.update(0.05); t.render();
    return { state: t.state, won: t.G.won, gold: t.G.gold };
  });
  if (win.state !== 'dead' || !win.won || win.gold < 200) { console.log('win failed', JSON.stringify(win)); errs.push('win'); }
  const dash = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const x0 = t.G.p.x; t.press('shift'); t.update(0.05); t.render();
    return { dx: t.G.p.x - x0, cd: t.G.p.dashCd };
  });
  const dbtn = await pg.evaluate(() => { const t = window.__tzs; t.touchUi = true; t.start(); t.render(); const b = t.dashBtn(); return { d: b.r * 2, hit: t.hitDash(b.x, b.y), W: innerWidth, bx: b.x, by: b.y, H: innerHeight }; });
  if (dbtn.d < 48 || !dbtn.hit || dbtn.bx > dbtn.W || dbtn.by > dbtn.H) { console.log('dash button failed', JSON.stringify(dbtn)); errs.push('dashbtn'); }
  // world zoom: units drawn bigger, and enemies still spawn just outside the (smaller) visible world
  const zm = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; t.spawnEnemy(false); const e = G.enemies[0];
    const d = Math.hypot(e.x - G.p.x, e.y - G.p.y), v = t.view; t.update(0.016); t.render();
    return { zoom: t.zoom, d, half: Math.hypot(v.w, v.h) / 2, scr: Math.hypot(innerWidth, innerHeight) / 2, camX: G.p.x - G.cam.x, vw: v.w };
  });
  if (!(zm.zoom >= 1.5) || zm.d <= zm.half || zm.d > zm.scr + 60 || Math.abs(zm.camX - zm.vw / 2) > 1) { console.log('zoom failed', JSON.stringify(zm)); errs.push('zoom'); }
  await pg.evaluate(() => { window.__tzs.touchUi = false; });
  if (dash.dx < 20 || dash.cd <= 0) { console.log('dash failed', JSON.stringify(dash)); errs.push('dash'); }
  const sum = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); t.G.w.bolt = 8; t.G.pa.haste = 2; return t.buildSummary();
  });
  if (!/\(EVO\)/.test(sum.wl) || !/ 2$/.test(sum.pl)) { console.log('summary failed', JSON.stringify(sum)); errs.push('summary'); }
  const rs = await pg.evaluate(() => { const t = window.__tzs; t.start(); t.G.bosses = 2; t.G.elites = 3; t.G.taken = 41; t.state = 'dead'; t.G.gold = 0; t.render(); return t.G.bosses; });
  if (rs !== 2) { console.log('run stats failed'); errs.push('runstats'); }
  const rst = await pg.evaluate(() => { const t = window.__tzs; t.start(); t.state = 'dead'; t.press(' '); const a = t.state; t.state = 'dead'; t.press('escape'); return a + ',' + t.state; });
  if (rst !== 'play,title') { console.log('restart failed', rst); errs.push('restart'); }
  const wsp = await pg.evaluate(() => { const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.parts.length = 0; const e = { x: G.p.x + 50, y: G.p.y, r: 9, hp: 1, maxHp: 1, speed: 0, dmg: 0, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' }; G.enemies.push(e); t.damage(e, 5); const n = G.parts.filter(q => q.wisp).length; t.render(); return n; });
  if (wsp !== 1) { console.log('wisp failed', wsp); errs.push('wisp'); }
  const dsh = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.t = 250;
    const e = { x: G.p.x + 600, y: G.p.y, r: 10, hp: 30, maxHp: 30, speed: 60, dmg: 12, xp: 4, color: '#f472b6', flash: 0, kind: 'dasher', ct: 0.01 };
    G.enemies.push(e); const x0 = e.x; t.update(0.1); t.render();
    return { dx: x0 - e.x, lunge: e.lunge };
  });
  if (dsh.dx < 15 || !(dsh.lunge > 0)) { console.log('dasher failed', JSON.stringify(dsh)); errs.push('dasher'); }
  const tr = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.t = 300;
    const e = { x: G.p.x + 600, y: G.p.y, r: 15, hp: 35, maxHp: 70, speed: 0, dmg: 0, xp: 6, color: '#65a30d', flash: 0, kind: 'troll', hitT: 1.5 };
    G.enemies.push(e); t.update(0.5); const early = e.hp; t.update(1.5); t.render();
    return { early, late: e.hp };
  });
  if (tr.early !== 35 || !(tr.late > 40)) { console.log('troll failed', JSON.stringify(tr)); errs.push('troll'); }
  const el = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.hearts.length = 0; G.t = 200;
    const e = t.makeElite({ x: G.p.x + 600, y: G.p.y, r: 12, hp: 22, maxHp: 22, speed: 0, dmg: 9, xp: 2, color: '#6ee7b7', flash: 0, kind: 'ghoul' });
    G.enemies.push(e); t.render(); const big = { hp: e.hp, r: e.r }; e.hp = 0; t.update(0.016); const hearts = G.hearts.length;
    const orig = Math.random; Math.random = () => 0.01; G.enemies.length = 0; t.spawnEnemy(false); const spawned = !!(G.enemies[0] && G.enemies[0].elite);
    G.t = 100; G.enemies.length = 0; t.spawnEnemy(false); const early = !!(G.enemies[0] && G.enemies[0].elite); Math.random = orig;
    return { big, hearts, spawned, early };
  });
  if (el.big.hp !== 55 || el.big.r !== 16 || el.hearts < 1 || !el.spawned || el.early) { console.log('elite failed', JSON.stringify(el)); errs.push('elite'); }
  const ln = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.spawnAcc = -1e9; G.p.hp = G.p.maxHp = 1e9;
    t.startLane({ x: 1, y: 0 }); const banner = G.bannerText; for (let i = 0; i < 10; i++) t.update(0.1); t.render(); const warned = G.enemies.length;
    for (let i = 0; i < 10; i++) t.update(0.1); t.render(); const w = G.enemies.filter(e => e.lane); w.forEach(e => { e.hp = e.maxHp = 1e9; }); const x0 = w.length ? w[0].x : 0, y0 = w.length ? w[0].y : 0; t.update(0.1); t.update(0.1);
    const moved = w.length ? { dx: w[0].x - x0, dy: Math.abs(w[0].y - y0) } : null;
    for (let i = 0; i < 20; i++) t.update(0.1);
    G.t = 2 * 75 - 0.01; G.nextHorde = 150; G.events = 1; G.lane = null; t.update(0.02); const second = !!G.lane;
    return { banner, warned, n: w.length, moved, done: G.lane === null || second, second };
  });
  if (ln.banner !== 'SPIRIT STAMPEDE!' || ln.warned !== 0 || ln.n < 3 || !ln.moved || ln.moved.dx < 30 || ln.moved.dy > 10 || !ln.second) { console.log('swarm lane failed', JSON.stringify(ln)); errs.push('lane'); }
  // farming: chop a tree (wood + loot pulled in), plant a seed, trample, harvest a ripe crop, wood sells for gold
  const fm = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.spawnAcc = -1e9; G.nextHorde = G.nextBoss = 1e9;
    let tree = null; for (let gx = 1; gx < 40 && !tree; gx++) for (let gy = -5; gy < 5 && !tree; gy++) { const pr = t.propAt(gx, gy); if (pr && pr.kind === 'tree') tree = pr; }
    G.p.x = tree.x; G.p.y = tree.y; t.update(0.5); const chopping = !!G.chop && G.chop.kind === 'tree';
    for (let i = 0; i < 30; i++) t.update(0.1);
    t.render(); const cut = G.cut.has(tree.key), wood = G.wood, chopped = G.chopped;
    G.p.x = tree.x + 3000; G.p.y = tree.y; t.update(0.02);
    t.setSeeds(0); const noSeed = t.plant(); t.setSeeds(2); const planted = t.plant(); const tooClose = t.plant();
    const crop = G.crops[0]; t.update(1); t.render(); const grew = crop.age > 0.9;
    // trample: an enemy parked on a growing crop destroys it
    G.p.x += 300; t.update(0.02); t.setSeeds(1); t.plant(); const c2 = G.crops[1];
    G.enemies.push({ x: c2.x, y: c2.y, r: 9, hp: 1e9, maxHp: 1e9, speed: 0, dmg: 0, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' });
    for (let i = 0; i < 25; i++) t.update(0.1); const trampled = !G.crops.includes(c2); G.enemies.length = 0;
    // harvest a ripe golden crop: heal + XP gem + WELL FED
    crop.age = crop.grow; crop.golden = true; G.p.hp = 50; const xp0 = G.p.xp + G.p.lvl * 1000;
    G.p.x = crop.x; G.p.y = crop.y; t.update(0.02); t.render();
    const harvested = { hp: G.p.hp, n: G.harvests, gem: G.p.xp + G.p.lvl * 1000 > xp0, fed: G.p.fed > 0, gone: !G.crops.includes(crop) };
    G.state = 'play'; G.p.hp = 1e9; G.t = 599.99; t.update(0.05); t.render();
    return { chopping, cut, wood, chopped, noSeed, planted, tooClose, grew, trampled, harvested, gold: G.gold, kills: G.kills, t: G.t };
  });
  const fmGold = Math.round(fm.kills + Math.floor(fm.t / 10) + 200 + fm.wood);
  if (!fm.chopping || !fm.cut || fm.wood < 2 || fm.chopped !== 1 || fm.noSeed || !fm.planted || fm.tooClose || !fm.grew || !fm.trampled
    || fm.harvested.hp !== 90 || fm.harvested.n !== 1 || !fm.harvested.gem || !fm.harvested.fed || !fm.harvested.gone || fm.gold !== fmGold) { console.log('farming failed', JSON.stringify(fm)); errs.push('farm'); }
  const crops = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.spawnAcc = -1e9; G.nextHorde = G.nextBoss = 1e9;
    const orig = Math.random; Math.random = () => 0;
    const drops = {};
    for (const kind of ['tree', 'mush', 'grass']) { G.loot.length = 0; t.dropFarm({ kind, x: 100, y: 100 }); drops[kind] = G.loot.find(l => l.kind === 'seed')?.cropType; }
    Math.random = orig;
    G.w = {}; G.p.x = 3000; G.p.y = 3000; t.setSeeds(1, 'pumpkin'); G.seedTypes.berry = 1; G.seeds++;
    t.press('c'); const selected = G.seedType; t.plant(); const berry = G.crops[0]; berry.age = berry.grow; G.p.hp = 50; const xp0 = G.p.xp + G.p.lvl * 1000; t.update(0.02);
    const berryHarvest = { kind: berry.kind, hp: G.p.hp, xp: G.p.xp + G.p.lvl * 1000 > xp0 }; t.state = 'play';
    t.setSeeds(1, 'thorn'); t.plant(); const thorn = G.crops[0], foe = { x: thorn.x + 60, y: thorn.y, r: 10, hp: 100, maxHp: 100, speed: 0, dmg: 0, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' };
    G.p.x += 300; G.enemies.push(foe); t.update(0.05); const turret = foe.hp < 100;
    t.setSeeds(1, 'berry'); G.seedType = 'thorn'; t.touchUi = true; const b = t.nextSeedBtn();
    document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 100, pointerType: 'touch', clientX: b.x, clientY: b.y }));
    const touchCycle = G.seedType === 'berry' && t.hitNextSeed(b.x, b.y) && b.r * 2 >= 48; t.render(); t.touchUi = false;
    return { drops, selected, berryHarvest, turret, touchCycle };
  });
  if (crops.drops.tree !== 'thorn' || crops.drops.mush !== 'pumpkin' || crops.drops.grass !== 'berry' || crops.selected !== 'berry'
    || crops.berryHarvest.kind !== 'berry' || crops.berryHarvest.hp !== 50 || !crops.berryHarvest.xp || !crops.turret || !crops.touchCycle) { console.log('crop varieties failed', JSON.stringify(crops)); errs.push('cropvarieties'); }
  // Spend wood on scarecrow wards: affordable placement slows nearby foes, blocks stacking, and has a touch control.
  const wd = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.spawnAcc = -1e9; G.nextHorde = G.nextBoss = 1e9;
    G.p.x = 0; G.p.y = 0; G.wood = 2; const short = t.buildWard(); G.wood = 6; t.press('b');
    const spent = G.wood, built = G.wards.length, stacked = t.buildWard();
    const mk = x => ({ x, y: 0, r: 8, hp: 1000, maxHp: 1000, speed: 100, dmg: 0, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' });
    const near = mk(80), far = mk(240); G.enemies.push(near, far); t.update(0.05); t.render();
    G.p.x = 200; G.wood = 3; t.touchUi = true; const b = t.wardBtn(), size = b.r * 2, hit = t.hitWard(b.x, b.y);
    document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 99, pointerType: 'touch', clientX: b.x, clientY: b.y }));
    const mobile = G.wards.length; t.touchUi = false;
    return { short, spent, built, stacked, nearMove: 80 - near.x, farMove: 240 - far.x, size, hit, mobile, wood: G.wood };
  });
  if (wd.short || wd.spent !== 3 || wd.built !== 1 || wd.stacked || !(wd.nearMove < wd.farMove) || wd.size < 48 || !wd.hit || wd.mobile !== 2 || wd.wood !== 0) { console.log('ward failed', JSON.stringify(wd)); errs.push('ward'); }
  // Soul Garden: kills near a growing crop feed it, far kills don't; reaping a ripe crop bursts foes around it; dashing chops
  const sg = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.w = {}; G.enemies.length = 0; G.spawnAcc = -1e9; G.nextHorde = G.nextBoss = 1e9; G.p.hp = G.p.maxHp = 1e9;
    const mk = (x, y, o) => Object.assign({ x, y, r: 10, hp: 1000, maxHp: 1000, speed: 0, dmg: 5, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' }, o);
    G.p.x = 3000; G.p.y = 3000; t.setSeeds(1); t.plant(); const c = G.crops[0], a0 = c.age;
    G.enemies.push(mk(c.x + 60, c.y, { hp: 0 })); t.update(0.02); const fed = c.age - a0, souls = G.souls.length; t.render();
    const a1 = c.age; G.enemies.push(mk(c.x + 400, c.y, { hp: 0 })); t.update(0.02); const far = c.age - a1;
    c.age = c.grow; const foe = mk(c.x + 90, c.y), out = mk(c.x + 400, c.y); G.enemies.push(foe, out);
    G.p.x = c.x; G.p.y = c.y; t.update(0.02); t.render(); const burst = { near: foe.hp < 1000, far: out.hp === 1000, n: G.harvests };
    t.start(); const H = t.G; H.w = {}; H.enemies.length = 0; H.spawnAcc = -1e9;
    let tree = null; for (let gx = 1; gx < 60 && !tree; gx++) for (let gy = -5; gy < 5 && !tree; gy++) { const pr = t.propAt(gx, gy); const left = t.propAt(gx - 1, gy); if (pr && pr.kind === 'tree' && !left) tree = pr; }
    H.p.x = tree.x - 70; H.p.y = tree.y; H.p.face = { x: 1, y: 0 }; t.press('shift'); for (let i = 0; i < 12; i++) t.update(1 / 60);
    return { fed, souls, far, burst, dashCut: H.cut.has(tree.key), dashChops: H.dashChops || 0 };
  });
  if (!(sg.fed > 2.5) || sg.souls < 1 || sg.far > 0.1 || !sg.burst.near || !sg.burst.far || sg.burst.n !== 1 || !sg.dashCut || sg.dashChops < 1) { console.log('soul garden failed', JSON.stringify(sg)); errs.push('soulgarden'); }
  // new powers: Possession, Phantom Step, Thornseed; passives Rooted, Soul Eater, Green Thumb
  const np = await pg.evaluate(() => {
    const t = window.__tzs, o = {};
    const mk = (G, x, y, extra) => Object.assign({ x, y, r: 10, hp: 100, maxHp: 100, speed: 0, dmg: 5, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' }, extra);
    const fresh = (w) => { t.start(); const G = t.G; G.w = w; G.enemies.length = 0; G.spawnAcc = -1e9; G.nextHorde = G.nextBoss = 1e9; G.p.x = 3000; G.p.y = 3000; return G; };
    let G = fresh({ possess: 1 }); G.timers.possess = 0;
    const a = mk(G, G.p.x + 50, G.p.y, { dmg: 50 }), b = mk(G, G.p.x + 120, G.p.y); G.enemies.push(a, b); t.update(0.02);
    o.ally = !!a.ally && !b.ally; a.x = G.p.x; a.y = G.p.y; G.p.hurt = 0; const hp0 = G.p.hp; t.update(0.02); o.safe = G.p.hp === hp0;
    a.x = b.x - 18; a.y = b.y; for (let i = 0; i < 6; i++) t.update(0.05); o.allyHit = b.hp < 100; t.render();
    t.damage(a, 999); o.immune = a.hp > 0; const k0 = G.kills; a.ally = 0.01; t.update(0.05); o.expired = !G.enemies.includes(a) && G.kills === k0 + 1;
    G = fresh({ phantom: 1 }); G.timers.phantom = 99; t.press('shift'); o.decoy = G.decoys.length === 1 && G.p.dashCd < 2.5; const d = G.decoys[0];
    G.p.x += 600; const lure = mk(G, d.x + 60, d.y, { speed: 60, hp: 1000, maxHp: 1000 }); G.enemies.push(lure); t.update(0.2); o.lured = lure.x < d.x + 60; t.render();
    d.t = 0.01; t.update(0.02); o.decoyBurst = lure.hp < 1000 && G.decoys.length === 0;
    G = fresh({ thorn: 1 }); G.timers.thorn = 0; G.p.hp = G.p.maxHp = 1e9; t.update(0.02); o.bramble = G.brambles.length === 1; const br = G.brambles[0];
    const th = mk(G, br.x, br.y, { hp: 1000, maxHp: 1000 }); G.enemies.push(th); for (let i = 0; i < 10; i++) t.update(0.06); o.thorned = th.hp < 1000 && th.slow > 0; t.render();
    G.enemies.length = 0; G.brambles.length = 0; G.p.x += 300; t.setSeeds(1); t.plant(); const cr = G.crops[0]; G.p.x += 300; G.timers.thorn = 99;
    const tr = mk(G, cr.x, cr.y, { hp: 1000, maxHp: 1000 }); G.enemies.push(tr); t.update(0.3); o.thornCrop = tr.hp < 1000;
    const pick = (k) => { t.state = 'levelup'; t.G.choices = [{ kind: 'p', k, lvl: 1 }]; t.G.lvlT = 1; t.press('1'); };
    G = fresh({}); pick('rooted'); G.p.hp = G.p.maxHp = 1000; G.p.hurt = 0; G.enemies.push(mk(G, G.p.x, G.p.y, { dmg: 50 })); t.update(0.02); o.rooted = 1000 - G.p.hp;
    G = fresh({}); pick('soul'); G.p.hp = 50; G.enemies.push(mk(G, G.p.x + 200, G.p.y, { hp: 0 })); t.update(0.02); o.soulEat = G.p.hp > 50;
    G = fresh({}); pick('green'); t.setSeeds(1); t.plant(); t.update(1); o.green = G.crops[0].age;
    return o;
  });
  if (!np.ally || !np.safe || !np.allyHit || !np.immune || !np.expired || !np.decoy || !np.lured || !np.decoyBurst || !np.bramble || !np.thorned || !np.thornCrop || np.rooted !== 44 || !np.soulEat || !(np.green > 1.25)) { console.log('new powers failed', JSON.stringify(np)); errs.push('powers'); }
  const pbtn = await pg.evaluate(() => { const t = window.__tzs; t.touchUi = true; t.start(); t.setSeeds(1); t.render(); const b = t.plantBtn(), d = t.dashBtn(); const r = { d: b.r * 2, hit: t.hitPlant(b.x, b.y), apart: Math.hypot(b.x - d.x, b.y - d.y) > b.r + d.r }; t.touchUi = false; return r; });
  if (pbtn.d < 48 || !pbtn.hit || !pbtn.apart) { console.log('plant button failed', JSON.stringify(pbtn)); errs.push('plantbtn'); }
  const chs = await pg.evaluate(() => {
    const t = window.__tzs, out = {}; t.state = 'title';
    for (let i = 0; i < 6; i++) { t.render(); t.start(); const G = t.G; out[Object.keys(G.w)[0]] = Math.round(G.p.speed); t.state = 'title'; t.press('arrowright'); }
    t.state = 'title'; t.press('arrowleft'); t.start(); const G = t.G; G.enemies.length = 0; G.timers.zap = 0;
    const mk = (dx) => ({ x: G.p.x + dx, y: G.p.y, r: 10, hp: 1000, maxHp: 1000, speed: 0, dmg: 0, xp: 1, color: '#a78bfa', flash: 0, kind: 'bat' });
    G.enemies.push(mk(100), mk(120)); t.update(0.02);
    t.state = 'title'; t.press('arrowright'); // back to the first character
    return { out, splash: G.p.zapSplash, hurt: G.enemies.filter(e => e.hp < 1000).length };
  });
  if (chs.out.mine !== 126 || chs.out.zap !== 140 || chs.splash !== 40 || chs.hurt !== 2) { console.log('characters failed', JSON.stringify(chs)); errs.push('chars'); }
  const fr = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.shots.length = 0; G.w.frost = 1; G.timers.frost = 0;
    t.update(0.02); const shards = G.shots.filter(s => s.frost);
    const e = { x: 0, y: 0, r: 10, hp: 500, maxHp: 500, speed: 0, dmg: 0, xp: 1, color: '#fff', flash: 0, kind: 'bat' };
    // place the enemy on a live shard before the next update so the shard hits it deterministically
    const s = shards[0]; e.x = s.x + s.vx * 0.02; e.y = s.y + s.vy * 0.02; G.enemies.push(e);
    t.update(0.02); t.render();
    // a longer existing slow (e.g. from a stronger effect) must not be shortened by a frost hit
    G.shots.length = 0; G.enemies.length = 0; const e2 = { x: 0, y: 0, r: 10, hp: 500, maxHp: 500, speed: 0, dmg: 0, xp: 1, color: '#fff', flash: 0, kind: 'bat', slow: 3 };
    G.timers.frost = 0; t.update(0.02); const s2 = G.shots.find(s => s.frost);
    e2.x = s2.x + s2.vx * 0.02; e2.y = s2.y + s2.vy * 0.02; G.enemies.push(e2);
    const slowBefore = e2.slow; t.update(0.02); t.render();
    // evolve path: maxed frost + maxed Rooted passive opened by a boss chest -> level 8 (EVO)
    G.enemies.length = 0; G.shots.length = 0; G.w.frost = 6; G.pa.rooted = 5; G.texts.length = 0;
    G.chests.length = 0; G.chests.push({ x: G.p.x, y: G.p.y, dead: false }); t.update(0.02);
    return { n: shards.length, slow: e.slow, hp: e.hp, slowBefore, slowKept: e2.slow, e2hp: e2.hp, evoLvl: G.w.frost, evoText: G.texts.some(x => /EVOLVED/.test(x.s)) };
  });
  // the hit must land in the same tick, and must not shorten the existing slow (only one tick of decay allowed)
  const frOk = fr.n === 4 && fr.slow > 0 && fr.hp < 500 && fr.e2hp < 500 && fr.slowKept > 1.5 && fr.slowKept >= fr.slowBefore - 0.021;
  const evoOk = fr.evoLvl === 8 && fr.evoText;
  if (!frOk || !evoOk) { console.log('frost failed', JSON.stringify(fr)); errs.push('frost'); }
  const mn = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.w.mine = 1;
    t.update(0.02); const placed = G.mines.length; G.mines[0].age = 1;
    const e = { x: G.mines[0].x + 5, y: G.mines[0].y, r: 10, hp: 500, maxHp: 500, speed: 0, dmg: 0, xp: 1, color: '#fff', flash: 0, kind: 'bat' };
    G.enemies.push(e); t.update(0.02); t.render();
    return { placed, hp: e.hp, left: G.mines.length };
  });
  if (mn.placed !== 1 || mn.hp >= 500) { console.log('mine failed', JSON.stringify(mn)); errs.push('mine'); }
  // enemy ground shadows: drawImage calls are groundShadow + sprite per enemy plus 1 for the player sprite.
  // Expect 1 player + 40 on-screen enemies (2 each) + a boss (2; outside-margin one culled) (r 34) whose centre is inside the 160px cull margin; a boss outside the margin and 40 far enemies are culled.
  const sh = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.w.mine = 0;
    const cx = G.cam.x + 450, cy = G.cam.y + 300;
    const mk = (x, y, r) => ({ x, y, r, hp: 999, maxHp: 999, speed: 0, dmg: 0, xp: 1, color: '#fff', flash: 0, kind: 'bat' });
    for (let i = 0; i < 40; i++) G.enemies.push(mk(cx + (i % 8) * 50 - 175, cy + ((i / 8) | 0) * 50 - 100, 12));
    for (let i = 0; i < 40; i++) G.enemies.push(mk(cx + 3000 + i * 10, cy, 12));
    G.enemies.push(mk(G.cam.x - 150, cy, 34)); // boss-size, inside margin -> drawn
    G.enemies.push(mk(G.cam.x - 200, cy, 34)); // boss-size, outside margin -> culled
    const C = CanvasRenderingContext2D.prototype, orig = C.drawImage; let n = 0;
    C.drawImage = function (...a) { if (!(a[0].width === 6 && a[0].height === 8)) n++; // glyphs (pixel font) are not counted
      return orig.apply(this, a); };
    window.__tzsNoProps = window.__tzsNoFog = true; // props, fog banks and the vignette are also drawImage calls; exclude them here
    try { t.render(); } finally { C.drawImage = orig; window.__tzsNoProps = window.__tzsNoFog = false; }
    return { expected: 83, drawn: n };
  });
  if (sh.drawn !== sh.expected) { console.log('shadow cull failed', JSON.stringify(sh)); errs.push('shadow-cull'); }
  // sprite pipeline: every sprite bakes with the expected size and frame count (plus flip + hit-flash copies)
  const EXPECT = { player: { size: 16, idle: 2, walk: 4 }, boss: { size: 32, walk: 2 }, gem: { size: 8, idle: 1 }, heart: { size: 8, idle: 1 }, chest: { size: 8, idle: 1 }, bolt: { size: 8, idle: 1 }, orb: { size: 8, idle: 1 }, mine: { size: 8, idle: 1 }, boom: { size: 8, idle: 1 }, bomb: { size: 8, idle: 1 }, ice: { size: 8, idle: 1 }, vac: { size: 8, idle: 1 }, grass: { size: 8, idle: 1 }, seed: { size: 8, idle: 1 }, wood: { size: 8, idle: 1 }, sprout: { size: 8, idle: 1 }, crop: { size: 8, idle: 1 }, tree: { size: 16, idle: 1 }, rock: { size: 16, idle: 1 }, mush: { size: 16, idle: 1 }, deadtree: { size: 16, idle: 1 }, grave: { size: 16, idle: 1 }, cross: { size: 16, idle: 1 }, pumpkin: { size: 16, idle: 1 } };
  for (const n of ['mage', 'knight', 'druid', 'rogue', 'pyro', 'storm']) EXPECT['player_' + n] = { size: 16, idle: 2, walk: 4 };
  for (const n of ['bat', 'ghoul', 'imp', 'brute', 'golem', 'wisp', 'bloat', 'minibloat', 'dasher', 'troll']) EXPECT[n] = { size: 16, walk: 2 };
  const fontBad = await pg.evaluate(() => { const S = window.TZS_SPRITES, bad = []; for (const k in S.FONT) { const r = S.FONT[k].split('/'); if (r.length !== 7 || r.some(x => x.length !== 5)) bad.push(k); if (S.glyphImg(k, '#fff').width !== 6) bad.push(k + ':bake'); } for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:!?-+%/()<>=') if (!S.FONT[ch]) bad.push('missing ' + ch); return bad; });
  if (fontBad.length) { console.log('font failed', fontBad); errs.push('font'); }
  const spr = await pg.evaluate((EXPECT) => {
    const S = window.TZS_SPRITES, bad = [];
    for (const n in EXPECT) if (!S.baked[n]) bad.push('missing ' + n);
    for (const n in S.baked) {
      const s = S.baked[n], e = EXPECT[n];
      if (!e) { bad.push('unexpected sprite ' + n); continue; }
      if (s.size !== e.size) bad.push(n + ' size ' + s.size);
      for (const a in s.anims) {
        const an = s.anims[a];
        if (an.frames.length !== e[a]) bad.push(n + '.' + a + ' frames ' + an.frames.length);
        for (const list of [an.frames, an.flip, an.flash]) for (const c of list) if (c.width !== e.size || c.height !== e.size) bad.push(n + '.' + a + ' canvas ' + c.width + 'x' + c.height);
      }
    }
    return bad;
  }, EXPECT);
  const nt = await pg.evaluate(() => window.TZS_SPRITES.tiles.length);
  if (nt !== 12) { console.log('tiles', nt); errs.push('tiles'); }
  if (spr.length) { console.log('sprites failed', JSON.stringify(spr)); errs.push('sprites'); }
  // level-up reroll: one free per run, R swaps the cards, none left means no change; each Luck level adds one
  const rr = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G;
    const start = G.rerolls;
    t.state = 'levelup'; G.choices = [{ kind: 'p', k: 'might', lvl: 1 }];
    const before = G.choices; t.press('r');
    const swapped = G.choices !== before && G.choices.length === 3, after = G.rerolls;
    const held = G.choices; t.press('r');
    const unchanged = G.choices === held && G.rerolls === 0 && t.state === 'levelup';
    G.choices = [{ kind: 'p', k: 'luck', lvl: 1 }]; t.press('1');
    return { start, swapped, after, unchanged, luck: G.rerolls };
  });
  if (rr.start !== 1 || !rr.swapped || rr.after !== 0 || !rr.unchanged || rr.luck !== 1) { console.log('reroll failed', JSON.stringify(rr)); errs.push('reroll'); }
  // touch title screen: arrows cycle characters, hard toggles, upgrades buy, start button starts
  const tt = await pg.evaluate(() => {
    const t = window.__tzs, out = {}; localStorage.setItem('tzs_gold', 100); localStorage.removeItem('tzs_meta'); localStorage.setItem('tzs_char', 0);
    t.state = 'title'; const L = t.titleLayout(), c = r => [r.x + r.w / 2, r.y + r.h / 2];
    const ch0 = t.charIdx; out.right = t.titleTap(...c(L.right)); out.moved = t.charIdx !== ch0; t.titleTap(...c(L.left)); out.back = t.charIdx === ch0;
    const h0 = t.hard; t.titleTap(...c(L.hard)); out.hard = t.hard !== h0; t.titleTap(...c(L.hard));
    t.titleTap(...c(L.meta[0])); out.gold = +localStorage.getItem('tzs_gold');
    t.render(); out.none = t.titleTap(1, 1); out.stillTitle = t.state === 'title';
    out.start = t.titleTap(...c(L.start)); out.state = t.state;
    const all = [L.left, L.right, L.start, L.hard, ...L.meta]; out.inView = all.every(r => r.y >= 0 && r.y + r.h <= innerHeight && r.x >= 0 && r.x + r.w <= innerWidth); out.minH = Math.min(...all.map(r => r.h));
    return out;
  });
  if (!tt.moved || !tt.back || !tt.hard || tt.gold !== 80 || tt.none !== null || !tt.stillTitle || tt.start !== 'start' || tt.state !== 'play' || !tt.inView || tt.minH < 44) { console.log('title touch failed', JSON.stringify(tt)); errs.push('titletouch'); }
  // level-up moment: taps are ignored while the cards slide in, keys still pick; timer advances in frame()
  const lm = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.choices = [{ kind: 'p', k: 'might', lvl: 1 }, { kind: 'p', k: 'luck', lvl: 1 }, { kind: 'p', k: 'haste', lvl: 1 }]; t.state = 'levelup'; G.lvlT = 0.05;
    const r = t.choiceRects()[0]; t.press('tap', { clientX: r.x + 10, clientY: r.y + 10 }); const guarded = t.state === 'levelup';
    t.render(); G.lvlT = 1; t.press('tap', { clientX: r.x + 10, clientY: r.y + 10 }); return { guarded, picked: t.state === 'play' && !!G.pa.might };
  });
  if (!lm.guarded || !lm.picked) { console.log('levelup moment failed', JSON.stringify(lm)); errs.push('lvlmoment'); }
  // touch: dash follows the stick direction; a second finger (dash/pause) never moves or releases the stick
  const td = await pg.evaluate(() => {
    const t = window.__tzs; t.touchUi = true; t.start(); t.setTouch(null); const G = t.G; G.enemies.length = 0; G.p.face = { x: 1, y: 0 };
    const cv = document.getElementById('c'), ev = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', bubbles: true }));
    ev('pointerdown', 1, 100, 300); ev('pointermove', 1, 100, 240); // stick: straight up
    t.update(0.02);
    const b = t.dashBtn(), x0 = G.p.x, y0 = G.p.y;
    ev('pointerdown', 2, b.x, b.y); ev('pointermove', 2, b.x + 5, b.y + 5); ev('pointerup', 2, b.x + 5, b.y + 5);
    t.update(0.05);
    const out = { dashDx: G.p.x - x0, dashDy: G.p.y - y0, cd: G.p.dashCd };
    const y1 = G.p.y; t.update(0.3); out.stillMoving = G.p.y < y1 - 5; // stick survived the dash finger lifting
    ev('pointerup', 1, 100, 240);
    const pb = t.pauseBtn(); ev('pointerdown', 3, pb.x + 20, pb.y + 20); out.paused = t.state; ev('pointerup', 3, 0, 0);
    const pr = t.pauseRects(); t.render(); ev('pointerdown', 4, pr.resume.x + 10, pr.resume.y + 10); out.resumed = t.state; ev('pointerup', 4, 0, 0);
    t.state = 'pause'; ev('pointerdown', 5, pr.menu.x + 10, pr.menu.y + 10); out.menu = t.state; ev('pointerup', 5, 0, 0);
    t.touchUi = false; return out;
  });
  if (!(td.dashDy < -20) || Math.abs(td.dashDx) > 3 || !(td.cd > 0) || !td.stillMoving || td.paused !== 'pause' || td.resumed !== 'play' || td.menu !== 'title') { console.log('touch dash/pause failed', JSON.stringify(td)); errs.push('touchdash'); }
  // first level-up offers three distinct unowned weapons
  const fp = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.p.lvl = 2;
    const c = t.rollChoices(); return { n: c.length, ok: c.every(x => x.kind === 'w' && !G.w[x.k]), uniq: new Set(c.map(x => x.k)).size };
  });
  if (fp.n !== 3 || !fp.ok || fp.uniq !== 3) { console.log('first levelup failed', JSON.stringify(fp)); errs.push('firstlevelup'); }
  // level-up cards: every weapon and passive description fits the 300px card in at most two lines at 2x
  // (a longer one would drop to the tiny 1x font)
  const cardBad = await pg.evaluate(() => {
    const t = window.__tzs, bad = [];
    for (const d of [...Object.values(t.WEAPONS), ...Object.values(t.PASSIVES)]) if (t.wrapLines(d.desc, 280, 2).length > 2) bad.push(d.name);
    return bad;
  });
  if (cardBad.length) { console.log('card text failed', cardBad); errs.push('cards'); }
  // hit feedback: default knockback pushes non-bosses away from the player; bosses hold; lethal hits pop extra particles
  const hf = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.parts.length = 0;
    const mk = (boss) => ({ x: G.p.x + 100, y: G.p.y, r: 12, hp: 100, maxHp: 100, speed: 0, dmg: 5, xp: 1, color: '#fff', flash: 0, kind: 'ghoul', boss });
    const a = mk(false), b = mk(true); t.damage(a, 1); t.damage(b, 1);
    G.parts.length = 0; const c = mk(false); c.hp = 1; t.damage(c, 50); const pop = G.parts.length;
    return { da: a.x - (G.p.x + 100), db: b.x - (G.p.x + 100), pop };
  });
  if (!(hf.da > 3) || hf.db !== 0 || hf.pop < 8) { console.log('hit feedback failed', JSON.stringify(hf)); errs.push('hitfx'); }
  // best build memory: a new best run stores its weapon list for the end screen
  const bbm = await pg.evaluate(() => {
    const t = window.__tzs; localStorage.setItem('tzs_best', '5'); localStorage.removeItem('tzs_bestbuild'); t.start(); const G = t.G;
    G.t = 30; G.p.hp = 0; t.update(0.016); t.render(); const stored = localStorage.getItem('tzs_bestbuild');
    t.start(); t.G.t = 10; t.G.p.hp = 0; t.update(0.016); t.render();
    return { stored, newBest: t.G.newBest };
  });
  if (!bbm.stored || bbm.newBest) { console.log('best build failed', JSON.stringify(bbm)); errs.push('bestbuild'); }
  // hit feedback 2: heavy hits (elite/boss/30+) get big gold numbers; killing an elite sets a hit-stop
  const hf2 = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.texts.length = 0; G.hitstop = 0;
    const mk = (o) => Object.assign({ x: G.p.x + 100, y: G.p.y, r: 12, hp: 100, maxHp: 100, speed: 0, dmg: 5, xp: 1, color: '#fff', flash: 0, kind: 'ghoul' }, o);
    t.damage(mk({}), 1); const small = G.texts[G.texts.length - 1].big;
    t.damage(mk({}), 40); const heavy = G.texts[G.texts.length - 1].big;
    t.damage(mk({ elite: true, hp: 1 }), 5);
    return { small, heavy, stop: G.hitstop };
  });
  if (hf2.small || !hf2.heavy || !(hf2.stop > 0)) { console.log('hit feedback 2 failed', JSON.stringify(hf2)); errs.push('hitfx2'); }
  // pacing: spawn rate spikes at 5:00, then eases (relief) before ramping again; banner announces the surge
  const pc = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; const at = (s) => { G.t = s; return t.spawnRate(); };
    const before = at(299), spike = at(305), relief = at(345), later = at(400);
    G.t = 299.99; G.enemies.length = 0; G.p.hp = G.p.maxHp = 1e9; t.update(0.02);
    return { before, spike, relief, later, banner: G.bannerText };
  });
  if (!(pc.spike > pc.before * 1.4) || !(pc.relief < pc.before) || !(pc.later > pc.relief) || pc.banner !== 'THE WITCHING HOUR!') { console.log('pacing failed', JSON.stringify(pc)); errs.push('pacing'); }
  // difficulty pass 2: wraith unlocks at 5:00; titan climax boss at 9:00 telegraphs a slam, then hits
  const cl = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.p.hp = G.p.maxHp = 1e9;
    G.t = 299; G.enemies.length = 0; for (let i = 0; i < 300; i++) t.spawnEnemy(false); const early = G.enemies.some(e => e.kind === 'wraith');
    G.t = 301; G.enemies.length = 0; for (let i = 0; i < 400; i++) t.spawnEnemy(false); const late = G.enemies.some(e => e.kind === 'wraith');
    t.start(); const H = t.G; H.p.hp = H.p.maxHp = 1e9; H.t = 539.99; H.nextBoss = 1e9; H.enemies.length = 0; t.update(0.02);
    const ti = H.enemies.find(e => e.titan); if (!ti) return { early, late, titan: false };
    ti.x = H.p.x + 2000; ti.y = H.p.y; ti.st = 0; t.update(0.02); const warned = !!ti.slam; t.render();
    ti.slam.t = 0.01; ti.slam.x = H.p.x; ti.slam.y = H.p.y; H.p.hurt = 0; const hp0 = H.p.hp; t.update(0.05);
    return { early, late, titan: true, warned, hit: H.p.hp < hp0, cleared: !ti.slam };
  });
  if (cl.early || !cl.late || !cl.titan || !cl.warned || !cl.hit || !cl.cleared) { console.log('climax failed', JSON.stringify(cl)); errs.push('climax'); }
  // Harvest Moon: one crop/seed windfall at 4:00, then a delayed horde; resets each run.
  const moon = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G;
    G.p.hp = G.p.maxHp = 1e9; G.farmHint = true; G.nextHorde = G.nextBoss = 1e9;
    G.w = {}; G.enemies.length = 0;
    G.crops = ['pumpkin', 'berry', 'thorn'].map((kind, i) => ({ kind, x: 100 + i * 40, y: 0, age: i, grow: 30, hp: 2, fireT: 0 }));
    let grass = 0;
    for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) {
      const pr = t.propAt(x, y); if (pr && pr.kind === 'grass') grass++;
    }
    G.t = 239.9; t.update(0.01); const early = !!G.harvestMoon;
    G.t = 239.99; t.update(0.02); t.render();
    const ripe = G.crops.every(c => c.age >= c.grow), seeds = G.loot.length;
    const banner = G.bannerText, due = G.harvestHordeAt;
    const count = () => G.enemies.length;
    G.spawnAcc = -1e6; G.enemies.length = 0; t.update(0.01);
    const once = G.loot.length === seeds && G.harvestHordeAt === due;
    G.t = due - 0.02; t.update(0.01); const before = count();
    G.t = due - 0.005; t.update(0.01); const after = count();
    G.enemies.length = 0; t.update(0.01); const repeated = count();
    t.start(); const reset = !t.G.harvestMoon && !t.G.harvestHordeAt;
    return { early, ripe, grass, seeds, banner, once, before, after, repeated, reset };
  });
  if (moon.early || !moon.ripe || !moon.grass || moon.seeds !== moon.grass || !moon.banner.startsWith('HARVEST MOON!') || !moon.once || moon.before || !moon.after || moon.repeated || !moon.reset) { console.log('harvest moon failed', JSON.stringify(moon)); errs.push('harvestmoon'); }
  await pg.setViewportSize({ width: 3840, height: 2160 });
  const moon4k = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G;
    G.farmHint = true; G.w = {}; G.p.hp = G.p.maxHp = 1e9;
    G.nextBoss = G.nextHorde = 1e9; G.spawnAcc = -1e6;
    G.t = 239.99; t.update(0.02);
    G.t = G.harvestHordeAt; t.update(0.01);
    return G.enemies.length;
  });
  if (moon4k !== 32) { console.log('4K harvest horde failed', moon4k); errs.push('harvest4k'); }
  await pg.setViewportSize({ width: 900, height: 600 });
  // night lighting: light map punches a hole per light; tint drifts indigo -> blood moon (9:00) -> dawn (10:00)
  const lt = await pg.evaluate(() => {
    const t = window.__tzs; t.start(); const G = t.G; G.enemies.length = 0; G.crops.length = 0;
    t.render(); const base = t.lights;
    t.setSeeds(1); t.plant(); G.crops[0].age = G.crops[0].grow; t.render();
    const [a, m, d] = [0, 540, 600].map(x => t.nightTint(x));
    return { base, crop: t.lights - base, night: a[2] > a[0], blood: m[0] > m[2] * 2, dawn: d[3] < a[3] && d[3] < m[3] };
  });
  if (lt.base < 1 || lt.crop < 1 || !lt.night || !lt.blood || !lt.dawn) { console.log('lighting failed', JSON.stringify(lt)); errs.push('lighting'); }
  // Deterministic audio graph: no autoplay, two drone voices, occasional bell, lifecycle cleanup.
  const ap = await b.newPage();
  await ap.addInitScript(() => {
    window.requestAnimationFrame = () => {};
    window.audioVoices = [];
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    window.AudioContext = class {
      constructor() { window.testAudio = this; this.state = 'suspended'; this.currentTime = 1; this.destination = {}; }
      resume() { this.state = 'running'; return Promise.resolve(); }
      createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
      createOscillator() {
        const o = { frequency: param(), connect() {}, disconnect() {}, start() {}, stop(at) { if (at === undefined) { this.stopped = true; if (this.onended) this.onended(); } } };
        window.audioVoices.push(o); return o;
      }
    };
  });
  await ap.goto('file://' + path.resolve(__dirname, '../index.html'));
  const audio = await ap.evaluate(() => {
    const t = window.__tzs, out = {};
    const key = k => dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    const drones = () => audioVoices.filter(o => [55, 82.5].includes(o.frequency.value) && !o.stopped).length;
    out.autoplay = audioVoices.length === 0;
    key('Enter'); out.drone = drones() === 2;
    key('x'); out.reuse = drones() === 2;
    t.G.t = 18; key('x');
    out.bell = audioVoices.filter(o => [220, 587].includes(o.frequency.value)).length === 2 && t.G.nextBell >= 46 && t.G.nextBell < 60;
    const count = audioVoices.length; key('x'); out.noRepeat = count === audioVoices.length;
    key('m'); out.mute = drones() === 0; key('m'); out.unmute = drones() === 2;
    key('p'); out.pause = drones() === 0; key('p'); out.resume = drones() === 2;
    testAudio.state = 'interrupted'; key('x'); out.interrupted = testAudio.state === 'running' && drones() === 2;
    t.state = 'levelup'; key('x'); out.levelup = drones() === 0;
    t.state = 'dead'; key('x'); out.dead = drones() === 0;
    key('Enter'); out.restart = t.G.nextBell === 18 && drones() === 2;
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    out.hidden = drones() === 0 && t.state === 'pause';
    return out;
  });
  if (Object.values(audio).some(v => !v)) { console.log('ambience failed', audio); errs.push('ambience'); }
  await ap.close();
  // sprite-sheet review page renders without errors
  const sheetErrs = [];
  const sp = await b.newPage({ viewport: { width: 390, height: 844 } });
  sp.on('pageerror', e => sheetErrs.push(e.message));
  await sp.goto('file://' + path.resolve(__dirname, '../index.html') + '?sprites=1');
  await sp.waitForTimeout(200);
  if (sheetErrs.length) { console.log('sprite sheet failed', JSON.stringify(sheetErrs)); errs.push('sheet'); }
  console.log(JSON.stringify(r), errs);
  await b.close();
  if (errs.length || r.kills < 1) process.exit(1);
})();
