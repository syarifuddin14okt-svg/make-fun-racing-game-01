// The cars: arcade physics and the AI drivers. A car keeps a velocity
// vector, not just a speed along its heading, so it can drift: the heading
// turns with the steering while the velocity only partly follows, and the
// gap between them is the slide you see in tyre marks and hear as a skid.
// Off the asphalt the grip falls and the drag rises, so the grass punishes
// a cut corner without stopping the race.
import { CAR } from './config.js';
import { nearestOnTrack, pointAt, turnAhead, wrapS } from './track.js';

export function createCar(driver, x, y, heading) {
  return {
    driver,
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    s: 0,
    dist: 0,
    offTrack: false,
    steer: 0,
    throttle: 0,
    braking: false,
    sliding: 0,
    lap: 1,
    lapsDone: 0,
    nextCheckpoint: 0,
    progress: 0,
    position: 1,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0,
    wrongWay: 0,
    lateral: 0,
    wobble: 0, // set by the world from its seeded generator
    lastS: 0,
  };
}

/** Forward speed along the car's heading, pixels per second. */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * One physics step. `drive` is { steer (-1..1), throttle (0..1), brake }.
 * Returns the slide amount (0..1) for tyre marks and sound.
 */
export function stepCar(car, drive, dt, track) {
  const near = nearestOnTrack(track, car.x, car.y);
  car.s = near.s;
  car.dist = near.dist;
  car.offTrack = near.dist > track.halfWidth - 4;

  const fwd = forwardSpeed(car);
  const speedRatio = clamp(Math.abs(fwd) / CAR.maxSpeed, 0, 1);
  const grip = car.offTrack ? CAR.gripGrass : CAR.gripRoad;
  const drag = car.offTrack ? CAR.dragGrass : CAR.dragRoad;

  // Steering bites harder at low speed and fades as the car gets quick.
  const steerAuthority = clamp(Math.abs(fwd) / 200, 0, 1) * (1 - speedRatio * 0.45);
  car.heading += drive.steer * CAR.steerRate * steerAuthority * (fwd >= 0 ? 1 : -1) * dt;
  car.steer = drive.steer;

  // Engine and brakes along the heading.
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const accel = CAR.engineAccel * (car.offTrack ? CAR.offTrackAccel : 1) * drive.throttle;
  car.vx += hx * accel * dt;
  car.vy += hy * accel * dt;
  if (drive.brake) {
    const dec = CAR.brakeDecel * dt;
    if (fwd > 0) {
      const cut = Math.min(fwd, dec);
      car.vx -= hx * cut;
      car.vy -= hy * cut;
    } else {
      car.vx -= hx * CAR.reverseMax * dt * 2;
      car.vy -= hy * CAR.reverseMax * dt * 2;
    }
  }

  // Grip pulls the velocity toward the heading; the leftover sideways
  // velocity is the drift. Drag caps the top speed.
  const fwdAfter = car.vx * hx + car.vy * hy;
  const latX = car.vx - hx * fwdAfter;
  const latY = car.vy - hy * fwdAfter;
  const keep = Math.exp(-grip * dt);
  car.vx = hx * fwdAfter + latX * keep;
  car.vy = hy * fwdAfter + latY * keep;
  const damp = Math.exp(-drag * dt);
  car.vx *= damp;
  car.vy *= damp;
  const top = car.offTrack ? CAR.offTrackMax : CAR.maxSpeed * (car.driver.skill ?? 1);
  const sp = Math.hypot(car.vx, car.vy);
  if (sp > top) {
    car.vx *= top / sp;
    car.vy *= top / sp;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The barrier: the world ends a little past the asphalt edge, and the
  // car slides along it instead of leaving the map.
  const after = nearestOnTrack(track, car.x, car.y);
  const limit = track.halfWidth + 34;
  if (after.dist > limit) {
    const p = pointAt(track, after.s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const over = after.dist - limit;
    car.x -= nx * after.side * over;
    car.y -= ny * after.side * over;
    const vn = car.vx * nx + car.vy * ny;
    if (vn * after.side > 0) {
      car.vx -= nx * vn * 1.4;
      car.vy -= ny * vn * 1.4;
    }
  }

  const lateral = Math.abs(car.vx * -Math.sin(car.heading) + car.vy * Math.cos(car.heading));
  car.sliding = clamp(lateral / 260, 0, 1);
  car.braking = drive.brake;
  car.throttle = drive.throttle;
  return car.sliding;
}

/**
 * The AI driver: aim at a point ahead on the racing line with its own
 * lateral offset, brake for a sharp turn ahead, and ease off when it is
 * right on another car's bumper.
 */
export function driveAI(car, track, dt, cars) {
  const fwd = forwardSpeed(car);
  const look = 95 + Math.max(0, fwd) * 0.38;
  const targetS = wrapS(track, car.s + look);
  const target = pointAt(track, targetS);
  const wobble = Math.sin(car.wobble * 6.28 + car.s / 260) * 22;
  const lat = car.lateral + wobble;
  const tx = target.x - Math.sin(target.angle) * lat;
  const ty = target.y + Math.cos(target.angle) * lat;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(car.heading, want) * 2.4, -1, 1);

  // Corner speed: slow for the turn coming up, not the one you are in.
  const turn = Math.abs(turnAhead(track, car.s, 170));
  const cornerSpeed = turn > 0.55 ? 300 : turn > 0.3 ? 420 : CAR.maxSpeed;
  let throttle = 1;
  let brake = false;
  if (fwd > cornerSpeed) {
    throttle = 0;
    brake = Math.abs(angleDiff(car.heading, want)) > 0.25;
  }
  // Do not ram the car ahead: lift when close and closing.
  for (const other of cars) {
    if (other === car) continue;
    const d = Math.hypot(other.x - car.x, other.y - car.y);
    const ahead = (other.x - car.x) * Math.cos(car.heading) + (other.y - car.y) * Math.sin(car.heading);
    if (d < 70 && ahead > 0 && fwd > forwardSpeed(other) + 30) {
      throttle = Math.min(throttle, 0.25);
    }
  }
  return { steer, throttle, brake };
}

/** Push two overlapping cars apart and trade a little speed. Returns true on a hit. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 2 - 2;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -rel * 0.5;
    a.vx -= nx * imp;
    a.vy -= ny * imp;
    b.vx += nx * imp;
    b.vy += ny * imp;
  }
  return true;
}
