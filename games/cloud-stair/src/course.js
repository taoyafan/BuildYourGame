export const CHARGE_MS = 1040;
export const MIN_STRIDE = 0.64;
export const MAX_STRIDE = 5.65;
export const CLOUD_GATE = 8;

// Alternating distances make repeating the previous successful hold unreliable.
// Width changes only at legible boundaries; there is no hidden random correction.
const layouts = [
  [2.12,  .06], [2.68, -.22], [2.29,  .12], [3.00, .39],
  [2.46,  .42], [3.48,  .12], [2.34, -.28], [3.67,-.48],
  [2.72, -.54], [4.10, -.31], [2.63,  .04], [3.91, .37],
  [3.18,  .55], [4.42,  .35], [2.90, -.06], [4.25,-.46],
  [3.42, -.56], [4.72, -.19], [2.85,  .24], [4.51, .54],
  [3.35,  .43], [4.94,  .02], [3.23, -.34], [4.48,-.07],
];

export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
export const chargeFor = (heldMs) => clamp(heldMs / CHARGE_MS, 0, 1);
export const strideFor = (q) => mix(MIN_STRIDE, MAX_STRIDE, clamp(q, 0, 1));

const stair = (i, x, s) => {
  const gate = i === CLOUD_GATE || i === layouts.length;
  const depth = i === 0 ? 2.75 : gate ? 1.75 : i < 4 ? 1.69 : i < CLOUD_GATE ? 1.48 : i < 16 ? 1.24 : 1.02;
  const width = i === 0 ? 3.04 : gate ? 2.90 : i < CLOUD_GATE ? 2.28 : i < 16 ? 1.98 : 1.76;
  const perfect = i < 4 ? 0.32 : gate ? 0.27 : i < 16 ? 0.26 : 0.22;
  return { i, x, s, depth, width, y: s * 0.38, perfect, gate };
};

export function makeCourse() {
  const steps = [stair(0, 0, 0)];
  for (const [gap, x] of layouts) steps.push(stair(steps.length, x, steps[steps.length-1].s + gap));
  return steps;
}

export function predict(from, step, charge) {
  const s = from.s + strideFor(charge);
  const offset = s - step.s;
  const edge = step.depth * 0.5 - 0.04;
  const kind = Math.abs(offset) <= edge
    ? Math.abs(offset) <= step.perfect ? 'perfect' : 'land'
    : offset < 0 ? 'short' : 'long';
  return { kind, s, x: step.x, y: step.y, offset };
}
