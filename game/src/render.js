// Everything the eye sees: the coastal circuit, the cars, the HUD and the
// screens. The world is drawn in world coordinates under a camera that
// follows the player; the HUD and the screens are drawn in screen
// coordinates on top. Nothing here loads a file: the track, the trees, the
// sea and the cars are all painted from the world state.
import { CAR, RACE_LAPS, VIEW, WORLD } from './config.js';
import { formatTime, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './world.js';
import { forwardSpeed } from './cars.js';
import { pointAt } from './track.js';

export const START_BUTTON = { x: 490, y: 438, w: 300, h: 64 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The track's bounding box, for the minimap. */
let mapBox = null;
function getMapBox(track) {
  if (mapBox) return mapBox;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  mapBox = { minX, minY, maxX, maxY };
  return mapBox;
}

function drawGround(ctx, world) {
  const { track } = world;
  // Grass, sunset-tinted, with a soft vignette toward the sea.
  const g = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  g.addColorStop(0, '#4d8340');
  g.addColorStop(0.55, '#43763a');
  g.addColorStop(1, '#3a6a3c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (const s of world.decorations.speckles) {
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  // The sea, bottom-right, with a sand band between it and the grass.
  ctx.fillStyle = '#e8d5a3';
  ctx.beginPath();
  ctx.moveTo(2280, 1420);
  ctx.quadraticCurveTo(2440, 1500, 2600, 1560);
  ctx.lineTo(2600, 1800);
  ctx.lineTo(2280, 1800);
  ctx.quadraticCurveTo(2220, 1620, 2280, 1420);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f7fb8';
  ctx.beginPath();
  ctx.moveTo(2340, 1470);
  ctx.quadraticCurveTo(2480, 1540, 2600, 1600);
  ctx.lineTo(2600, 1800);
  ctx.lineTo(2340, 1800);
  ctx.quadraticCurveTo(2290, 1640, 2340, 1470);
  ctx.closePath();
  ctx.fill();
  // Wave lines on the water, drifting with the cosmetic clock.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const wob = Math.sin(world.cosmeticT * 0.7) * 6;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    const y = 1560 + i * 58 + wob * (i % 2 === 0 ? 1 : -1);
    ctx.moveTo(2380 + i * 12, y);
    ctx.quadraticCurveTo(2480, y + 14, 2600, y - 6);
    ctx.stroke();
  }
  // The asphalt: one thick stroke along the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#33383f';
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();
  // Edge lines, white, just inside the asphalt edge.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    track.samples.forEach((p, i) => {
      const x = p.x - Math.sin(p.angle) * side * (track.halfWidth - 5);
      const y = p.y + Math.cos(p.angle) * side * (track.halfWidth - 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Kerbs on the corners: red and white blocks along both edges where
  // the track turns hard.
  for (let i = 0; i < track.samples.length; i += 8) {
    const p = track.samples[i];
    if (p.turn < 0.16) continue;
    const block = Math.floor(i / 8) % 2 === 0;
    for (const side of [-1, 1]) {
      const x = p.x - Math.sin(p.angle) * side * (track.halfWidth + 2);
      const y = p.y + Math.cos(p.angle) * side * (track.halfWidth + 2);
      ctx.fillStyle = block ? '#e33f2f' : '#f5f2ea';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.angle);
      ctx.fillRect(-7, -4, 14, 8);
      ctx.restore();
    }
  }
  // The start/finish line: a checkered band across the asphalt at s = 0.
  const p0 = pointAt(track, 0);
  const nx = -Math.sin(p0.angle);
  const ny = Math.cos(p0.angle);
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 12; c += 1) {
      const off = -track.halfWidth + c * (track.halfWidth * 2 / 12);
      const along = (r - 0.5) * 12;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2ea';
      ctx.save();
      ctx.translate(p0.x + nx * off + Math.cos(p0.angle) * along, p0.y + ny * off + Math.sin(p0.angle) * along);
      ctx.rotate(p0.angle);
      ctx.fillRect(-6, -5, 12, 10);
      ctx.restore();
    }
  }
  // Grandstand beside the start straight.
  const gp = pointAt(track, track.length - 120);
  ctx.save();
  ctx.translate(gp.x - Math.sin(gp.angle) * 150, gp.y + Math.cos(gp.angle) * 150);
  ctx.rotate(gp.angle);
  ctx.fillStyle = '#5b4a8a';
  roundRect(ctx, -70, -26, 140, 52, 6);
  ctx.fill();
  ctx.fillStyle = '#7a68ad';
  ctx.fillRect(-70, -26, 140, 14);
  ctx.fillStyle = '#ffd166';
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 10; c += 1) ctx.fillRect(-62 + c * 13, -16 + r * 16, 5, 5);
  }
  ctx.restore();
}

function drawTyreMarks(ctx, world) {
  ctx.fillStyle = 'rgba(20,20,20,0.35)';
  for (const m of world.tyreMarks) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.4, m.life / 2.2);
    ctx.translate(m.x, m.y);
    ctx.rotate(m.heading);
    ctx.fillRect(-14, -8, 28, 3);
    ctx.fillRect(-14, 5, 28, 3);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.kind === 'spark' ? `rgba(255,200,60,${a})` : p.kind === 'dust' ? `rgba(214,186,140,${a * 0.7})` : `rgba(200,200,200,${a * 0.6})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + (1 - a)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx, world) {
  for (const t of world.decorations.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(t.x + 4, t.y + 5, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.shade > 0.5 ? '#2f7d32' : '#388e3c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#66bb6a';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#558b2f';
  for (const b of world.decorations.bushes) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR.length * 0.62, CAR.width * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Body.
  const grad = ctx.createLinearGradient(0, -CAR.width / 2, 0, CAR.width / 2);
  grad.addColorStop(0, car.driver.color);
  grad.addColorStop(1, car.driver.dark);
  ctx.fillStyle = grad;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
  ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Cockpit and wing.
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, -4, -6, 12, 12, 3);
  ctx.fill();
  ctx.fillStyle = car.driver.dark;
  ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 1, 4, CAR.width + 2);
  // Headlights and brake lights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR.length / 2 - 3, -CAR.width / 2 + 2, 3, 3);
  ctx.fillRect(CAR.length / 2 - 3, CAR.width / 2 - 5, 3, 3);
  ctx.fillStyle = car.braking ? '#ff2d2d' : '#7a1020';
  ctx.fillRect(-CAR.length / 2, -CAR.width / 2 + 2, 3, 3);
  ctx.fillRect(-CAR.length / 2, CAR.width / 2 - 5, 3, 3);
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.driver.number), 2, 0.5);
  ctx.restore();
  if (isPlayer) {
    // A small marker so the eye finds your car in a pack.
    ctx.save();
    ctx.translate(car.x, car.y - 30);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawMinimap(ctx, world) {
  const box = getMapBox(world.track);
  const x0 = VIEW.width - 232;
  const y0 = VIEW.height - 162;
  const w = 212;
  const h = 142;
  panel(ctx, x0, y0, w, h);
  const sx = w / (box.maxX - box.minX);
  const sy = h / (box.maxY - box.minY);
  const s = Math.min(sx, sy) * 0.88;
  const ox = x0 + (w - (box.maxX - box.minX) * s) / 2;
  const oy = y0 + (h - (box.maxY - box.minY) * s) / 2;
  const toMap = (x, y) => [ox + (x - box.minX) * s, oy + (y - box.minY) * s];
  ctx.beginPath();
  world.track.samples.forEach((p, i) => {
    const [mx, my] = toMap(p.x, p.y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of world.cars) {
    const [mx, my] = toMap(car.x, car.y);
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(mx, my, car.driver.player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawHUD(ctx, world) {
  const player = world.player;
  const speedKmh = Math.round(Math.abs(forwardSpeed(player)) * 0.36);
  ctx.textBaseline = 'alphabetic';
  // Lap and position, top-left.
  panel(ctx, 16, 14, 210, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  const lapText = player.finished ? 'FINISH' : `LAP ${Math.min(player.lapsDone + 1, RACE_LAPS)}/${RACE_LAPS}`;
  ctx.fillText(lapText, 32, 48);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'right';
  ctx.fillText(`P${player.position}/4`, 210, 48);
  ctx.textAlign = 'left';
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText(`CHECKPOINT ${player.nextCheckpoint}/${8}`, 32, 74);
  // Clock, top-centre.
  panel(ctx, VIEW.width / 2 - 130, 14, 260, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(formatTime(world.raceTime), VIEW.width / 2, 47);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText(`BEST LAP ${formatTime(world.bestLap)}`, VIEW.width / 2, 72);
  // Speed, top-right.
  panel(ctx, VIEW.width - 226, 14, 210, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(String(speedKmh), VIEW.width - 66, 58);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText('km/h', VIEW.width - 30, 58);
  // Speed bar under the number.
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(VIEW.width - 210, 70, 178, 6);
  ctx.fillStyle = speedKmh > 180 ? '#ff5a3c' : '#ffd166';
  ctx.fillRect(VIEW.width - 210, 70, 178 * Math.min(1, speedKmh / 230), 6);
  // Controls hint, bottom-left.
  ctx.textAlign = 'left';
  ctx.font = '14px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('WASD / arrows — drive   ·   P — pause   ·   M — mute   ·   R — restart', 18, VIEW.height - 16);
  drawMinimap(ctx, world);
  // Flash messages (GO!, LAP 2, FINAL LAP).
  if (world.flash) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(world.flash, VIEW.width / 2 + 3, 243);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(world.flash, VIEW.width / 2, 240);
  }
  // Wrong way warning.
  if (player.wrongWay > 1.2 && world.screen === SCREEN_RACE) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#ff5a3c';
    ctx.fillText('⚠ WRONG WAY — TURN AROUND', VIEW.width / 2, 320);
  }
}

function drawTitle(ctx, world, hoverStart) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('S U N S E T   C O A S T', VIEW.width / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('GRAND PRIX', VIEW.width / 2, 205);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText('3 laps · 4 drivers · one coastal circuit · first to the flag wins', VIEW.width / 2, 248);
  ctx.font = '16px sans-serif';
  ctx.fillText('Beat MIRA, BIMO and SARI from the back of the grid. Stay on the asphalt —', VIEW.width / 2, 300);
  ctx.fillText('the grass is slow, the kerbs are not, and the last lap is where races are won.', VIEW.width / 2, 324);
  // Start button.
  ctx.fillStyle = hoverStart ? '#ff8c2e' : '#ff7a1a';
  roundRect(ctx, START_BUTTON.x, START_BUTTON.y, START_BUTTON.w, START_BUTTON.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('START RACE', VIEW.width / 2, START_BUTTON.y + 42);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText('or press ENTER', VIEW.width / 2, START_BUTTON.y + 96);
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD / arrows to drive · SPACE to brake · P pause · M mute', VIEW.width / 2, 620);
  ctx.fillText('Click START or press ENTER — the lights go out in 3… 2… 1…', VIEW.width / 2, 648);
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.textAlign = 'center';
  ctx.font = 'bold 130px sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(String(Math.max(1, n)), VIEW.width / 2 + 4, 364);
  ctx.fillStyle = n === 1 ? '#ff5a3c' : '#ffffff';
  ctx.fillText(String(Math.max(1, n)), VIEW.width / 2, 360);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('LIGHTS OUT IN…', VIEW.width / 2, 440);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 340);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  ctx.fillText('Press P to keep racing, or R to restart from the grid', VIEW.width / 2, 390);
}

function drawFinished(ctx, world) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const px = VIEW.width / 2 - 260;
  const py = 96;
  panel(ctx, px, py, 520, 480);
  ctx.textAlign = 'center';
  const player = world.player;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(player.position === 1 ? 'YOU WIN!' : `P${player.position} — RACE OVER`, VIEW.width / 2, py + 58);
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '17px sans-serif';
  ctx.fillText(`Your time ${formatTime(player.finishTime)} · best lap ${formatTime(world.bestLap)}`, VIEW.width / 2, py + 92);
  // Results table.
  const rows = world.results.length ? world.results : [];
  ctx.font = 'bold 18px sans-serif';
  let y = py + 140;
  ctx.textAlign = 'left';
  for (const row of rows) {
    ctx.fillStyle = row.player ? '#ffd166' : '#ffffff';
    ctx.fillText(`${row.position}`, px + 36, y);
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(px + 82, y - 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.player ? '#ffd166' : '#ffffff';
    ctx.fillText(`${row.name}  #${row.number}`, px + 102, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.finished ? formatTime(row.time) : `LAP ${row.lap}`, px + 484, y);
    ctx.textAlign = 'left';
    y += 36;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '16px sans-serif';
  ctx.fillText('Press R to race again, or T for the title screen', VIEW.width / 2, py + 440);
}

/** Speed lines at the screen edges when the player is flat out. */
function drawSpeedLines(ctx, world) {
  const speed = Math.abs(forwardSpeed(world.player));
  if (speed < 430) return;
  const strength = Math.min(1, (speed - 430) / 210);
  ctx.strokeStyle = `rgba(255,255,255,${0.25 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i += 1) {
    const y = ((i * 97 + world.cosmeticT * 900) % 760) - 20;
    const x = i % 2 === 0 ? 14 : VIEW.width - 14;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 46);
    ctx.stroke();
  }
}

/** Paint one frame. `hoverStart` is true when the mouse is over the start button. */
export function draw(ctx, world, hoverStart) {
  const cam = world.camera;
  ctx.save();
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
  drawGround(ctx, world);
  drawTyreMarks(ctx, world);
  drawParticles(ctx, world);
  drawTrees(ctx, world);
  for (const car of world.cars) drawCar(ctx, car, car.driver.player);
  ctx.restore();
  drawSpeedLines(ctx, world);
  drawHUD(ctx, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world, hoverStart);
  else if (world.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, world);
  else if (world.screen === SCREEN_PAUSED) drawPaused(ctx);
  else if (world.screen === SCREEN_FINISHED) drawFinished(ctx, world);
}
