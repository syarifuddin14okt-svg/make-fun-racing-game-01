// The screenshot scenes behind ?shot=start|play|duel|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by the same AI driver the opponents use, so the frame is what a
// real race looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { driveAI } from './cars.js';
import { resetRace, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, updateCamera, updateWorld } from './world.js';

const SHOT_SECONDS = { start: 0.6, play: 26, duel: 45, end: 150 };

/** Run the race forward `seconds` with the autopilot driving every car. */
function runForward(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const drive = driveAI(world.player, world.track, STEP, world.cars);
    updateWorld(world, drive, STEP, null);
    updateCamera(world);
    if (world.screen === SCREEN_FINISHED) break;
  }
  updateCamera(world);
}

/** Closest rival to the player, in pixels. */
export function nearestRival(world) {
  let best = Infinity;
  for (const car of world.cars) {
    if (car.driver.player) continue;
    best = Math.min(best, Math.hypot(car.x - world.player.x, car.y - world.player.y));
  }
  return best;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the grid under the lights, the finish line right ahead.
 * play: mid-race, lap two, in the pack. duel: lap three, at the first
 * moment a rival is close enough to fight. end: the chequered flag and
 * the results table.
 */
export function stageShot(name, world) {
  resetRace(world);
  const seconds = SHOT_SECONDS[name] ?? SHOT_SECONDS.start;
  if (name === 'start') {
    runForward(world, seconds);
    return { screen: SCREEN_COUNTDOWN };
  }
  if (name === 'duel') {
    // Race on until lap three, then stop at the first close fight.
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i += 1) {
      const drive = driveAI(world.player, world.track, STEP, world.cars);
      updateWorld(world, drive, STEP, null);
      updateCamera(world);
      if (world.screen === SCREEN_FINISHED) break;
      if (world.player.lapsDone >= 2 && nearestRival(world) < 260) break;
    }
    updateCamera(world);
    if (world.screen === SCREEN_FINISHED) return { screen: SCREEN_FINISHED };
    return { screen: SCREEN_RACE };
  }
  runForward(world, seconds);
  if (world.screen === SCREEN_FINISHED) return { screen: SCREEN_FINISHED };
  return { screen: SCREEN_RACE };
}
