// Emberfall Vale — screenshot staging: play the real rules forward from a
// fresh world with a scripted autopilot, so each shot is a frame a real
// short game produces, and the same seed always gives the same frame.
import { STEP, DAY_LEN, CYCLE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

function nearestResource(state, kinds) {
  const p = state.player;
  let best = null, bd = 1e9;
  for (const r of state.resources) {
    if (r.hp <= 0) continue;
    if (kinds && !kinds.includes(r.kind)) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    if (d < bd) { bd = d; best = r; }
  }
  return best ? { r: best, d: bd } : null;
}

function nearestWolf(state) {
  const p = state.player;
  let best = null, bd = 1e9;
  for (const w of state.wolves) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < bd) { bd = d; best = w; }
  }
  return best ? { w: best, d: bd } : null;
}

function nearestCampfire(state) {
  const p = state.player;
  let best = null, bd = 1e9;
  for (const s of state.structures) {
    if (s.kind !== 'campfire') continue;
    const d = dist(p.x, p.y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best ? { s: best, d: bd } : null;
}

// Autopilot: gather by day, fight wolves at night, huddle by the fire when hurt.
// `brave` false means it stands still (used for the game-over shot).
function autopilot(state, brave) {
  const p = state.player;
  const input = { dx: 0, dy: 0, swingAngle: null, build: null, eat: false, cook: false };
  if (!brave) return input;
  const night = state.time >= DAY_LEN;
  const wolf = nearestWolf(state);
  const fire = nearestCampfire(state);
  // Eat when hungry and food is at hand.
  if (p.hunger < 45 && (p.inv.berry > 0 || p.inv.cooked > 0)) input.eat = true;
  // Cook meat at the fire.
  if (p.inv.meat > 0 && fire && fire.d < 120) input.cook = true;
  // Build a campfire once we can afford it and none stands.
  if (!fire && p.inv.wood >= 3 && p.inv.stone >= 2 && !night) input.build = 'campfire';
  // At night, the fire is home: go there first, stay there, and only step
  // out to fight a wolf that comes close while we are healthy.
  if (night && fire) {
    if (fire.d > 60) {
      const mx = fire.s.x - p.x, my = fire.s.y - p.y;
      const len = Math.hypot(mx, my) || 1;
      input.dx = mx / len; input.dy = my / len;
      return input;
    }
    if (wolf && wolf.d < 90 && p.hp > 50) {
      const a = Math.atan2(wolf.w.y - p.y, wolf.w.x - p.x);
      if (wolf.d < 70) input.swingAngle = a;
      const mx = wolf.w.x - p.x, my = wolf.w.y - p.y;
      const len = Math.hypot(mx, my) || 1;
      input.dx = mx / len; input.dy = my / len;
    }
    return input;
  }
  // Fight the closest wolf when it is near.
  if (wolf && wolf.d < 220) {
    const a = Math.atan2(wolf.w.y - p.y, wolf.w.x - p.x);
    if (wolf.d < 70) input.swingAngle = a;
    const mx = wolf.w.x - p.x, my = wolf.w.y - p.y;
    const len = Math.hypot(mx, my) || 1;
    input.dx = mx / len; input.dy = my / len;
    return input;
  }
  // At night with no wolf close, stay near the fire.
  if (night && fire && fire.d > 90) {
    const mx = fire.s.x - p.x, my = fire.s.y - p.y;
    const len = Math.hypot(mx, my) || 1;
    input.dx = mx / len; input.dy = my / len;
    return input;
  }
  // Otherwise gather the nearest resource.
  const target = nearestResource(state, night ? ['bush', 'tree'] : null);
  if (target) {
    const a = Math.atan2(target.r.y - p.y, target.r.x - p.x);
    if (target.d < 66) input.swingAngle = a;
    const mx = target.r.x - p.x, my = target.r.y - p.y;
    const len = Math.hypot(mx, my) || 1;
    input.dx = mx / len; input.dy = my / len;
  }
  return input;
}

function runSteps(world, seconds, brave) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const ev = world.step(STEP, autopilot(world.state, brave));
    if (ev & 64) break; // EVENT_OVER
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'title' || (name !== 'day' && name !== 'night' && name !== 'over')) {
    runSteps(world, 6, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    runSteps(world, 46, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Play to just after dusk, so wolves are on screen and the fire is lit.
    runSteps(world, DAY_LEN + 20, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // over: gather a little, then stand still while the night wolves close in.
  runSteps(world, 30, true);
  runSteps(world, CYCLE - 30 + 40, false);
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
