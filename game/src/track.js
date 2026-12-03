// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled
// into a centreline with a length, a heading at every sample, and the
// helpers the cars and the race logic need: a point at any distance along
// the track, the nearest distance for any position, and how sharply the
// track turns ahead.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const per = TRACK_SAMPLES / n;
    for (let j = 0; j < per; j += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      if (samples.length > 0) {
        const prev = samples[samples.length - 1];
        length += Math.hypot(x - prev.x, y - prev.y);
      }
      samples.push({ x, y, s: length, angle: 0 });
    }
  }
  // Close the loop: the last sample leads back to the first.
  length += Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature at each sample: the turn of the centreline over the next
  // stretch, used for kerbs and for the AI's corner speed.
  const span = 14;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - span + samples.length) % samples.length];
    const b = samples[(i + span) % samples.length];
    let turn = b.angle - a.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples[i].turn = Math.abs(turn);
  }
  return { samples, length, halfWidth: TRACK_HALF_WIDTH };
}

/** Wrap a distance into [0, length). */
export function wrapS(track, s) {
  const L = track.length;
  let v = s % L;
  if (v < 0) v += L;
  return v;
}

/** Centreline point (with heading) at distance s along the track. */
export function pointAt(track, s) {
  const L = track.length;
  const w = wrapS(track, s);
  const idx = Math.floor((w / L) * track.samples.length) % track.samples.length;
  return track.samples[idx];
}

/**
 * Nearest centreline distance for a position: { s, dist, side } where side
 * is +1 left of the driving direction and -1 right. A coarse scan over
 * every fourth sample, then a refine around the best.
 */
export function nearestOnTrack(track, x, y) {
  const samples = track.samples;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < samples.length; i += 4) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -4; k <= 4; k += 1) {
    const i = (best + k + samples.length) % samples.length;
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = samples[best];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const side = (x - p.x) * nx + (y - p.y) * ny >= 0 ? 1 : -1;
  return { s: p.s, dist: Math.sqrt(bestD), side, angle: p.angle };
}

/** How much the track turns between s and s + ahead (radians). */
export function turnAhead(track, s, ahead) {
  const a = pointAt(track, s).angle;
  const b = pointAt(track, s + ahead).angle;
  let turn = b - a;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}
