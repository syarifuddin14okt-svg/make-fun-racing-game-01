// The race itself: the world, the laps, the clock, the positions, the
// particles and the screens. One world holds the track, the four cars, the
// race state (title, countdown, racing, paused, finished) and everything
// the renderer draws. A lap only counts when the car has passed every
// checkpoint in order and then crosses the line, so cutting the track
// cannot steal a lap; the finish line is the end of lap three, and the
// results table is ordered by finish time, then by progress.
import { CAR, CHECKPOINTS, COUNTDOWN_SECONDS, DRIVERS, RACE_LAPS, STEP } from './config.js';
import { mulberry32, range } from './random.js';
import { buildTrack, nearestOnTrack, pointAt, wrapS } from './track.js';
import { collideCars, createCar, driveAI, forwardSpeed, stepCar } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  const world = {
    seed,
    rng,
    track,
    cars: [],
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countdownStep: 3,
    raceTime: 0,
    bestLap: null,
    flash: null,
    flashT: 0,
    particles: [],
    tyreMarks: [],
    camera: { x: 0, y: 0 },
    cosmeticT: 0,
    decorations: null,
    finishedAt: null,
    results: [],
    gridLaunched: false,
  };
  world.decorations = decorateWorld(world);
  resetCars(world);
  return world;
}

/** Trees, bushes, sand and the sea: placed once from the seeded generator, away from the asphalt. */
function decorateWorld(world) {
  const { rng, track } = world;
  const trees = [];
  const bushes = [];
  const speckles = [];
  let tries = 0;
  while (trees.length < 90 && tries < 3000) {
    tries += 1;
    const x = range(rng, 40, 2560);
    const y = range(rng, 40, 1760);
    if (nearestOnTrack(track, x, y).dist < 150) continue;
    if (x > 2280 && y > 1420) continue; // the beach stays clear
    trees.push({ x, y, r: range(rng, 13, 22), shade: range(rng, 0, 1) });
  }
  tries = 0;
  while (bushes.length < 130 && tries < 3000) {
    tries += 1;
    const x = range(rng, 40, 2560);
    const y = range(rng, 40, 1760);
    if (nearestOnTrack(track, x, y).dist < 110) continue;
    bushes.push({ x, y, r: range(rng, 4, 9) });
  }
  for (let i = 0; i < 500; i += 1) {
    speckles.push({ x: range(rng, 0, 2600), y: range(rng, 0, 1800), r: range(rng, 1, 2.5) });
  }
  return { trees, bushes, speckles };
}

/** Put the four cars on the grid, staggered behind the start line, the
 * player last — every overtake is earned, from the back of the grid. */
function resetCars(world) {
  const { track } = world;
  world.cars = [];
  DRIVERS.forEach((driver, i) => {
    const row = Math.floor((DRIVERS.length - 1 - i) / 2);
    const col = i % 2;
    const s = wrapS(track, track.length - 46 - row * 62);
    const p = pointAt(track, s);
    const lateral = (col === 0 ? -1 : 1) * 30;
    const x = p.x - Math.sin(p.angle) * lateral;
    const y = p.y + Math.cos(p.angle) * lateral;
    const car = createCar(driver, x, y, p.angle);
    car.s = s;
    car.progress = s;
    car.lateral = driver.player ? 0 : (driver.number % 3 - 1) * 26;
    car.wobble = world.rng();
    world.cars.push(car);
  });
  world.player = world.cars[0];
  rankCars(world);
}

export function resetRace(world) {
  resetCars(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = COUNTDOWN_SECONDS;
  world.countdownStep = 3;
  world.raceTime = 0;
  world.bestLap = null;
  world.flash = null;
  world.flashT = 0;
  world.particles = [];
  world.tyreMarks = [];
  world.finishedAt = null;
  world.results = [];
  world.gridLaunched = false;
}

export function toTitle(world) {
  resetCars(world);
  world.screen = SCREEN_TITLE;
  world.raceTime = 0;
  world.flash = null;
  world.particles = [];
  world.tyreMarks = [];
  world.results = [];
}

function showFlash(world, text, seconds) {
  world.flash = text;
  world.flashT = seconds;
}

function addParticles(world, car, kind, count) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const sp = range(world.rng, 20, 90);
    world.particles.push({
      x: car.x - Math.cos(car.heading) * 16,
      y: car.y - Math.sin(car.heading) * 16,
      vx: Math.cos(a) * sp - car.vx * 0.2,
      vy: Math.sin(a) * sp - car.vy * 0.2,
      life: range(world.rng, 0.35, 0.8),
      max: 0.8,
      size: range(world.rng, 2, 5),
      kind,
    });
  }
  if (world.particles.length > 420) world.particles.splice(0, world.particles.length - 420);
}

function checkpointS(world, index) {
  return (index / CHECKPOINTS) * world.track.length;
}

/** Crossed the start line with every checkpoint passed, in order. */
function crossedLine(car, prevS, world) {
  const L = world.track.length;
  if (prevS > L * 0.75 && car.s < L * 0.25 && car.nextCheckpoint === CHECKPOINTS) return true;
  return false;
}

function updateCarRace(world, car, dt, prevS) {
  // Checkpoints in order; a missed one stays missed until the car loops
  // back around to it, so there is no shortcut.
  const gate = checkpointS(world, car.nextCheckpoint);
  const prevGate = wrapS(world.track, prevS - gate);
  const nowGate = wrapS(world.track, car.s - gate);
  if (car.nextCheckpoint < CHECKPOINTS && prevGate > world.track.length * 0.9 && nowGate < world.track.length * 0.1) {
    car.nextCheckpoint += 1;
  }
  if (crossedLine(car, prevS, world)) {
    car.lapsDone += 1;
    car.nextCheckpoint = 0;
    const lapTime = world.raceTime - car.lapStart;
    car.lapStart = world.raceTime;
    car.lapTimes.push(lapTime);
    if (car.driver.player) {
      if (world.bestLap === null || lapTime < world.bestLap) world.bestLap = lapTime;
      if (car.lapsDone === RACE_LAPS) {
        car.finished = true;
        car.finishTime = world.raceTime;
      } else {
        world.justLapped = true;
        if (car.lapsDone === RACE_LAPS - 1) showFlash(world, 'FINAL LAP', 2.2);
        else showFlash(world, `LAP ${car.lapsDone + 1}`, 1.6);
      }
    } else if (car.lapsDone === RACE_LAPS) {
      car.finished = true;
      car.finishTime = world.raceTime;
    }
  }
  car.progress = car.lapsDone * world.track.length + car.s;
  // Wrong way: travelling backwards along the track for a while.
  const ds = car.s - prevS;
  const moved = ds > -world.track.length / 2 && ds < 0 ? ds : 0;
  if (moved < -2) car.wrongWay += dt;
  else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
}

function rankCars(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  return order;
}

export function finishResults(world) {
  const order = rankCars(world);
  return order.map((car) => ({
    name: car.driver.name,
    color: car.driver.color,
    number: car.driver.number,
    player: car.driver.player,
    position: car.position,
    finished: car.finished,
    time: car.finished ? car.finishTime : null,
    lap: Math.min(car.lapsDone + 1, RACE_LAPS),
    bestLap: car.lapTimes.length ? Math.min(...car.lapTimes) : null,
    progress: car.progress,
  }));
}

/**
 * Advance the world one fixed step. `drive` is the player's input
 * { steer, throttle, brake }; the AI drives the other three cars.
 * Returns events the main loop turns into sound.
 */
export function updateWorld(world, drive, dt, audio) {
  world.cosmeticT += dt;
  if (world.flashT > 0) {
    world.flashT -= dt;
    if (world.flashT <= 0) world.flash = null;
  }
  // Particles and tyre marks fade even on the title screen.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.tyreMarks.length - 1; i >= 0; i -= 1) {
    world.tyreMarks[i].life -= dt;
    if (world.tyreMarks[i].life <= 0) world.tyreMarks.splice(i, 1);
  }

  if (world.screen === SCREEN_COUNTDOWN) {
    const prevStep = world.countdownStep;
    world.countdown -= dt;
    const step = Math.ceil(world.countdown);
    world.countdownStep = step;
    if (step !== prevStep && audio) {
      if (step <= 0) audio.beep(true);
      else audio.beep(false);
    }
    if (world.countdown <= 0) {
      world.screen = SCREEN_RACE;
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      showFlash(world, 'GO!', 1.1);
      world.gridLaunched = true;
    }
    return { launched: world.gridLaunched };
  }

  if (world.screen !== SCREEN_RACE) return {};

  world.raceTime += dt;
  const events = {};
  for (const car of world.cars) {
    const prevS = car.s;
    if (car.finished) {
      // A finished car cruises on, off the throttle, so the pack behind
      // still has something to chase.
      stepCar(car, { steer: 0, throttle: 0.25, brake: false }, dt, world.track);
      continue;
    }
    const input = car.driver.player ? drive : driveAI(car, world.track, dt, world.cars);
    const slide = stepCar(car, input, dt, world.track);
    if (car.driver.player) {
      if (slide > 0.35) {
        addParticles(world, car, 'smoke', 1);
        events.skid = slide;
      }
      if (car.offTrack && Math.abs(forwardSpeed(car)) > 120) addParticles(world, car, 'dust', 1);
      if (slide > 0.35) {
        world.tyreMarks.push({ x: car.x, y: car.y, heading: car.heading, life: 2.2 });
        if (world.tyreMarks.length > 260) world.tyreMarks.shift();
      }
    }
    updateCarRace(world, car, dt, prevS);
  }
  // Car-to-car bumps.
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      if (collideCars(world.cars[i], world.cars[j])) {
        events.bump = true;
        if (world.cars[i].driver.player || world.cars[j].driver.player) addParticles(world, world.cars[i].driver.player ? world.cars[i] : world.cars[j], 'spark', 6);
      }
    }
  }
  rankCars(world);

  const player = world.player;
  if (world.justLapped) {
    events.lap = true;
    world.justLapped = false;
  }
  if (player.finished && world.screen === SCREEN_RACE) {
    world.results = finishResults(world);
    world.finishedAt = world.raceTime;
    world.screen = SCREEN_FINISHED;
    events.finished = true;
    if (audio) audio.fanfare();
  }
  return events;
}

/** Follow the player, with a little look-ahead in the direction of travel. */
export function updateCamera(world) {
  const p = world.player;
  const tx = p.x - 640 + p.vx * 0.22;
  const ty = p.y - 360 + p.vy * 0.22;
  const cx = Math.max(0, Math.min(2600 - 1280, tx));
  const cy = Math.max(0, Math.min(1800 - 720, ty));
  world.camera.x += (cx - world.camera.x) * 0.12;
  world.camera.y += (cy - world.camera.y) * 0.12;
}

export { formatTime, STEP };
