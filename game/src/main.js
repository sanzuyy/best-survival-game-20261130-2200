// Emberfall Vale — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. Screens: title, play, paused, game over.
//
// ?seed=N fixes the world. ?shot=title|day|night|over (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { mulberry32 } from './random.js';
import { createWorld, EVENT_HIT, EVENT_GATHER, EVENT_BUILD, EVENT_EAT, EVENT_HURT, EVENT_KILL, EVENT_OVER, EVENT_DAWN } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(mulberry32(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage off: best lasts this visit only */ }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) { status.textContent = message; }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Day 1. Gather wood and stone before nightfall.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) { best = world.state.score; saveBest(best); }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function sfx(events) {
    if (events & EVENT_HIT) audio.chop();
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_KILL) audio.kill();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const inp = input.read();
    if (inp.mute) {
      const m = audio.toggleMute();
      announce(m ? 'Muted.' : 'Sound on.');
    }
    if (inp.pause && screen !== SCREEN_TITLE && screen !== SCREEN_OVER) {
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
    }
    if (screen === SCREEN_TITLE) {
      if (inp.confirm || inp.click) startGame();
    } else if (screen === SCREEN_OVER) {
      if (inp.restart || inp.confirm || inp.click) startGame();
    } else if (screen === SCREEN_PLAY) {
      accumulator += dt;
      const p = world.state.player;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        let swingAngle = null;
        if (inp.click || inp.mouseDown) {
          const camX = Math.max(0, Math.min(world.state.player.x - 640, 2400 - 1280));
          const camY = Math.max(0, Math.min(world.state.player.y - 400, 1600 - 800));
          const wx = camX + inp.clickX;
          const wy = camY + inp.clickY;
          swingAngle = Math.atan2(wy - p.y, wx - p.x);
        } else if (inp.confirm) {
          swingAngle = p.facing >= 0 ? 0 : Math.PI;
        }
        const events = world.step(STEP, {
          dx: inp.dx, dy: inp.dy,
          swingAngle,
          build: inp.buildCamp ? 'campfire' : inp.buildWall ? 'wall' : null,
          eat: inp.eat, cook: inp.cook,
        });
        sfx(events);
        if (world.state.over) break;
      }
      world.state._mouseX = inp.mouseX;
      world.state._mouseY = inp.mouseY;
    }
    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

window.__emberfall = {
  get state() {
    return {
      screen: shot ? 'shot' : undefined,
      day: world.state.day,
      time: world.state.time,
      hp: world.state.player.hp,
      hunger: world.state.player.hunger,
      inv: world.state.player.inv,
      score: world.state.score,
      wolves: world.state.wolves.length,
      over: world.state.over,
    };
  },
};
