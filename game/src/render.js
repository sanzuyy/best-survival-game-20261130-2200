// Emberfall Vale — all drawing: canvas 2D, everything drawn in code, no images.
import { WORLD_W, WORLD_H, DAY_LEN, CYCLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 800;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = VIEW_W * dpr;
    canvas.height = VIEW_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function camera(state) {
    const p = state.player;
    let cx = clamp(p.x - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W));
    let cy = clamp(p.y - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H));
    if (state.shake > 0) {
      cx += (Math.random() - 0.5) * state.shake * 22;
      cy += (Math.random() - 0.5) * state.shake * 22;
    }
    return { x: cx, y: cy };
  }

  function nightAlpha(state) {
    const t = state.time;
    if (t < DAY_LEN - 8) return 0;
    if (t < DAY_LEN) return (t - (DAY_LEN - 8)) / 8 * 0.55;
    if (t < CYCLE - 8) return 0.55;
    return 0.55 * (1 - (t - (CYCLE - 8)) / 8);
  }

  function drawGround(state, cam) {
    // Grass base with a soft checker of two greens, drawn per tile in view.
    const T = 80;
    const x0 = Math.max(0, Math.floor(cam.x / T) * T);
    const y0 = Math.max(0, Math.floor(cam.y / T) * T);
    for (let y = y0; y < cam.y + VIEW_H + T; y += T) {
      for (let x = x0; x < cam.x + VIEW_W + T; x += T) {
        const odd = ((x / T) + (y / T)) % 2 === 0;
        ctx.fillStyle = odd ? '#5b9a49' : '#579247';
        ctx.fillRect(x - cam.x, y - cam.y, T, T);
      }
    }
    // Pond.
    const pond = state.pond;
    ctx.fillStyle = '#3f7fb8';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b9ed1';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx * 0.78, pond.ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    // Decor.
    for (const d of state.decor) {
      const sx = d.x - cam.x, sy = d.y - cam.y;
      if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
      if (d.kind === 'flower') {
        ctx.fillStyle = d.seed < 0.5 ? '#ffd166' : '#f4a7c3';
        ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(sx - 2, sy - 2, 1.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#4c7f3a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy); ctx.lineTo(sx - 4, sy - 7);
        ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 9);
        ctx.moveTo(sx + 3, sy); ctx.lineTo(sx + 4, sy - 7);
        ctx.stroke();
      }
    }
  }

  function drawResource(res, cam) {
    const sx = res.x - cam.x, sy = res.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
    if (res.hp <= 0) {
      // Bush stump regrowing.
      if (res.kind === 'bush') {
        ctx.fillStyle = '#3f6b2f';
        ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    if (res.kind === 'tree') {
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(sx - 5, sy - 6, 10, 26);
      const wob = Math.sin(res.seed * 40) * 3;
      ctx.fillStyle = '#2f7a33';
      ctx.beginPath(); ctx.arc(sx + wob, sy - 22, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f9c46';
      ctx.beginPath(); ctx.arc(sx - 8 + wob, sy - 30, 16, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 9 + wob, sy - 30, 15, 0, Math.PI * 2); ctx.fill();
      if (res.hp < res.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(sx - 14, sy - 52, 28, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(sx - 14, sy - 52, 28 * (res.hp / res.maxHp), 5);
      }
    } else if (res.kind === 'rock') {
      ctx.fillStyle = '#8d97a1';
      ctx.beginPath();
      ctx.moveTo(sx - 22, sy + 12); ctx.lineTo(sx - 14, sy - 16); ctx.lineTo(sx + 6, sy - 22);
      ctx.lineTo(sx + 22, sy - 4); ctx.lineTo(sx + 16, sy + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aab4be';
      ctx.beginPath();
      ctx.moveTo(sx - 14, sy - 16); ctx.lineTo(sx + 6, sy - 22); ctx.lineTo(sx + 2, sy - 6); ctx.lineTo(sx - 12, sy - 2);
      ctx.closePath(); ctx.fill();
      if (res.hp < res.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(sx - 14, sy - 30, 28, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(sx - 14, sy - 30, 28 * (res.hp / res.maxHp), 5);
      }
    } else {
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath(); ctx.arc(sx, sy, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx - 10, sy + 4, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 10, sy + 4, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e85d75';
      const spots = [[-8, -4], [4, -8], [10, 2], [-2, 6], [0, -2]];
      for (const [ox, oy] of spots) { ctx.beginPath(); ctx.arc(sx + ox, sy + oy, 3, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function drawStructure(s, cam) {
    const sx = s.x - cam.x, sy = s.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) return;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7a7f87';
      ctx.beginPath(); ctx.arc(sx - 10, sy + 8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 10, sy + 8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy + 10, 9, 0, Math.PI * 2); ctx.fill();
      const f = 1 + Math.sin(s.t * 9) * 0.15;
      ctx.fillStyle = '#ff7b2f';
      ctx.beginPath();
      ctx.moveTo(sx - 9, sy + 6);
      ctx.quadraticCurveTo(sx - 4, sy - 16 * f, sx, sy - 22 * f);
      ctx.quadraticCurveTo(sx + 4, sy - 16 * f, sx + 9, sy + 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy + 6);
      ctx.quadraticCurveTo(sx - 2, sy - 8 * f, sx, sy - 12 * f);
      ctx.quadraticCurveTo(sx + 2, sy - 8 * f, sx + 5, sy + 6);
      ctx.closePath(); ctx.fill();
    } else {
      // Spike wall: crossed logs with points.
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(sx - 26, sy - 8, 52, 14);
      ctx.fillStyle = '#a9743c';
      ctx.fillRect(sx - 26, sy - 8, 52, 5);
      ctx.fillStyle = '#d9c9a8';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 11 - 4, sy - 6); ctx.lineTo(sx + i * 11, sy - 24); ctx.lineTo(sx + i * 11 + 4, sy - 6);
        ctx.closePath(); ctx.fill();
      }
      if (s.hp < s.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(sx - 26, sy + 12, 52, 5);
        ctx.fillStyle = '#e63946';
        ctx.fillRect(sx - 26, sy + 12, 52 * (s.hp / s.maxHp), 5);
      }
    }
  }

  function drawWolf(w, cam) {
    const sx = w.x - cam.x, sy = w.y - cam.y;
    if (sx < -50 || sx > VIEW_W + 50 || sy < -50 || sy > VIEW_H + 50) return;
    const bob = Math.sin(w.walkT * 10) * 2;
    ctx.fillStyle = '#6d7280';
    // Tail.
    ctx.beginPath(); ctx.moveTo(sx - 18, sy - 2 + bob); ctx.lineTo(sx - 30, sy - 10 + bob); ctx.lineTo(sx - 28, sy + 2 + bob); ctx.closePath(); ctx.fill();
    // Body.
    ctx.beginPath(); ctx.ellipse(sx, sy + bob, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    // Head.
    ctx.beginPath(); ctx.arc(sx + 20, sy - 4 + bob, 11, 0, Math.PI * 2); ctx.fill();
    // Ears.
    ctx.beginPath(); ctx.moveTo(sx + 14, sy - 12 + bob); ctx.lineTo(sx + 16, sy - 22 + bob); ctx.lineTo(sx + 21, sy - 12 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 22, sy - 12 + bob); ctx.lineTo(sx + 25, sy - 22 + bob); ctx.lineTo(sx + 28, sy - 11 + bob); ctx.closePath(); ctx.fill();
    // Snout + eye.
    ctx.fillStyle = '#434855';
    ctx.beginPath(); ctx.arc(sx + 29, sy - 1 + bob, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath(); ctx.arc(sx + 23, sy - 6 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
    // Legs.
    ctx.strokeStyle = '#434855';
    ctx.lineWidth = 3;
    const lp = Math.sin(w.walkT * 12) * 4;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 8 + bob); ctx.lineTo(sx - 12 + lp, sy + 18);
    ctx.moveTo(sx + 10, sy + 8 + bob); ctx.lineTo(sx + 10 - lp, sy + 18);
    ctx.stroke();
    if (w.hp < 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(sx - 16, sy - 30, 32, 4);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(sx - 16, sy - 30, 32 * (w.hp / 3), 4);
    }
  }

  function drawPlayer(p, cam) {
    const sx = p.x - cam.x, sy = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.walkT * 12) * 2 : Math.sin(p.walkT * 2) * 0.8;
    const hurt = p.hurtT > 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 16, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Legs.
    ctx.strokeStyle = '#3d2b1f';
    ctx.lineWidth = 5;
    const lp = p.moving ? Math.sin(p.walkT * 12) * 5 : 0;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy + 6); ctx.lineTo(sx - 5 + lp, sy + 16);
    ctx.moveTo(sx + 5, sy + 6); ctx.lineTo(sx + 5 - lp, sy + 16);
    ctx.stroke();
    // Body (green tunic).
    ctx.fillStyle = hurt ? '#c94f4f' : '#3e7d44';
    ctx.beginPath();
    ctx.moveTo(sx - 11, sy + 10); ctx.lineTo(sx - 9, sy - 10); ctx.lineTo(sx + 9, sy - 10); ctx.lineTo(sx + 11, sy + 10);
    ctx.closePath(); ctx.fill();
    // Belt.
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx - 10, sy + 2, 20, 4);
    // Head + hood.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(sx, sy - 16, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hurt ? '#c94f4f' : '#2e5d33';
    ctx.beginPath(); ctx.arc(sx, sy - 18, 10, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 10, sy - 18); ctx.lineTo(sx - 13, sy - 6); ctx.lineTo(sx - 4, sy - 14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 10, sy - 18); ctx.lineTo(sx + 13, sy - 6); ctx.lineTo(sx + 4, sy - 14); ctx.closePath(); ctx.fill();
    // Axe, swings with the arm.
    const baseAng = p.swing > 0 ? p.swingAngle : (p.facing >= 0 ? 0.5 : Math.PI - 0.5);
    const swingArc = p.swing > 0 ? Math.sin((1 - p.swing / 0.34) * Math.PI) * 1.4 : 0;
    const ang = baseAng - swingArc * (p.facing >= 0 ? 1 : -1);
    const hx = sx + Math.cos(ang) * 20, hy = sy - 4 + Math.sin(ang) * 20;
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx + p.facing * 8, sy - 2); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#c7d0d8';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(ang + 0.9) * 12, hy + Math.sin(ang + 0.9) * 12);
    ctx.lineTo(hx + Math.cos(ang - 0.9) * 12, hy + Math.sin(ang - 0.9) * 12);
    ctx.closePath(); ctx.fill();
  }

  // Night is drawn on an offscreen layer: fill it dark, punch light holes
  // in the layer alone (destination-out on the main canvas would erase
  // the ground and the player too), then lay the layer over the scene.
  let nightLayer = null;
  let nightCtx = null;
  function drawNight(state, cam) {
    const a = nightAlpha(state);
    if (a <= 0) return;
    if (!nightLayer) {
      nightLayer = document.createElement('canvas');
      nightLayer.width = VIEW_W;
      nightLayer.height = VIEW_H;
      nightCtx = nightLayer.getContext('2d');
    }
    nightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    nightCtx.globalCompositeOperation = 'source-over';
    nightCtx.fillStyle = `rgba(8, 12, 38, ${a})`;
    nightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
    nightCtx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const px = p.x - cam.x, py = p.y - cam.y;
    const glow = nightCtx.createRadialGradient(px, py, 10, px, py, 240);
    glow.addColorStop(0, 'rgba(0,0,0,0.95)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    nightCtx.fillStyle = glow;
    nightCtx.beginPath(); nightCtx.arc(px, py, 240, 0, Math.PI * 2); nightCtx.fill();
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const g2 = nightCtx.createRadialGradient(sx, sy, 10, sx, sy, 230);
      g2.addColorStop(0, 'rgba(0,0,0,0.95)');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      nightCtx.fillStyle = g2;
      nightCtx.beginPath(); nightCtx.arc(sx, sy, 230, 0, Math.PI * 2); nightCtx.fill();
    }
    ctx.drawImage(nightLayer, 0, 0);
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }

  function drawHud(state, screen) {
    const p = state.player;
    ctx.textBaseline = 'alphabetic';
    // Top-left: health + hunger.
    bar(16, 16, 220, 20, p.hp / 100, p.hp > 30 ? '#e63946' : '#ff2e2e', `HP ${Math.ceil(p.hp)}`);
    bar(16, 42, 220, 20, p.hunger / 100, '#ffb703', `FOOD ${Math.ceil(p.hunger)}`);
    // Top-centre: day + time dial (label left, sun/moon arc right).
    const night = state.time >= DAY_LEN;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW_W / 2 - 150, 12, 300, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${state.day} — ${night ? 'NIGHT' : 'DAY'}`, VIEW_W / 2 - 32, 40);
    // Sun/moon arc.
    const frac = state.time / CYCLE;
    const ang = Math.PI * (1 - frac);
    const arcCx = VIEW_W / 2 + 118;
    const arcCy = 46;
    const cx = arcCx + Math.cos(ang) * 15;
    const cy = arcCy - Math.sin(ang) * 11;
    ctx.fillStyle = night ? '#f4f1de' : '#ffd166';
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(arcCx, arcCy, 15, Math.PI, 0); ctx.stroke();
    // Top-right: score.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW_W - 196, 12, 180, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${state.score}`, VIEW_W - 28, 31);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`wolves ${state.kills} · built ${state.built}`, VIEW_W - 28, 48);
    // Bottom-left: inventory.
    const inv = p.inv;
    const items = [
      ['WOOD', inv.wood, '#a9743c'],
      ['STONE', inv.stone, '#9aa3ad'],
      ['BERRY', inv.berry, '#e85d75'],
      ['MEAT', inv.meat, '#ffb199'],
      ['COOKED', inv.cooked, '#ffd166'],
    ];
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(16, VIEW_H - 58, 56 * items.length + 16, 42);
    items.forEach(([name, n, color], i) => {
      const x = 44 + i * 56;
      ctx.fillStyle = '#ddd';
      ctx.font = '8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(name, x, VIEW_H - 46);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, VIEW_H - 36, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(String(n), x, VIEW_H - 20);
    });
    // Bottom-right: build hints.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW_W - 330, VIEW_H - 52, 314, 36);
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('1 campfire (3 wood 2 stone) · 2 wall (4 wood)', VIEW_W - 28, VIEW_H - 36);
    ctx.fillStyle = '#ddd';
    ctx.fillText('E eat · C cook at fire · P pause · M mute', VIEW_W - 28, VIEW_H - 21);
    // Hunger warning.
    if (p.hunger <= 25 && screen === SCREEN_PLAY) {
      ctx.fillStyle = '#ffb703';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HUNGRY — press E to eat a berry', VIEW_W / 2, 84);
    }
    // Night warning.
    if (night && state.wolves.length > 0 && screen === SCREEN_PLAY) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`WOLVES NEAR — ${state.wolves.length} hunting you!`, VIEW_W / 2, 108);
    }
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 16, 10, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = accent;
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW_W / 2, 240);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 32));
  }

  function draw(state, screen, best) {
    const cam = camera(state);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawGround(state, cam);
    // Draw order: structures under player, resources, wolves, player, particles.
    const all = [];
    for (const s of state.structures) all.push({ y: s.y, f: () => drawStructure(s, cam) });
    for (const r of state.resources) all.push({ y: r.y, f: () => drawResource(r, cam) });
    for (const w of state.wolves) all.push({ y: w.y, f: () => drawWolf(w, cam) });
    all.push({ y: state.player.y, f: () => drawPlayer(state.player, cam) });
    all.sort((a, b) => a.y - b.y);
    for (const it of all) it.f();
    // Particles + floaters.
    for (const pt of state.particles) {
      ctx.globalAlpha = 1 - pt.t / pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = 1 - f.t / 1.1;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
    drawNight(state, cam);
    if (screen === SCREEN_TITLE) {
      panel('EMBERFALL VALE', [
        'Survive the vale. Gather by day, build by firelight,',
        'and hold off the wolves when night falls.',
        '',
        'WASD / arrows — move · mouse click — chop, mine, pick, fight',
        '1 campfire · 2 spike wall · E eat · C cook at a fire · P pause',
        '',
        'Click or press Enter to begin',
      ], '#ffb347');
      // A little campfire vignette on the title.
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`Best score: ${best}`, VIEW_W / 2, 560);
    } else if (screen === SCREEN_PAUSED) {
      panel('PAUSED', ['Press P or Esc to keep surviving.', `Day ${state.day} · score ${state.score}`], '#a5e08a');
    } else if (screen === SCREEN_OVER) {
      panel('THE VALE CLAIMS YOU', [
        `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · score ${state.score} · best ${Math.max(best, state.score)}`,
        `Wolves slain ${state.kills} · gathered ${state.gathered} · built ${state.built}`,
        '',
        'Press R or click to try again',
      ], '#e63946');
    }
    if (screen !== SCREEN_TITLE) drawHud(state, screen);
    // Mouse aim cursor ring.
    if (screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(state._mouseX ?? VIEW_W / 2, state._mouseY ?? VIEW_H / 2, 10, 0, Math.PI * 2); ctx.stroke();
    }
  }

  return { draw, VIEW_W, VIEW_H };
}
