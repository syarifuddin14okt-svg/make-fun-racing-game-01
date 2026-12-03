// Sunset Coast Grand Prix — the loop, the input and the screens.
// A ?shot=start|play|duel|end query stages one screenshot scene from a
// fresh world and paints it; without one, the game runs live.
import { STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { draw, START_BUTTON } from './render.js';
import { stageShot, nearestRival } from './shots.js';
import { createWorld, resetRace, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE, toTitle, updateCamera, updateWorld } from './world.js';
import { forwardSpeed } from './cars.js';
import { pointAt, wrapS } from './track.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot') || null;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const world = createWorld(seed);

function playerDrive() {
  return {
    steer: (input.right ? 1 : 0) - (input.left ? 1 : 0),
    throttle: input.up ? 1 : 0,
    brake: input.down,
  };
}

function hoverStart() {
  const m = input.mouse;
  return m.x >= START_BUTTON.x && m.x <= START_BUTTON.x + START_BUTTON.w && m.y >= START_BUTTON.y && m.y <= START_BUTTON.y + START_BUTTON.h;
}

function startRace() {
  audio.ensure();
  resetRace(world);
}

/** Keys and clicks that change screens. Runs every frame. */
function handleScreens() {
  const click = input.consumeClick();
  if (world.screen === SCREEN_TITLE) {
    if (input.consumeKey('Enter') || input.consumeKey('Space') || (click && hoverStart())) startRace();
    return;
  }
  if (world.screen === SCREEN_FINISHED) {
    if (input.consumeKey('KeyR')) startRace();
    if (input.consumeKey('KeyT')) toTitle(world);
    return;
  }
  if (input.consumeKey('KeyR') && (world.screen === SCREEN_RACE || world.screen === SCREEN_PAUSED)) startRace();
  if (input.consumeKey('KeyP')) {
    if (world.screen === SCREEN_RACE) world.screen = SCREEN_PAUSED;
    else if (world.screen === SCREEN_PAUSED) world.screen = SCREEN_RACE;
  }
  if (input.consumeKey('KeyM')) audio.toggleMute();
  if (input.consumeKey('Enter') && world.screen === SCREEN_COUNTDOWN) {
    // Skip the lights: the race starts now.
    world.countdown = 0;
  }
}

// A staged screenshot scene: paint it and say it is ready.
if (shotName) {
  const staged = stageShot(shotName, world);
  world.screen = staged.screen;
  updateCamera(world);
  draw(ctx, world, false);
  window.__race = {
    screen: world.screen,
    lap: world.player.lapsDone + 1,
    position: world.player.position,
    speedKmh: Math.round(Math.abs(forwardSpeed(world.player)) * 0.36),
    progress: Math.round(world.player.progress),
    raceTime: world.raceTime,
    bestLap: world.bestLap,
    rivalNear: Math.round(nearestRival(world)),
  };
  requestAnimationFrame(() => {
    draw(ctx, world, false);
    window.__shotReady = true;
  });
} else {
  // The live game: fixed-step simulation under requestAnimationFrame.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    handleScreens();
    if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        const events = updateWorld(world, playerDrive(), STEP, audio);
        if (events.bump) audio.thud();
        if (events.lap) audio.chime();
        acc -= STEP;
        n += 1;
      }
      const player = world.player;
      audio.engine(Math.abs(forwardSpeed(player)) / 640, playerDrive().throttle, world.screen === SCREEN_RACE);
      audio.skid(world.screen === SCREEN_RACE ? player.sliding : 0);
      updateCamera(world);
    }
    draw(ctx, world, world.screen === SCREEN_TITLE && hoverStart());
    // steerHint: which way the track bends ahead, so a play-test (or a
    // driving aid) can steer like a player who can see the road.
    const ahead = pointAt(world.track, wrapS(world.track, world.player.s + 150));
    let hint = Math.atan2(ahead.y - world.player.y, ahead.x - world.player.x) - world.player.heading;
    while (hint > Math.PI) hint -= 2 * Math.PI;
    while (hint < -Math.PI) hint += 2 * Math.PI;
    window.__race = {
      screen: world.screen,
      lap: world.player.lapsDone + 1,
      position: world.player.position,
      speedKmh: Math.round(Math.abs(forwardSpeed(world.player)) * 0.36),
      progress: Math.round(world.player.progress),
      raceTime: world.raceTime,
      bestLap: world.bestLap,
      steerHint: hint,
    };
    requestAnimationFrame(frame);
  }
  // Centre the camera on the grid before the first frame.
  updateCamera(world);
  requestAnimationFrame(frame);
}
