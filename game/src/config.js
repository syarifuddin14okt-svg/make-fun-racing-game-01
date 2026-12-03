// Every tuning number for Sunset Coast Grand Prix in one place.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1800 };

// The coastal circuit, clockwise, as control points for the spline.
// The start/finish straight runs along the bottom, beside the sea.
export const TRACK_POINTS = [
  [420, 1290], [760, 1420], [1220, 1440], [1660, 1370], [2000, 1180],
  [2190, 930], [2140, 640], [1880, 440], [1480, 370], [1080, 410],
  [800, 540], [610, 800], [460, 1050],
];
export const TRACK_HALF_WIDTH = 60;
export const TRACK_SAMPLES = 600;
export const CHECKPOINTS = 8;

export const RACE_LAPS = 3;
export const STEP = 1 / 60;

// Car physics (pixels, seconds).
export const CAR = {
  length: 34,
  width: 18,
  radius: 16,
  engineAccel: 430,
  brakeDecel: 720,
  reverseMax: 170,
  maxSpeed: 640,
  dragRoad: 0.22,
  dragGrass: 1.7,
  gripRoad: 8.5,
  gripGrass: 3.2,
  steerRate: 2.7,
  offTrackAccel: 0.45,
  offTrackMax: 270,
};

// The four drivers. The player starts last on the grid, so every overtake
// is earned; the AI cars are close enough to race, not to run away.
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', dark: '#c85a08', number: 7, skill: 1.0, player: true },
  { name: 'MIRA', color: '#19c2b8', dark: '#0e8a83', number: 12, skill: 0.985, player: false },
  { name: 'BIMO', color: '#8b5cf6', dark: '#6a3fd4', number: 23, skill: 0.97, player: false },
  { name: 'SARI', color: '#f5c518', dark: '#c39a06', number: 44, skill: 0.955, player: false },
];

export const COUNTDOWN_SECONDS = 3.0;
