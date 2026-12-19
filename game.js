'use strict';
// The Giant Mole, for one player. All times are in seconds, all places in the room's own pixels.
const GAME = (() => {
  const E = ENG, R = ROOM, [PX, PY] = DATA.pit, PIT = DATA.pitDepth, EDGE = DATA.edge, rnd = Math.random;
  const pick = a => a[Math.floor(rnd() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- numbers to play with
  const HAZE = 16;                                                  // the brown haze over the room during the fight, in percent: 0 is none, 10 is hardly there, 25 is strong
  const COUNT = 59, HEALTH = 40, THROW = 1.3, WARN = 1.7, STAY = 3.4, DIRT = 5, RED = 4.6;                   // health for one player
  // the phases in order: until which share of his health, and what comes next. Underground, the break and the worms end by themselves, berserk when he is beaten.
  // The worms come right after the dust: it has made him hungry, the room is clear again, and what he eats makes the last hunt longer
  const PLAN = { hunt: [.70, 'under'], under: [0, 'hunt2'], hunt2: [.50, 'rest'], rest: [0, 'dust'], dust: [.20, 'worms'], worms: [0, 'hunt3'], hunt3: [.10, 'berserk'], berserk: [0] };
  const REST = 5, FAST = 1.4, WAVES = 3, TOUGH = .75, MOLE = 1, RAGE = 2, HAND = 1;                     // the break: seconds he is gone; underground his young warn for 1.4 s, three waves; berserk: what a plain hit still does; hearts for a young mole, for one while he is berserk, and for his own hand
  const CLEAR = 10, WORMS = 6, CRAWL = 4.9, GULP = 1, XP = [2000, 3000], REACH = 5, HEARTS = 3, DAZED = 2.5, OUT = 6, CLOSE = 1.5;                     // seconds on the ground after a hit, and after the one that takes his last heart
  const EVERY = { hunt: 7, dust: 7.5, berserk: 5.5, under: 3 };                                // seconds between one young mole and the next, and between the waves underground: time to stand still and throw
  const NOSE = [PX - 49, PY - 9], FACE = [PX - 9, PY - 24];
  const SHOP = { hole: [150, 50, 'credits', 'Credits'], hat: [1000, 50, 'stamps', 'Stamps'], apron: [1500, 50, 'stamps', 'Stamps'], boots: [500, 50, 'stamps', 'Stamps'] };   // Gnarled Roots, and how many of what else
  const PETE = DATA.pete;                                          // in front of the logs, well away from the mole
  const S = { T: 0, mode: 'idle', phase: null, hp: HEALTH, hearts: HEARTS, roots: 0, stamps: 200, credits: 100, wear: {}, own: {}, note: null, safe: false, speed: 1 };
  const P = { tile: [2, 4], x: 0, y: 0, dir: 2, path: [], move: null, then: null, want: null, thr: null, stun: 0, grab: 0, blind: 0 };
  let mole, hills = [], worms = [], clouds = [], parts = [], floats = [], shocks = [], later = [], fog, gloom = 0, grill, saved = 0, mouse = [-1, -1], hot = [], held = null;
  const shop = { open: false, sel: 'hole', x: 150, y: 100, w: 366, say: '', till: 0 }, CL = DATA.clothes, clothes = { open: false, on: { hat: 1, apron: 1, boots: 1 }, dir: 2, x: 526, y: 20, w: CL.size[0] + 4 }, info = { open: false, down: false };
  const cue = k => { if (S.cue) S.cue(k); };                          // a small sound (sound.js)
  const at = (s, f, tag) => later.push({ t: S.T + s, f, tag }), drop = tag => { later = later.filter(e => e.tag !== tag); };

  function openHills() { hills.forEach(h => h.open && h.tiles.forEach(t => R.close(t, -1))); hills = []; drop('hill'); }
  function reset() { // the room as it is before a hunt
    openHills(); Object.assign(S, { hp: HEALTH, hearts: HEARTS, phase: null });
    mole = { up: false, rise: 99, from: 99, to: 99, t0: 0, len: 1, red: 0, dirt: 0, slam: null, arms: -9, beaten: false, hit: -9, struck: -9 };
    worms = []; clouds = []; later = []; fog = { a: 0, to: 0, mask: null, key: '' }; grill = { d: 0, t0: 0, way: 0 }; shocks = []; saved = 0; P.want = null; P.thr = null; P.stun = 0;
  }

  // ---------------------------------------------------------------- the player
  const here = () => P.move ? ((S.T - P.move.t0) / P.move.len < .5 ? P.move.from : P.move.to) : P.tile;
  function go(ok, aim, then = null) { // walk to the nearest tile that is ok. In the middle of a step he first finishes that step, as in the hotel
    const from = P.move ? P.move.to : P.tile, way = R.path(from, ok, aim);
    if (!way) return false;
    P.path = way; P.then = then; P.goal = { ok, aim };
    if (!way.length && !P.move && then) { P.then = null; then(); }
    return true;
  }
  function walk() {
    if (P.move) {
      const k = (S.T - P.move.t0) / P.move.len, [a, b] = R.mid(...P.move.from), [c, d] = R.mid(...P.move.to);
      if (k < 1) { P.x = a + (c - a) * k; P.y = b + (d - b) * k; return; }
      P.tile = P.move.to; [P.x, P.y] = [c, d]; P.start = P.move.t0 + P.move.len; P.move = null;
    }
    if (S.T < P.stun) { P.path = []; P.then = null; return; }
    if (P.path.length) {
      if (!R.steps(...P.tile).some(t => R.same(t, P.path[0]))) { // something came up on his way: look for another way
        const { ok, aim } = P.goal; if (!go(ok, aim, P.then)) { P.path = []; P.then = null; } if (!P.path.length) return;
      }
      const n = P.path.shift(), t0 = P.start && S.T - P.start < .2 ? P.start : S.T;
      P.move = { from: P.tile, to: n, t0, len: .5 }; P.dir = R.look(...R.mid(...P.tile), ...R.mid(...n)); if (P.thr && !thrown()) P.thr = null;
    } else if (P.then) { const f = P.then; P.then = null; f(); }
  }
  const thrown = () => (S.T - P.thr.t0) / THROW > .3;
  const far = t => Math.max(Math.abs((t[0] + t[1]) / 2 - 4.5), Math.abs((t[1] - t[0]) / 2 + 4.5)) - 1.5, near = t => far(t) <= REACH;      // how many tiles from the edge of his hole
  const opened = c => S.T < c.from ? 0 : S.T < c.till ? Math.min(1, (S.T - c.from) / .6) : Math.max(0, 1 - (S.T - c.till) / .8);
  const sight = () => S.phase !== 'dust' || fog.a < .4 || clouds.some(c => opened(c) > .5);
  const target = () => mole.up && mole.rise === 0 && S.hp > 0 && S.phase !== 'worms';
  function attack(nose) { // one click is one throw. Click a little too early and he throws as soon as he can
    if (S.T < P.stun || P.thr && (S.T - P.thr.t0) / THROW < .75) return;
    P.want = { nose }; if (P.path.length) { P.path = []; P.then = null; }
  }
  function throwing() {
    if (P.thr) { const c = (S.T - P.thr.t0) / THROW; if (c >= .62 && !P.thr.hit) { P.thr.hit = true; land(P.thr); } if (P.thr && c >= 1) P.thr = null; }
    if (P.thr || !P.want || P.move || P.path.length || S.T < P.stun || S.mode !== 'fight') return;
    const { nose } = P.want, why = !target() ? '' : !near(P.tile) ? 'Too far away!' : !sight() ? "Can't see him!" : 'ok'; P.want = null; P.dir = R.look(P.x, P.y, PX, PY);
    if (why === 'ok') P.thr = { t0: S.T, nose: nose && !!mole.red, n: Math.floor(rnd() * 3) }; else if (why && S.T >= P.blind) { P.blind = S.T + 1; say(P.x, P.y - 62, why, 'ffe83a', '5e2f0a'); }
  }
  function land(w) { // the compost arrives
    const [x, y] = w.nose ? NOSE : FACE; burst(x, y, 4, 34, 16, 'clump', .6);
    if (!target()) return say(PX - 30, PY - 44, 'Missed!', 'dccfba', '3a2a18');
    const weak = mole.red && w.nose, rage = S.phase === 'berserk'; cue(weak ? 'weak' : 'hit'); S.hp = Math.max(0, S.hp - (weak ? 2 : rage ? TOUGH : 1)); mole.hit = S.T;
    parts.push({ star: weak ? 'starR' : 'star', x: weak ? NOSE[0] - 10 : x, y: weak ? NOSE[1] - 11 : y, t0: S.T, len: .4 });
    if (weak) say(PX - 53, PY - 34, 'Weak spot!', 'ff5c48', '4a0e0a'); else say(PX - 4, PY - 64, 'Hit!', rage ? 'dccfba' : 'ffe83a', rage ? '3a2a18' : '5e2f0a');
    if (!mole.red && ++mole.dirt >= DIRT) { // enough compost: his nose turns red for a while, then he shakes it all off
      mole.red = S.T + RED; cue('nose'); at(RED, () => { mole.red = 0; mole.dirt = 0; burst(PX - 4, PY - 34, 12, 60, 22, 'clump', .7); }, 'red');
    }
    const [until, next] = PLAN[S.phase]; if (S.hp <= 0) win(); else if (next && S.hp <= until * HEALTH) phase(next);
  }
  function hurt(n) { // no hearts left is no end of the hunt: he stays down longer, and gets up with all his hearts (tick)
    if (S.T < P.stun || S.mode !== 'fight') return;
    cue('hurt'); if (!S.safe) S.hearts = Math.max(0, S.hearts - n);
    P.stun = S.T + (S.hearts ? DAZED : OUT); P.thr = null; P.want = null; P.path = []; P.then = null;
  }
  function push(ok) { // one tile away, in a quarter of a second, and down he goes
    const t = here(), [x, y] = R.mid(...t), out = R.steps(...t).filter(ok).map(n => { const [u, v] = R.mid(...n), a = x - PX, b = (y - PY) * 2; return { n, s: ((u - x) * a + (v - y) * 2 * b) / Math.hypot(u - x, (v - y) * 2) }; }).sort((a, b) => b.s - a.s)[0];
    if (P.move) { P.tile = t; [P.x, P.y] = [x, y]; P.move = null; } if (out) P.move = { from: t, to: out.n, t0: S.T, len: .25, push: 1 };
  }
  const RING = DATA.walk.filter(t => far(t) === 1), threat = () => mole.shove && target() && S.mode === 'fight';
  function guard() { // the tiles right beside him are his. Come there and they all turn red: step back, or he hits you and pushes you off
    if (!target() || S.mode !== 'fight' || S.T < P.stun || mole.shove || far(here()) > 1) return;
    mole.shove = { side: P.x < PX ? 'L' : 'R', t: S.T + CLOSE };
    at(CLOSE, () => {
      if (!threat()) { mole.shove = null; return; }
      const [x, y] = mole.shove.side === 'L' ? [-36, 8] : [20, 17]; mole.shove = null; mole.struck = S.T; cue('strike'); burst(PX + x, PY + y, 7, 34, 14, 'clod', .7);
      if (S.T >= P.stun && far(here()) <= 1) { burst(P.x, P.y - 4, 5, 22, 10, 'clod', .6); push(n => far(n) > 1); hurt(HAND); }
    }, 'mole');
  }

  // ---------------------------------------------------------------- the mole
  function move(to, len) { mole.from = mole.rise; mole.to = to; mole.t0 = S.T; mole.len = len; }
  function climb(then) { // out of the earth, both arms in the air, hands down on the edge
    cue('dirt'); burst(PX, PY, 12, 60, 26, 'clod', 1); if (mole.rise > 80) mole.rise = 80; move(0, .6); mole.arms = S.T + .35;
    at(1.1, () => { mole.up = true; burst(PX - 40, PY + 12, 6, 30, 12, 'clod', .7); burst(PX + 20, PY + 18, 6, 30, 12, 'clod', .7); if (then) then(); }, 'mole');
  }
  function dive() { cue('dirt'); mole.up = false; mole.red = 0; mole.dirt = 0; mole.slam = null; drop('red'); move(80, .7); burst(PX, PY, 10, 58, 22, 'clod', .8); }
  function strikes(every, sides = 'LR') { // as long as he is up he strikes now and then, and a young mole comes up
    const go = n => { slam(sides[n % sides.length], true); at(every, () => go(n + 1), 'cycle'); }; at(3.2, () => go(Math.floor(rnd() * 2)), 'cycle');
  }
  function slam(side, young) {
    if (!mole.up) return;
    mole.slam = { side, t: S.T + 1.2 };
    at(1.2, () => { cue('strike'); for (const [k, x, y] of [['L', -36, 8], ['R', 20, 17]]) if (side === k || side === 'B') burst(PX + x, PY + y, 7, 34, 14, 'clod', .7); }, 'mole');
    if (young) { hill(aim()); if (side === 'B') hill(around(here())); }
  }
  const aim = () => S.T < P.stun ? around(here()) : here();                          // under your feet, but never while you sit there Dazed
  const around = t => { const n = DATA.walk.filter(q => { const a = Math.abs(q[0] - t[0]), b = Math.abs(q[1] - t[1]); return a <= 6 && b <= 6 && a + b > 3; }); return n.length ? pick(n) : t; };
  const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function wayOut(red) { // is there a free tile one step away that is not red? Nobody is ever shut in
    const from = P.move ? P.move.to : P.tile, hot = [...red, ...hills.filter(h => !h.open).flatMap(h => h.tiles), ...(threat() ? RING : [])], way = R.path(from, u => R.free(...u) && !hot.some(q => R.same(q, u)), [PX - 60, PY + 50]); return way && way.length < 2;
  }
  function hill(t, warn = WARN, stay = STAY) { // red tiles, and then a young mole. t is always one of the four tiles, so there is no safe corner
    const opt = CROSS.map(([a, b]) => { const c = [t[0] + a, t[1] + b]; return { c, q: CROSS.map(([u, v]) => [c[0] + u, c[1] + v]).filter(u => R.floor.has(R.key(...u))) }; })
      .filter(o => !hills.some(h => h.tiles.some(u => o.q.some(w => R.same(u, w)))) && wayOut(o.q));
    if (!opt.length) return;
    const most = Math.max(...opt.map(o => o.q.length)), o = pick(opt.filter(o => o.q.length === most)), [x, y] = R.mid(...o.c), h = { x, y, tiles: o.q, t0: S.T, b: S.T + warn, e: S.T + warn + stay, warn, seed: rnd() * 99, open: false };
    hills.push(h); if (S.phase === 'under') cue('dig');
    at(warn, () => {
      if (!hills.includes(h)) return;
      h.open = true; cue('pop'); h.tiles.forEach(u => R.close(u)); burst(x, y, 8, 40, 26, 'clod', .8);
      if (h.tiles.some(u => R.same(u, here()))) { push(() => true); hurt(S.phase === 'berserk' ? RAGE : MOLE); }                                     // he is pushed off it
    }, 'hill');
    at(warn + stay, () => { if (!hills.includes(h)) return; h.open = false; h.tiles.forEach(u => R.close(u, -1)); hills = hills.filter(q => q !== h); }, 'hill');
  }

  // ---------------------------------------------------------------- the course of the fight
  const CLOUDS = [[284, 296], [444, 336], [446, 248]], LANES = [[-1, -9], [-1, 6], [1, -5], [-1, -2], [1, 6], [-1, 12]];
  function phase(p) {
    S.phase = p; S.since = S.T; drop('cycle'); drop('red'); mole.red = 0; mole.dirt = 0; mole.slam = null; if (p !== 'dust') fog.to = 0;
    if (p === 'hunt' || p === 'berserk') cue('boss');
    if (p === 'hunt' || p === 'hunt2' || p === 'hunt3') { const on = () => strikes(EVERY.hunt); if (mole.up) on(); else climb(on); }
    if (p === 'under') { // out of reach. His young come up faster now, wave after wave
      dive(); for (let i = 0; i < WAVES; i++) at(.8 + i * EVERY.under, () => { hill(aim(), FAST, 2.4); hill(around(here()), FAST, 2.4); }, 'cycle');
      at(.8 + (WAVES - 1) * EVERY.under + FAST + .6, () => phase('hunt2'), 'cycle');
    }
    if (p === 'rest') { // once, halfway: he is gone and nothing comes up, so that everybody can catch their breath
      hills = hills.filter(h => h.open); dive(); at(.7 + REST, () => phase('dust'), 'cycle');
    }
    if (p === 'dust') { // he strikes twice and the dust comes up
      if (!mole.up) return climb(() => phase('dust'));
      mole.slam = { side: 'B', t: S.T + 1.2 };
      at(1.2, () => { cue('strike'); mole.slam = { side: 'B', t: S.T + 1 }; fog.to = .86; for (let i = 0; i < 7; i++) parts.push({ puff: i % 3, x: PX - 130 + i * 40, y: PY - 24 + i % 3 * 24, vx: (i - 3) * 20, vy: -16, t0: S.T + i % 3 * .1, len: 1.4 }); }, 'cycle');
      at(2.2, () => { cue('strike'); clouds = CLOUDS.map(([x, y]) => ({ x, y, born: S.T, from: -99, till: -99 })); strikes(EVERY.dust); }, 'cycle');
    }
    if (p === 'berserk') { const on = () => { mole.slam = { side: 'B', t: S.T + 1.2 }; at(1.2, () => cue('strike'), 'mole'); strikes(EVERY.berserk, 'LRB'); }; if (mole.up) on(); else climb(on); }       // until the end: one strike after another, and only his nose is still soft
    if (p === 'worms') { // snout in the earth; worms come out of the ground and crawl to him
      cue('dirt'); mole.up = false; move(9, .7); burst(PX, PY, 10, 58, 22, 'clod', .8); saved = 0;
      for (let i = 0; i < WORMS; i++) at(1.6 + Math.floor(i / 3) * 2.4 + i % 3 * .5, () => { const [sx, a] = LANES[(i + Math.floor(i / 6)) % 6]; worms.push({ sx, a, t0: S.T + .5, i, who: null }); }, 'worm');
      at(1.6 + Math.floor((WORMS - 1) / 3) * 2.4 + 1.5 + CRAWL + .4, () => { worms = []; phase('hunt3'); }, 'cycle');
    }
  }
  const SHOCKS = [[53, .3], [46, .3], [39, .35], [32, .3], [26, .35], [20, .4], [15, .35], [10, .4], [6, .45], [2, .9]], CRACKS = DATA.cracks.map((c, i) => [...c, Math.floor(i * SHOCKS.length / DATA.cracks.length)]);   // seconds left, how long; where, how far, at which shock
  function begin() { reset(); S.mode = 'count'; S.zero = S.T + COUNT; S.note = null; }
  function tremors() { // the ground moves a little, now and then, and a small crack or two run out from under the grill
    const left = S.zero - S.T; SHOCKS.forEach(([s, len], i) => { if (left > s || shocks.some(q => q.i === i)) return; shocks.push({ i, t0: S.T, len }); cue('rumble'); for (const [a, b, , , n] of CRACKS) if (n === i) burst(PX + a, PY + b, 3, 14, 7, 'bit', .6); });
  }
  function rise() { S.mode = 'fight'; S.phase = 'rise'; grill = { way: 1, t0: S.T, d: 0 }; cue('stone'); burst(PX, PY, 10, 58, 22, 'clod', .8); at(2.4, () => phase('hunt'), 'cycle'); }
  function end() { ['cycle', 'red', 'worm', 'mole'].forEach(drop); worms = []; fog.to = 0; mole.up = false; mole.red = 0; mole.slam = null; mole.shove = null; P.want = null; S.phase = null; }
  function back() { grill = { way: -1, t0: S.T, d: 118 }; cue('stone'); at(2.6, () => { S.mode = 'done'; }, 'end'); }
  function win() {
    end(); S.mode = 'won'; mole.beaten = true; at(1.2, () => move(80, 1.8), 'end'); at(3.6, back, 'end');
    at(1.6, () => { const n = 30 + Math.floor(rnd() * 16), xp = XP[0] + Math.floor(rnd() * (XP[1] - XP[0] + 1)); S.roots += n; cue('win'); S.note = ['The Giant Mole is beaten!', 'He left ' + n + ' Gnarled Roots behind', 'and you get ' + xp + ' gardening XP.']; }, 'end');
  }

  // ---------------------------------------------------------------- small things that fly
  const KINDS = { clod: 6, clump: 4, bit: 2 };
  function burst(x, y, n, reach, high, set, len) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, v = .45 + .55 * rnd(); parts.push({ s: set + i % KINDS[set], x, y, rx: Math.cos(a) * reach * v, ry: Math.sin(a) * reach * v / 2, h: high * v, t0: S.T, len }); } }
  const say = (x, y, s, fill, edge) => { floats.push({ x, y, s, fill, edge, t0: S.T }); };
  const [WIND, BODY, STEPS] = DATA.worm;
  const lane = w => { const k = w.sx < 0 ? 34 : 17; return { x: PX + w.sx * 28 + 2 * w.a + w.sx * 2 * k, y: PY - w.sx * 14 + w.a - w.sx * k, d: -w.sx, len: 2 * k + 8, time: w.sx < 0 ? CRAWL : CRAWL * .88 }; };   // where it comes up, which way it goes, how far, how long
  const gone = (w, t = S.T) => { const l = lane(w); return l.len * Math.max(0, t - w.t0) / l.time; };                                                             // how far its head is
  function wormAt(w, t = S.T) { // the middle of what you see of it: a straight line, 2 across and 1 down, from its hole to the edge of the earth
    const { x, y, d } = lane(w), p = gone(w, t), c = (Math.max(0, p - BODY) + p) / 2; return [x + d * c, y - d * c / 2];
  }

  // ---------------------------------------------------------------- every moment
  function tick(dt) {
    S.T += dt;
    for (let e; (e = later.filter(q => q.t <= S.T).sort((a, b) => a.t - b.t)[0]);) { later.splice(later.indexOf(e), 1); e.f(); }
    if (S.mode === 'count') { tremors(); if (S.T >= S.zero) rise(); }
    if (S.phase === 'hunt') shocks = [];
    if (mole.rise !== mole.to) { const k = Math.min(1, (S.T - mole.t0) / mole.len); mole.rise = k >= 1 ? mole.to : mole.from + (mole.to - mole.from) * k; }
    if (grill.way > 0) { const k = (S.T - grill.t0) / 2; grill.d = k < 1 ? 118 * k ** 1.5 : 200; }
    if (grill.way < 0) { const k = (S.T - grill.t0) / 2.2; grill.d = k < 1 ? 118 * (1 - k) : 0; if (k >= 1) grill.way = 0; }
    gloom += clamp((S.mode === 'fight' ? 1 : 0) - gloom, -dt / 3, dt / 2); fog.a += clamp(fog.to - fog.a, -dt / 2.2, dt / 2.4); if (S.phase !== 'dust' && clouds.length) clouds = [];
    for (const w of worms) if (!w.who && S.T >= w.t0 + lane(w).time) { w.who = 'mole'; w.end = S.T; S.hp += GULP; cue('gulp'); say(PX - 53, PY - 30, 'Gulp!', 'ff8a7a', '4a0e0a'); burst(PX - 47, PY + 3, 5, 20, 12, 'clod', .5); }
    if (!S.hearts && S.T >= P.stun) S.hearts = HEARTS;
    walk(); guard(); throwing();
    parts = parts.filter(p => S.T < p.t0 + p.len); floats = floats.filter(f => S.T < f.t0 + .9);
  }

  // ---------------------------------------------------------------- drawing the room
  const noise = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const BLACK = E.rgb('000000'), WHITE = E.rgb('ffffff'), SOIL = E.rgb('3b1c18'), SAND = E.rgb('866543');
  function crack(h) { // his tunnel under the floor
    const k = Math.min(1, (S.T - h.t0) / h.warn), dx = h.x - PX, dy = h.y - PY, q = Math.min(1, 1 / (Math.abs(dx) / 54 + Math.abs(dy) / 27 || 1)), x0 = PX + dx * q, y0 = PY + dy * q, n = Math.max(60, Math.hypot(dx, dy));
    for (let i = 0; i < n * k; i++) {
      const u = i / n, s = Math.floor(u * 6), f = u * 6 % 1, j = ((noise(s, h.seed) - .5) * (1 - f) + (noise(s + 1, h.seed) - .5) * f) * 8 * Math.sin(u * Math.PI), x = x0 + (h.x - x0) * u + j, y = y0 + (h.y - y0) * u + j / 2;
      E.px(x, y, BLACK, 1); E.px(x + 1, y, SOIL, 1); E.px(x, y + 1, SAND, 1);
    }
  }
  const SNIFF = [0, 1, 2, 1, 0, -1, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], TAP = [0, 1, 3, 3, 1];
  function drawMole(n) {
    if (mole.rise >= 70) return;
    const r = mole.rise, jolt = S.T < mole.hit + .12, strike = mole.slam && S.T > mole.slam.t && S.T < mole.slam.t + .3 || S.T < mole.struck + .3, x = PX + (strike ? n % 2 * 2 - 1 : jolt ? n % 2 : 0), o = { z: PIT, id: 1 }, p = s => E.put(s, x, PY, o);
    if (S.phase === 'worms' && Math.abs(r - 9) < 1) { p('eat' + n % 10); return E.put('clodsF', PX, PY, { z: PIT }); }
    if (r > 1.5) { p((mole.beaten ? 'riseS' : 'rise') + DATA.rise.reduce((a, b) => Math.abs(b - r) < Math.abs(a - r) ? b : a)); return E.put('clodsF', PX, PY, { z: PIT }); }
    let l = 0, rr = 0;                                                                 // how high the arms are, 0 to 10
    if (mole.shove) { const u = S.T > mole.shove.t - .05 ? 3 : clamp(Math.floor((S.T - mole.shove.t + CLOSE) / .035), 0, 10); if (mole.shove.side === 'L') l = u; else rr = u; }
    if (mole.slam) {
      const t = mole.slam.t, u = S.T > t + .1 ? 0 : S.T > t - .05 ? 3 : clamp(Math.floor((S.T - t + 1.2) / .035), 0, 10);
      if (mole.slam.side !== 'R') l = u; if (mole.slam.side !== 'L') rr = u; if (S.T > t + .5) mole.slam = null;
    }
    if (S.T < mole.arms + .8) { const u = S.T < mole.arms + .6 ? clamp(Math.floor((S.T - mole.arms + .35) / .035), 0, 10) : 3; l = Math.max(l, u); rr = Math.max(rr, u); }
    const still = !l && !rr && !mole.beaten, lift = still ? [0, 0, 1, 1][Math.floor(n / 4) % 4] : 0, red = mole.red ? 1 + Math.floor(n / 3) % 2 : 0, shut = mole.beaten || n % 47 < 2 || mole.red && S.T < mole.hit + .25 ? 1 : 0, dirt = mole.red || mole.beaten ? 4 : Math.min(4, mole.dirt);
    p('tail' + (mole.beaten ? 12 : Math.floor(n / 2) % 16)); p('back' + [0, 1, 1, 0][Math.floor(n / 5) % 4]); p(l ? 'armL' + l : still ? 'tapL' + (TAP[(n + 9) % 31] || 0) : 'armL0');
    p('head_' + (still ? SNIFF[Math.floor(n / 2) % 20] : 0) + '_' + red + '_' + lift); if (dirt) p('compost_' + dirt + '_' + lift); p('eyes_' + shut + '_' + lift); p(rr ? 'armR' + rr : still ? 'tapR' + (n % 26 < 5 ? n % 26 : 0) : 'armR0');
  }
  const FLIP = { 4: 2, 5: 1, 6: 0 }, hand = () => { const [u, v] = DATA.up[P.dir]; return [Math.round(P.x) - 16 + u, Math.round(P.y) - 52 + v]; };
  function drawPlayer(n) {
    const held = P.thr && !thrown(), down = S.T < P.stun, act = down ? 'sit' : P.move ? 'wlk' + Math.floor(S.T * 8) % 4 : held || S.T < P.grab ? 'wav' + n % 2 : 'std', face = down ? P.dir >> 1 << 1 : P.dir, flip = face in FLIP, y = Math.round(P.y);
    E.put('h' + ((S.wear.hat ? 4 : 0) + (S.wear.apron ? 2 : 0) + (S.wear.boots ? 1 : 0)) + '_' + (flip ? FLIP[face] : face) + '_' + act, P.x, y + (down ? 6 : 0), { flip, z: y, soft: S.T < P.stun && Math.floor((P.stun - S.T) * 4) % 2 === 0 ? .4 : 0 });   // dazed: he fades and comes back, until he can walk again
    if (held) E.put('ball' + P.thr.n, ...hand(), { z: y + 1 });
  }
  function drawWorms() { // the ground lifts, a small heap comes up, the worm winds its way out and over the floor. It slides along its own track, so no part of it ever floats
    const GROOVE = E.rgb('a87a4c');
    for (const w of worms) {
      const { x, y, d, len, time } = lane(w), t = S.T - w.t0, p = gone(w), out = BODY / len * time;
      if (!w.who && t > 0) for (let q = 0; q < p - 6; q++) if (q > p - 46 && noise(q, w.i) > .25 && (q > p - 34 || q % 2)) { const v = 2.1 * Math.sin(2 * Math.PI * q / WIND); E.px(x + d * q + v * .9, y - d * q / 2 + v * .56 + 2, q % 5 ? GROOVE : SAND, 1); }     // a thin groove behind it, that fades
      if (t > -.5 && t < out + .5) E.put('heap' + (t < 0 ? Math.min(2, Math.floor((t + .5) * 6)) : t < out ? 2 : t < out + .25 ? 1 : 0), x, y, { z: 1 });
      if (t < 0 || w.who === 'you' || w.who && S.T > w.end + .5) continue;
      const c = Math.floor(p / WIND); E.put((d > 0 ? 'worm' : 'wormB') + Math.floor(p % WIND / WIND * STEPS), x + d * c * WIND, y - d * c * WIND / 2, { z: 1, clip: u => d > 0 ? u >= x - 1 : u <= x + 1 });
    }
  }
  function mask() { // how thick the dust is, per pixel: thin where a cloud has been clicked away
    const g = clouds.map(c => Math.round(opened(c) * 6) / 6), a = Math.round(fog.a * 20) / 20, key = a + ':' + g;
    if (key === fog.key) return fog.mask;
    fog.key = key; const m = fog.mask || (fog.mask = new Uint8Array(W * H)); m.fill(Math.round(a * 255));
    clouds.forEach((c, i) => {
      if (!g[i]) return;
      const cx = c.x + (PX - c.x) * .34, cy = c.y + (PY - 26 - c.y) * .34, rx = 106 * g[i], ry = 70 * g[i];
      for (let y = Math.max(0, Math.floor(cy - ry * 1.4)); y < Math.min(H, cy + ry * 1.4); y++) for (let x = Math.max(0, Math.floor(cx - rx * 1.4)); x < Math.min(W, cx + rx * 1.4); x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry), v = d < 1 ? 0 : d < 1.12 ? .35 : d < 1.25 ? .6 : d < 1.4 ? .82 : 1, q = y * W + x; m[q] = Math.min(m[q], a * 255 * v);
      }
    });
    return m;
  }
  function drawDust(n) {
    if (fog.a > 0) {
      const t = Math.floor(S.T * 5) / 5;
      if (fog.t !== t) { fog.t = t; E.fog.fill(E.rgb('cda268')); for (let i = 0; i < 34; i++) E.put(i % 3 < 2 ? 'fog' + (Math.floor(n / 6) + i) % 4 : 'puff' + i % 2, (noise(i, 3) * 1000 + t * (14 + i % 3 * 13 + 9 * noise(i, 8))) % 1000 - 140, noise(i, 5) * (H + 40) - 20, { to: E.fog, soft: .5 }); }
      E.veil(E.fog, mask());
    }
    clouds.forEach((c, i) => {
      const v = S.T - c.from, bob = (Math.floor(n / 6) + i) % 2;
      if (S.T >= c.till) { // three clouds close together, dust trickles out where the rain cloud has its rain
        const back = S.T - Math.max(c.till, c.born), z = back < .4 ? 2 : back < .8 ? 1 : 0;
        for (let j = 0; j < 9; j++) E.put('grain' + j % 3, c.x - 34 + j * 8 + noise(j, 4) * 4, c.y + 8 + (S.T * 1.3 + noise(j, i)) % 1 * 30);
        [[-22, -9], [18, -11], [-3, 4]].forEach(([dx, dy], j) => E.put('cloud' + z, c.x + dx, c.y + dy + (j === 1 ? 1 - bob : bob), { id: 11 + i }));
      } else if (v < .7) {
        for (let j = 0; j < 14; j++) E.put('grain' + j % 3, c.x - 36 + j * 5 + (noise(j, 6) - .5) * 30 * v, c.y + 4 + v * (30 + 40 * noise(j, 7)));
        if (v < .5) [[-1, -.3], [1, -.4], [-.4, .6], [.7, .5]].forEach(([a, b]) => E.put('cloud' + (v < .2 ? 1 : 2), c.x + a * (16 + 70 * v), c.y + b * (14 + 46 * v)));
      }
    });
  }
  function drawParts() {
    for (const p of parts) {
      const k = (S.T - p.t0) / p.len; if (k < 0) continue;
      if (p.star) E.put(p.star + Math.min(3, Math.floor(k * 4)), p.x, p.y);
      else if (p.puff !== undefined) E.put('puff' + p.puff, p.x + p.vx * k, p.y + p.vy * k);
      else if (p.worm) { const [hx, hy] = hand(); E.put('worm9', p.x + (hx - p.x) * k, p.y + (hy - p.y) * k - 96 * k * (1 - k)); }
      else E.put(p.s, p.x + p.rx * k, p.y + p.ry * k - p.h * 4 * k * (1 - k));
    }
    if (P.thr && thrown() && !P.thr.hit) { // the compost on its way
      const u = ((S.T - P.thr.t0) / THROW - .3) / .32, [x0, y0] = hand(), [x1, y1] = P.thr.nose ? NOSE : FACE, p = v => [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v - 88 * v * (1 - v)];
      for (const q of [2, 1]) { const [x, y] = p(Math.max(0, u - q * .09)); E.put('clump3', x, y + q * 2); } E.put('ball' + P.thr.n, ...p(u));
    }
  }

  // ---------------------------------------------------------------- drawing the interface
  function button(label, x, y, w, f, off) { // the button of the trade window, at any width. x is its middle
    x = Math.round(x - w / 2); E.put('btnL', x, y); for (let i = 8; i < w - 8; i++) E.put('btnM', x + i, y); E.put('btnR', x + w - 8, y);
    E.text(label, x + w / 2, y + 6, off ? '8a8a8a' : '000000', { center: 1 }); if (!off) hot.push({ x, y, w, h: 22, f });
  }
  function bar(x, y, w, v, kind) {
    const [p, s] = DATA.pieces[kind].map(l => l.map(E.rgb)), n = Math.round(clamp(v, 0, 1) * (w - 8) / 4) * 4;
    for (let i = 0; i < n; i++) for (let r = 0; r < 17; r++) if (4 + i < w - 4 && !((i === 0 || 4 + i === w - 5) && (r === 0 || r === 16))) E.px(x + 4 + i, y + 4 + r, i % 4 !== 3 ? p[r] : s[r < 9 ? 0 : 1]);
  }
  function title() {
    if (S.mode === 'count') return ['The Giant Mole surfaces in ' + Math.ceil(S.zero - S.T)];
    if (S.mode === 'won') return ['The Giant Mole is beaten!'];
    if (S.phase === 'rise') return ['The grill sinks into the ground!'];
    if (threat()) return ['Too close!', 'Step off the red tiles.'];
    if (S.phase === 'worms') return ["He's hungry! Save the worms!", 'Click them before he eats them.'];
    if (S.phase === 'rest') return ["It's quiet...", 'Catch your breath!'];
    if (S.phase === 'under') return ['Here come the young moles!', 'Step off the red tiles.'];
    if (mole.red) return ['His nose turns red! Click it!'];
    if (S.phase === 'hunt3' && S.T < S.since + 1.6) return ['No worms left! Up he comes!'];
    if (S.phase === 'berserk') return ['The mole goes berserk!', 'He feels less until his nose turns red.'];
    if (S.phase === 'dust') return ['Hunt in the dust:', 'click the dust clouds away.'];
    return ['Hunt: throw compost in his face!'];
  }
  const GOLD = 'f2b800', PALE = 'dccfba', BX = 215, BY = 6, MX = BX + 146;
  function panel() {
    if (S.mode === 'idle' || S.mode === 'done') {
      const [head, ...rest] = S.note || ['Something is digging under the grill...', 'Click to walk. Every click on the mole is a throw.'], e = 11 * (rest.length - 1); E.put('panel_start' + rest.length, BX, BY); E.text(head, MX, BY + 13, GOLD, { center: 1 });
      rest.forEach((s, i) => E.text(s, MX, BY + 26 + i * 11, PALE, { center: 1, norm: 1 }));
      return button('Join', BX + 239, BY + 46 + e, 70, begin);                // on the right, its edge in line with the health bar's. Join starts the countdown
    }
    if (S.note && S.mode !== 'fight' && S.mode !== 'count') { E.put('panel_t' + S.note.length, BX, BY); return S.note.forEach((s, i) => E.text(s, MX, BY + 13 + i * 11, GOLD, { center: 1 })); }
    const t = title(), e = 11 * (t.length - 1);
    E.put('panel_p' + t.length, BX, BY); t.forEach((s, i) => E.text(s, MX, BY + 13 + i * 11, GOLD, { center: 1 }));
    bar(BX + 13, BY + 28 + e, 260, S.hp / HEALTH, 'orange'); if (S.phase === 'worms') E.text(saved + ' saved', BX + 264, BY + 35 + e, '4a3012', { right: 1 });
  }
  const openShop = () => { const [x, y, w, h] = DATA.shop; return { x: W - DATA.info[0] + x, y: H - DATA.info[1] + y, w, h }; };
  function drawInfo() { // click Pete and you see who he is; the button opens his shop, and is grey while you hold it down
    if (!info.open) return;
    const x = W - DATA.info[0], y = H - DATA.info[1]; E.put('info', x, y); if (info.down) E.put('info_down', x, y); hot.push({ x: W - 166, y: H - 99, w: 166, h: 80, f: () => {}, plain: 1 }, { ...openShop(), f: () => { info.down = true; } });
  }
  function drawShop() {
    if (!shop.open) return;
    const { x, y, sel } = shop, own = S.own[sel], box = (u, v, w, h, f, plain) => hot.push({ x: x + u, y: y + v, w, h, f, plain });
    box(4, 1, 361, 292, () => {}, 1); box(4, 1, 361, 26, () => hold(shop), 1); E.put('win_' + sel, x, y);
    for (const [k, u, v] of [['hole', 25, 77], ['hat', 25, 136], ['apron', 68, 136], ['boots', 111, 136]]) box(u, v, 40, 40, () => { shop.sel = k; });
    box(337, 4, 16, 16, () => { shop.open = false; }); const note = S.T < shop.till;
    (note ? [shop.say] : ['You have', S.roots + ' Gnarled Roots,', S.stamps + ' Stamps, ' + S.credits + ' Credits.']).forEach((l, i) => E.text(l, x + 89, y + 240 + i * 10, note ? 'ff8a6a' : 'f2d9a0', { center: 1, norm: 1 }));
    if (!own) box(243, 243, 54, 22, trade); else button(sel === 'hole' ? 'Yours' : S.wear[sel] ? 'Take off' : 'Wear', x + 270, y + 243, 66, trade, sel === 'hole');
  }
  const hold = w => { held = { w, u: mouse[0] - w.x, v: mouse[1] - w.y }; };
  function drawClothes() { // your own Habbo, large, in whatever you pick: to look at, from all sides
    if (!clothes.open) return;
    const { x, y, on, dir } = clothes, [w, h] = CL.size, box = (u, v, a, b, f, plain) => hot.push({ x: x + u, y: y + v, w: a, h: b, f, plain }), flip = dir in FLIP;
    box(0, 0, w, h, () => {}, 1); box(0, 0, w, 24, () => hold(clothes), 1); box(w - 25, 4, 16, 16, () => { clothes.open = false; }); E.put('cw', x, y);
    for (const k in CL.slots) { if (on[k]) E.put('cw_' + k, x, y); box(CL.slots[k][0], CL.slots[k][1], 40, 40, () => { on[k] = !on[k]; }); }
    E.put('big' + ((on.hat ? 4 : 0) + (on.apron ? 2 : 0) + (on.boots ? 1 : 0)) + '_' + (flip ? FLIP[dir] : dir), x + CL.feet[0], y + CL.feet[1], { flip });
    CL.turn.forEach(([u, v], i) => button('<>'[i], x + u, y + v, 22, () => { clothes.dir = (dir + (i ? 7 : 1)) % 8; }));
  }
  function trade() {
    const k = shop.sel, [roots, n, purse, name] = SHOP[k], no = s => { shop.say = s; shop.till = S.T + 2.5; }; if (S.own[k]) { S.wear[k] = !S.wear[k]; return; }
    if (S.roots < roots) return no('Not enough Gnarled Roots.'); if (S[purse] < n) return no('Not enough ' + name + '.');
    S.roots -= roots; S[purse] -= n; S.own[k] = 1; if (k !== 'hole') S.wear[k] = true;
  }
  function split(x, y, dx, dy, k, seed) { // a small crack in the floor
    const n = Math.max(Math.abs(dx), Math.abs(dy)); for (let i = 0; i <= n * k; i++) { const u = i / n, v = i / 4, q = v % 1, j = ((noise(Math.floor(v), seed) - .5) * (1 - q) + (noise(Math.floor(v) + 1, seed) - .5) * q) * 6 * Math.min(1, i / 3), a = Math.round(x + dx * u + j * Math.abs(dy) / n), b = Math.round(y + dy * u + j * Math.abs(dx) / n); E.px(a, b + 1, SAND, 1); E.px(a, b, BLACK, 1); }
  }
  function draw() {
    const n = Math.floor(S.T * 10), quake = S.mode === 'count' && shocks.some(q => S.T < q.t0 + q.len), tremble = quake || grill.way && grill.d < 118 ? n % 2 * 2 - 1 : 0, [tx, ty] = R.mid(...PETE);
    hot = []; E.start();
    if (threat()) for (const t of RING) E.put(Math.floor((mole.shove.t - S.T) * 6) % 2 ? 'tilehot' : 'tile', ...R.mid(...t), { z: 1 });
    for (const h of hills) { crack(h); if (S.T < h.e - .3) for (const t of h.tiles) E.put(S.T < h.b && Math.floor((S.T - h.t0) * 6) % 2 ? 'tilehot' : 'tile', ...R.mid(...t), { z: 1 }); }
    if (hover.tile) E.put('hilite', ...R.mid(...hover.tile), { z: 1 });
    const grown = h => Math.min(1, (S.T - h.b + .1) / .3) * Math.min(1, Math.max(0, h.e - S.T) / .4), up = hills.filter(h => h.open);
    for (const h of up) E.shade(h.x, h.y + 4, Math.max(2, Math.round(26 * grown(h))), Math.max(1, Math.round(10 * grown(h))));
    for (const q of shocks) CRACKS.forEach(([a, b, u, v, n], i) => { if (n === q.i) split(PX + a, PY + b, u, v, Math.min(1, (S.T - q.t0) / .3), i); });
    E.shade(P.x, P.y, 8, 3); E.shade(tx, ty, 8, 3); drawWorms();
    if (grill.way || grill.d) { E.put('earth', PX, PY, { z: 1 }); if (grill.d < 118) E.put('grill', PX + tremble, PY + grill.d, { z: PIT, clip: (x, y) => EDGE[x - PX] !== undefined && y <= PY + EDGE[x - PX] }); } else E.put('grill', PX + tremble, PY, { z: PIT });
    drawMole(n);
    for (const h of up) { const v = S.T - h.b; E.put('young' + (v > .3 && S.T < h.e - .9 ? [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1][Math.floor(v * 6) % 14] : 8), h.x, h.y + Math.round(40 * (1 - grown(h))), { z: h.y + 8, clip: (x, y) => y < h.y + 17 }); }
    E.put('pete', tx, ty, { z: ty, id: 2 }); drawPlayer(n); drawParts(); drawDust(n);
    if (gloom > 0) { E.veil(E.rgb('181230'), Math.round(56 * gloom / 8) * 8); if (HAZE) E.veil(E.rgb('a87038'), Math.round(2.55 * HAZE * gloom)); }        // as long as the fight lasts: the room darkens, as it does for the Kraken, and the brown haze
    const x = Math.round(P.x), y = Math.round(P.y), busy = S.mode === 'fight' && P.thr;
    if (busy) { E.text('Reloading', x, y - 61, 'f4f6ff', { center: 1, edge: '10264e' }); E.rect(x - 11, y - 49, 22, 5, BLACK); E.rect(x - 10, y - 48, 20, 3, E.rgb('3a3a58')); E.rect(x - 10, y - 48, Math.round(20 * Math.min(1, (S.T - P.thr.t0) / THROW)), 3, E.rgb('f2dc46')); }
    if (S.mode === 'fight' || S.mode === 'count') for (let i = 0; i < HEARTS; i++) E.put(i < S.hearts ? 'heart' : 'heartless', x - 12 + i * 8, y - (busy ? 72 : S.T < P.stun ? 56 : 60));
    if (S.T < P.stun) E.text('Dazed', x, y - 45, 'c8d8ff', { center: 1, edge: '10264e' });
    for (const f of floats) E.text(f.s, f.x, f.y - (S.T - f.t0) * 12, f.fill, { center: 1, edge: f.edge });
    E.put('sign', tx, ty); if (quake) E.shake(n % 2 ? 1 : -1);
    panel();
    const name = 'Picnic Area', nw = E.width(name, DATA.bold), lw = nw + 16 + (S.roots ? 25 + E.width(String(S.roots), DATA.bold) : 0);       // bottom left, where the hotel shows the room's name
    E.rect(0, H - 22, lw + 1, 22, BLACK); E.rect(0, H - 21, lw, 21, E.rgb('5a5a5a')); E.rect(0, H - 21, lw, 1, E.rgb('8a8a8a')); E.text(name, 7, H - 14, 'ffffff'); if (S.roots) { E.put('root', nw + 15, H - 19); E.text(String(S.roots), lw - 7, H - 14, 'f2d9a0', { right: 1 }); }
    drawInfo(); drawShop(); drawClothes(); E.show();
  }

  // ---------------------------------------------------------------- the mouse
  const inside = (b, x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
  const overUI = (x, y) => info.open && (inside({ x: W - 166, y: H - 99, w: 166, h: 99 }, x, y) || inside({ x: W - DATA.info[0], y: H - 18, w: DATA.info[0], h: 18 }, x, y)) || shop.open && inside({ x: shop.x + 4, y: shop.y + 1, w: 361, h: 292 }, x, y) || clothes.open && inside({ x: clothes.x, y: clothes.y, w: CL.size[0], h: CL.size[1] }, x, y) || inside({ x: BX, y: BY, w: 292, h: S.mode === 'idle' || S.mode === 'done' ? 82 : 79 }, x, y);
  function what(x, y) { // what is under the mouse
    const w = worms.find(w => { if (w.who || gone(w) < 4) return false; const [a, b] = wormAt(w); return Math.abs(x - a) < 17 && Math.abs(y - b) < 12; }); if (w) return { worm: w };
    const id = E.ids[Math.floor(clamp(y, 0, H - 1)) * W + Math.floor(clamp(x, 0, W - 1))], c = clouds[id - 11]; if (c && S.T >= c.till) return { cloud: c };
    if (mole.red && mole.up && Math.abs(x - NOSE[0] - 5) < 20 && Math.abs(y - NOSE[1]) < 13) return { nose: 1 };
    return id === 1 && S.mode === 'fight' ? { mole: 1 } : id === 2 ? { pete: 1 } : null;
  }
  function click(x, y) {
    mouse = [x, y]; const b = hot.filter(b => inside(b, x, y)).pop(); if (b) return b.f(); if (overUI(x, y)) return;
    const w = what(x, y);
    if (w && w.worm) {
      const [a, c] = wormAt(w.worm); w.worm.who = 'you'; saved++; cue('worm'); P.grab = S.T + .45; if (!P.move) P.dir = R.look(P.x, P.y, a, c);
      parts.push({ worm: 1, x: a, y: c, t0: S.T, len: .45 }, { star: 'starW', x: a, y: c, t0: S.T, len: .34 }); return say(P.x, P.y - 62, 'Saved!', 'c8f27a', '1f4410');
    }
    if (w && w.cloud) { cue('puff'); w.cloud.from = S.T; w.cloud.till = S.T + CLEAR; return; }
    if (w && (w.nose || w.mole)) return attack(!!w.nose);
    if (w && w.pete) { info.open = true; return; }
    info.open = false; const t = R.at(x, y); if (!R.free(...t) || S.T < P.stun) return;
    P.want = null; if (P.thr && !thrown()) P.thr = null; go(u => R.same(u, t), R.mid(...t));
  }
  function hover(x, y) {
    mouse = [x, y]; hover.tile = null; if (held) { held.w.x = clamp(Math.round(x - held.u), -4, W - held.w.w); held.w.y = clamp(Math.round(y - held.v), 0, H - 40); }
    const b = hot.filter(b => inside(b, x, y)).pop(); if (b) return b.plain ? 'default' : 'pointer'; if (overUI(x, y)) return 'default'; if (what(x, y)) return 'pointer';
    const t = R.at(x, y); if (R.free(...t)) hover.tile = t; return 'default';
  }
  function skip() { // to the next part of the fight
    if (S.mode === 'idle' || S.mode === 'done') return begin(); if (S.mode === 'count') { S.zero = S.T; return; } if (S.mode !== 'fight' || S.phase === 'rise') return;
    const next = PLAN[S.phase][1]; worms = []; drop('worm'); drop('mole'); mole.shove = null; openHills(); P.stun = 0; if (!next) { S.hp = 0; return win(); }
    if (S.phase !== 'worms' && S.phase !== 'under' && S.phase !== 'rest' && !mole.up) { mole.rise = mole.to = 0; mole.up = true; } S.hp = Math.min(S.hp, HEALTH * (PLAN[S.phase][0] || 1)); phase(next);
  }
  reset(); [P.x, P.y] = R.mid(...P.tile); R.close(PETE);
  const toggleClothes = () => { clothes.open = !clothes.open; };                  // the button is on the page, under the game (page.js)
  return { S, P, toggleClothes, tick, draw, click, hover, skip, release: () => { held = null; if (info.down) { info.down = false; if (inside(openShop(), ...mouse)) { shop.open = true; shop.say = ''; } } }, look: () => ({ mole, hills, worms, clouds, saved, shop, clothes, fog }), wormAt, gone, opened, target, near, far, attack, info, NOSE, FACE, PETE, R };
})();
