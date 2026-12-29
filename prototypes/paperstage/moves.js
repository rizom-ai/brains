// Moves for parts (text blocks and cut-out actors).
// Each move is an entrance: keyframes from "not there" to "in place".
// An exit plays a move in reverse. Timing is stepped at ~12 frames per second
// for the cut-out, stop-motion look; `fade` is the only smooth move.

const FRAME_MS = 83;

export const MOVES = {
  none: { duration: 0, frames: [{ opacity: 0 }, { opacity: 1 }] },
  fade: {
    duration: 350,
    smooth: true,
    frames: [{ opacity: 0 }, { opacity: 1 }],
  },
  drop: {
    duration: 750,
    frames: [
      { opacity: 0, transform: "translateY(-120vh) rotate(-10deg)" },
      {
        opacity: 1,
        transform: "translateY(-110vh) rotate(-10deg)",
        offset: 0.04,
      },
      { transform: "translateY(0) rotate(5deg)", offset: 0.6 },
      { transform: "translateY(-7%) rotate(-2deg)", offset: 0.8 },
      { opacity: 1, transform: "translateY(0) rotate(0deg)" },
    ],
  },
  pop: {
    duration: 420,
    frames: [
      { opacity: 0, transform: "scale(0)" },
      { opacity: 1, transform: "scale(1.25)", offset: 0.55 },
      { transform: "scale(0.92)", offset: 0.8 },
      { opacity: 1, transform: "scale(1)" },
    ],
  },
  "slide-left": {
    duration: 800,
    frames: [
      { opacity: 1, transform: "translateX(120vw) rotate(4deg)" },
      { transform: "translateX(-6%) rotate(-3deg)", offset: 0.75 },
      { opacity: 1, transform: "translateX(0) rotate(0deg)" },
    ],
  },
  "slide-right": {
    duration: 800,
    frames: [
      { opacity: 1, transform: "translateX(-120vw) rotate(-4deg)" },
      { transform: "translateX(6%) rotate(3deg)", offset: 0.75 },
      { opacity: 1, transform: "translateX(0) rotate(0deg)" },
    ],
  },
  rise: {
    duration: 750,
    frames: [
      { opacity: 1, transform: "translateY(120vh)" },
      { transform: "translateY(-5%)", offset: 0.75 },
      { opacity: 1, transform: "translateY(0)" },
    ],
  },
  hinge: {
    duration: 800,
    visibleBefore: true,
    pivot: "bottom-left",
    frames: [
      { opacity: 1, transform: "rotate(0deg)" },
      { transform: "rotate(-112deg)", offset: 0.6 },
      { transform: "rotate(-92deg)", offset: 0.8 },
      { opacity: 1, transform: "rotate(-100deg)" },
    ],
  },
  stomp: {
    duration: 650,
    pivot: "bottom",
    frames: [
      { opacity: 1, transform: "translateY(-130vh) scale(1, 1)" },
      { transform: "translateY(0) scale(1, 1)", offset: 0.45 },
      { transform: "translateY(0) scale(1.12, 0.82)", offset: 0.58 },
      { transform: "translateY(-4%) scale(0.97, 1.04)", offset: 0.75 },
      { opacity: 1, transform: "translateY(0) scale(1, 1)" },
    ],
  },
  wobble: {
    duration: 420,
    loop: [
      { transform: "rotate(-4deg)" },
      { transform: "rotate(4deg)" },
      { transform: "rotate(-4deg)" },
    ],
    frames: [
      { opacity: 0, transform: "scale(0)" },
      { opacity: 1, transform: "scale(1.2)", offset: 0.6 },
      { opacity: 1, transform: "scale(1)" },
    ],
  },
  grow: {
    duration: 900,
    steps: 6,
    frames: [
      { opacity: 1, transform: "scale(0)" },
      { opacity: 1, transform: "scale(1)" },
    ],
  },
  peel: {
    duration: 700,
    pivot: "left",
    frames: [
      { opacity: 1, clipPath: "inset(0 100% 0 0)", transform: "rotate(-4deg)" },
      { opacity: 1, clipPath: "inset(0 0% 0 0)", transform: "rotate(0deg)" },
    ],
  },
  squash: {
    duration: 500,
    pivot: "bottom",
    frames: [
      { opacity: 1, transform: "scale(1.35, 0.03)" },
      { transform: "scale(0.9, 1.15)", offset: 0.6 },
      { opacity: 1, transform: "scale(1, 1)" },
    ],
  },
  // Puppet joints: a piece drawn in its raised pose swings up into it from
  // hanging, around its pivot (a shoulder at the centre of the canvas).
  raise: {
    duration: 900,
    pivot: "center",
    frames: [
      { opacity: 1, transform: "rotate(58deg)" },
      { transform: "rotate(-8deg)", offset: 0.75 },
      { opacity: 1, transform: "rotate(0deg)" },
    ],
  },
  // A piece drawn facing one way turns round to face it.
  turn: {
    duration: 500,
    steps: 5,
    frames: [
      { opacity: 1, transform: "scaleX(-1)" },
      { opacity: 1, transform: "scaleX(1)" },
    ],
  },
};

export const ORIGINS = {
  "top-left": "0% 0%",
  top: "50% 0%",
  "top-right": "100% 0%",
  left: "0% 50%",
  center: "50% 50%",
  right: "100% 50%",
  "bottom-left": "0% 100%",
  bottom: "50% 100%",
  "bottom-right": "100% 100%",
};

export function easingFor(move) {
  if (move.smooth) return "ease-out";
  const steps = move.steps ?? Math.max(2, Math.round(move.duration / FRAME_MS));
  return `steps(${steps}, end)`;
}

export const SCREEN_MS = 900;
export const screenEasing = `steps(${Math.round(SCREEN_MS / FRAME_MS)}, end)`;
