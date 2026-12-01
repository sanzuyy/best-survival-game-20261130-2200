// Emberfall Vale — survival simulation core (no DOM here, pure logic).
// A seeded world: trees to chop, rocks to mine, berry bushes to pick,
// wolves that hunt at night, and campfires + spike walls the player builds.
import { mulberry32 } from './random.js';

export const WORLD_W = 2400;
export const WORLD_H = 1600;
export const DAY_LEN = 75; // seconds of daylight
export const NIGHT_LEN = 45; // seconds of night
export const CYCLE = DAY_LEN + NIGHT_LEN;
export const STEP = 1 / 60;

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_BUILD = 4;
export const EVENT_EAT = 8;
export const EVENT_HURT = 16;
export const EVENT_KILL = 32;
export const EVENT_OVER = 64;
export const EVENT_DAWN = 128;

const PLAYER_SPEED = 175;
const SWING_TIME = 0.34;
const SWING_RANGE = 78;
const WOLF_SPEED = 138;
const WOLF_HP = 3;
const WOLF_BITE = 8;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

export function createWorld(rng) {
  const state = {
    rng,
    time: 0, // seconds inside the current day cycle
    day: 1,
    player: null,
    resources: [],
    wolves: [],
    structures: [],
    particles: [],
    floaters: [],
    score: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    over: false,
    won: false,
    nightSpawned: 0,
    nextWolfAt: 0,
    shake: 0,
  };

  function reset() {
    state.time = 0;
    state.day = 1;
    state.resources = [];
    state.wolves = [];
    state.structures = [];
    state.particles = [];
    state.floaters = [];
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.built = 0;
    state.over = false;
    state.nightSpawned = 0;
    state.nextWolfAt = 0;
    state.shake = 0;
    const r = state.rng;
    // Pond: one calm pool somewhere off-centre.
    state.pond = { x: 420 + r() * 1560, y: 300 + r() * 1000, rx: 150 + r() * 90, ry: 95 + r() * 60 };
    const clearOfPond = (x, y, pad) => {
      const dx = (x - state.pond.x) / (state.pond.rx + pad);
      const dy = (y - state.pond.y) / (state.pond.ry + pad);
      return dx * dx + dy * dy > 1;
    };
    const place = (kind, count, minGap) => {
      let tries = 0;
      while (count > 0 && tries < 4000) {
        tries += 1;
        const x = 70 + r() * (WORLD_W - 140);
        const y = 70 + r() * (WORLD_H - 140);
        if (!clearOfPond(x, y, 60)) continue;
        if (Math.abs(x - WORLD_W / 2) < 90 && Math.abs(y - WORLD_H / 2) < 90) continue;
        let ok = true;
        for (const o of state.resources) {
          if (dist(x, y, o.x, o.y) < minGap) { ok = false; break; }
        }
        if (!ok) continue;
        const base = { kind, x, y, hp: kind === 'bush' ? 1 : 3, maxHp: kind === 'bush' ? 1 : 3, seed: r(), regrow: 0 };
        state.resources.push(base);
        count -= 1;
      }
    };
    place('tree', 72, 46);
    place('rock', 34, 60);
    place('bush', 30, 55);
    // Decorative flowers / tufts, not interactive.
    state.decor = [];
    for (let i = 0; i < 160; i += 1) {
      const x = 30 + r() * (WORLD_W - 60);
      const y = 30 + r() * (WORLD_H - 60);
      if (!clearOfPond(x, y, 20)) continue;
      state.decor.push({ x, y, kind: r() < 0.5 ? 'flower' : 'tuft', seed: r() });
    }
    state.player = {
      x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0,
      hp: 100, hunger: 100, facing: 1, swing: 0, swingAngle: 0,
      inv: { wood: 0, stone: 0, berry: 2, meat: 0, cooked: 0 },
      hurtT: 0, walkT: 0, moving: false,
    };
  }

  function isNight() { return state.time >= DAY_LEN; }

  function dayFrac() { return state.time / CYCLE; }

  function nearestCampfire(x, y) {
    let best = null, bd = 1e9;
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best ? { s: best, d: bd } : null;
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, t: 0 });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = state.rng() * Math.PI * 2;
      const sp = 40 + state.rng() * 90;
      state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.4 + state.rng() * 0.3, color });
    }
  }

  function swingAt(angle) {
    const p = state.player;
    if (p.swing > 0 || state.over) return 0;
    p.swing = SWING_TIME;
    p.swingAngle = angle;
    let events = 0;
    const px = p.x + Math.cos(angle) * 34;
    const py = p.y + Math.sin(angle) * 34;
    // Hit the closest resource inside the swing arc.
    let best = null, bd = SWING_RANGE;
    for (const res of state.resources) {
      if (res.hp <= 0) continue;
      const d = dist(px, py, res.x, res.y);
      if (d > bd) continue;
      const a = Math.atan2(res.y - p.y, res.x - p.x);
      let diff = Math.abs(a - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) continue;
      best = res; bd = d;
    }
    if (best) {
      best.hp -= 1;
      burst(best.x, best.y, best.kind === 'tree' ? '#7ec850' : best.kind === 'rock' ? '#9aa3ad' : '#e85d75', 6);
      events |= EVENT_HIT;
      if (best.hp <= 0) {
        if (best.kind === 'tree') { p.inv.wood += 3; addFloater(best.x, best.y - 20, '+3 wood', '#a5e08a'); }
        if (best.kind === 'rock') { p.inv.stone += 3; addFloater(best.x, best.y - 20, '+3 stone', '#c7d0d8'); }
        if (best.kind === 'bush') { p.inv.berry += 2; addFloater(best.x, best.y - 20, '+2 berry', '#ff8fa3'); best.regrow = 45; }
        state.gathered += 1;
        events |= EVENT_GATHER;
      }
      return events;
    }
    // Hit the closest wolf inside the swing arc.
    let wolf = null; bd = SWING_RANGE;
    for (const w of state.wolves) {
      const d = dist(px, py, w.x, w.y);
      if (d > bd) continue;
      const a = Math.atan2(w.y - p.y, w.x - p.x);
      let diff = Math.abs(a - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) continue;
      wolf = w; bd = d;
    }
    if (wolf) {
      wolf.hp -= 1;
      wolf.hitT = 0.25;
      wolf.kx = Math.cos(angle) * 260;
      wolf.ky = Math.sin(angle) * 260;
      burst(wolf.x, wolf.y, '#e8e8e8', 5);
      events |= EVENT_HIT;
      if (wolf.hp <= 0) {
        wolf.dead = true;
        p.inv.meat += 1;
        state.kills += 1;
        addFloater(wolf.x, wolf.y - 18, '+1 meat', '#ffb199');
        events |= EVENT_KILL;
      }
      return events;
    }
    return events;
  }

  function tryBuild(kind) {
    const p = state.player;
    if (state.over) return 0;
    if (kind === 'campfire') {
      if (p.inv.wood < 3 || p.inv.stone < 2) return 0;
      p.inv.wood -= 3; p.inv.stone -= 2;
      state.structures.push({ kind: 'campfire', x: p.x + p.facing * 46, y: p.y + 30, hp: 999, t: 0 });
    } else if (kind === 'wall') {
      if (p.inv.wood < 4) return 0;
      p.inv.wood -= 4;
      state.structures.push({ kind: 'wall', x: p.x + p.facing * 52, y: p.y, hp: 30, maxHp: 30, t: 0 });
    } else return 0;
    state.built += 1;
    burst(p.x + p.facing * 46, p.y + 20, '#ffb347', 10);
    return EVENT_BUILD;
  }

  function tryEat() {
    const p = state.player;
    if (state.over) return 0;
    if (p.inv.cooked > 0) {
      p.inv.cooked -= 1; p.hunger = clamp(p.hunger + 45, 0, 100); p.hp = clamp(p.hp + 10, 0, 100);
      addFloater(p.x, p.y - 30, '+45 food', '#ffd166');
      return EVENT_EAT;
    }
    if (p.inv.berry > 0) {
      p.inv.berry -= 1; p.hunger = clamp(p.hunger + 25, 0, 100);
      addFloater(p.x, p.y - 30, '+25 food', '#ff8fa3');
      return EVENT_EAT;
    }
    if (p.inv.meat > 0) {
      p.inv.meat -= 1; p.hunger = clamp(p.hunger + 12, 0, 100); p.hp = clamp(p.hp - 4, 0, 100);
      addFloater(p.x, p.y - 30, '+12 food (raw)', '#ffb199');
      return EVENT_EAT;
    }
    return 0;
  }

  function tryCook() {
    const p = state.player;
    if (state.over || p.inv.meat <= 0) return 0;
    const near = nearestCampfire(p.x, p.y);
    if (!near || near.d > 130) return 0;
    p.inv.meat -= 1; p.inv.cooked += 1;
    addFloater(p.x, p.y - 30, 'cooked!', '#ffd166');
    return EVENT_EAT;
  }

  function spawnWolf() {
    const p = state.player;
    const a = state.rng() * Math.PI * 2;
    const d = 520 + state.rng() * 160;
    const x = clamp(p.x + Math.cos(a) * d, 40, WORLD_W - 40);
    const y = clamp(p.y + Math.sin(a) * d, 40, WORLD_H - 40);
    state.wolves.push({ x, y, hp: WOLF_HP, hitT: 0, kx: 0, ky: 0, biteT: 0, walkT: state.rng() * 10, dead: false, wallT: 0 });
  }

  function collideCircle(x, y, r) {
    // Keep out of resources (trees/rocks are solid) and walls.
    for (const res of state.resources) {
      if (res.hp <= 0 || res.kind === 'bush') continue;
      const rr = res.kind === 'tree' ? 20 : 24;
      const d = dist(x, y, res.x, res.y);
      if (d < r + rr && d > 0.01) {
        const push = (r + rr - d) / d;
        x = res.x + (x - res.x) * (1 + push * 0.999);
        y = res.y + (y - res.y) * (1 + push * 0.999);
      }
    }
    for (const s of state.structures) {
      if (s.kind !== 'wall') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < r + 26 && d > 0.01) {
        const push = (r + 26 - d) / d;
        x = s.x + (x - s.x) * (1 + push * 0.999);
        y = s.y + (y - s.y) * (1 + push * 0.999);
      }
    }
    return { x, y };
  }

  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;
    state.time += dt;
    if (state.time >= CYCLE) {
      state.time -= CYCLE;
      state.day += 1;
      state.nightSpawned = 0;
      state.wolves = [];
      state.nextWolfAt = 0;
      events |= EVENT_DAWN;
    }
    const night = isNight();
    // Night spawns.
    if (night) {
      const want = Math.min(2 + state.day, 7);
      if (state.nightSpawned < want && state.time >= DAY_LEN + state.nightSpawned * 14) {
        spawnWolf();
        state.nightSpawned += 1;
      }
    }
    // Movement.
    const mx = input.dx || 0, my = input.dy || 0;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.01;
    if (p.moving) {
      const nx = clamp(p.x + (mx / len) * PLAYER_SPEED * dt, 24, WORLD_W - 24);
      const ny = clamp(p.y + (my / len) * PLAYER_SPEED * dt, 24, WORLD_H - 24);
      const fixed = collideCircle(nx, ny, 16);
      p.x = clamp(fixed.x, 24, WORLD_W - 24);
      p.y = clamp(fixed.y, 24, WORLD_H - 24);
      if (Math.abs(mx) > 0.01) p.facing = mx > 0 ? 1 : -1;
      p.walkT += dt;
    }
    if (input.swingAngle !== null && input.swingAngle !== undefined) events |= swingAt(input.swingAngle);
    if (input.build) events |= tryBuild(input.build);
    if (input.eat) events |= tryEat();
    if (input.cook) events |= tryCook();
    if (p.swing > 0) p.swing -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    // Hunger + health.
    p.hunger = clamp(p.hunger - dt * (100 / 210), 0, 100);
    const nearFire = nearestCampfire(p.x, p.y);
    if (nearFire && nearFire.d < 140) p.hp = clamp(p.hp + dt * 1.5, 0, 100);
    if (p.hunger <= 0) p.hp -= dt * 2;
    // Bush regrowth.
    for (const res of state.resources) {
      if (res.kind === 'bush' && res.hp <= 0) {
        res.regrow -= dt;
        if (res.regrow <= 0) { res.hp = 1; res.maxHp = 1; }
      }
    }
    // Wolves.
    for (const w of state.wolves) {
      if (w.dead) continue;
      w.walkT += dt;
      if (w.hitT > 0) w.hitT -= dt;
      if (w.biteT > 0) w.biteT -= dt;
      // Knockback slide.
      w.x += w.kx * dt; w.y += w.ky * dt;
      w.kx *= 0.86; w.ky *= 0.86;
      const d = dist(w.x, w.y, p.x, p.y);
      // A campfire is a safe zone: wolves will not step inside its light.
      const fire = nearestCampfire(w.x, w.y);
      let tx = p.x, ty = p.y;
      if (fire && fire.d < 130) {
        tx = w.x + (w.x - fire.s.x);
        ty = w.y + (w.y - fire.s.y);
      }
      const td = dist(w.x, w.y, tx, ty);
      if (td > 1) {
        const sp = WOLF_SPEED * (w.hitT > 0 ? 0.4 : 1);
        const nx = w.x + ((tx - w.x) / td) * sp * dt;
        const ny = w.y + ((ty - w.y) / td) * sp * dt;
        const fixed = collideCircle(nx, ny, 14);
        // Walls block wolves; a wolf pressed against a wall chews it.
        let blocked = false;
        for (const s of state.structures) {
          if (s.kind !== 'wall') continue;
          if (dist(nx, ny, s.x, s.y) < 40) { blocked = true; w.wallT += dt; if (w.wallT > 0.6) { s.hp -= 5; w.wallT = 0; burst(s.x, s.y, '#c98f4e', 4); } break; }
        }
        if (!blocked) { w.x = clamp(fixed.x, 24, WORLD_W - 24); w.y = clamp(fixed.y, 24, WORLD_H - 24); w.wallT = 0; }
      }
      if (d < 34 && w.biteT <= 0) {
        w.biteT = 1.0;
        p.hp -= WOLF_BITE;
        p.hurtT = 0.35;
        state.shake = 0.3;
        burst(p.x, p.y, '#e63946', 6);
        events |= EVENT_HURT;
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);
    state.structures = state.structures.filter((s) => s.hp > 0);
    // Particles + floaters.
    for (const pt of state.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt; }
    state.particles = state.particles.filter((pt) => pt.t < pt.life);
    for (const f of state.floaters) { f.t += dt; f.y -= 26 * dt; }
    state.floaters = state.floaters.filter((f) => f.t < 1.1);
    if (state.shake > 0) state.shake -= dt;
    for (const s of state.structures) s.t += dt;
    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    state.score = (state.day - 1) * 100 + state.gathered * 2 + state.kills * 25 + state.built * 10;
    return events;
  }

  reset();
  return { state, reset, step, isNight, dayFrac, swingAt, tryBuild, tryEat, tryCook };
}

export function mulberry32Factory(seed) { return mulberry32(seed); }
