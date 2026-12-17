export const CHARGE_MS = 1040;
export const MIN_STRIDE = 0.64;
export const MAX_STRIDE = 5.65;
export const CLOUD_GATE = 8;
export const GUIDE_STEPS = 3;
export const SLOPE = 0.38;

export const REALMS = Object.freeze([
  { start: 0,  name: '青岚山门', chapter: '第一重天' },
  { start: 8,  name: '破云赤霞', chapter: '第二重天' },
  { start: 16, name: '瑶池星河', chapter: '第三重天' },
  { start: 24, name: '南天金阙', chapter: '第四重天' },
  { start: 32, name: '凌霄圣境', chapter: '第五重天' },
]);
export function realmAt(i) {
  for (let j = REALMS.length - 1; j >= 0; j--) if (i >= REALMS[j].start) return REALMS[j];
  return REALMS[0];
}

// Alternating distances make repeating the previous successful hold unreliable.
// Width changes only at legible boundaries; there is no hidden random correction.
const layouts = [
  [2.12,  .06], [2.68, -.22], [2.29,  .12], [3.00, .39],
  [2.46,  .42], [3.48,  .12], [2.34, -.28], [3.67,-.48],
  [2.72, -.54], [4.10, -.31], [2.63,  .04], [3.91, .37],
  [3.18,  .55], [4.42,  .35], [2.90, -.06], [4.25,-.46],
  [3.42, -.56], [4.72, -.19], [2.85,  .24], [4.51, .54],
  [3.35,  .43], [4.94,  .02], [3.23, -.34], [4.48,-.07],
  [3.11, -.43], [4.58, -.55], [3.38, -.13], [4.71, .31],
  [3.07,  .52], [4.77,  .23], [3.52, -.26], [4.15,-.49],
  [3.27, -.26], [4.86,  .15], [3.49,  .46], [4.72, .33],
  [3.28, -.04], [4.81, -.46], [3.21, -.41], [4.43,-.04],
];

export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
export const chargeFor = (heldMs) => clamp(heldMs / CHARGE_MS, 0, 1);
export const strideFor = (q) => mix(MIN_STRIDE, MAX_STRIDE, clamp(q, 0, 1));

const stair = (i, x, s) => {
  const gate = REALMS.some((r) => r.start === i && i !== 0) || i === layouts.length;
  const depth = i === 0 ? 2.75 : gate ? 1.75 : i < 4 ? 1.69 : i < CLOUD_GATE ? 1.48 : i < 16 ? 1.24 : 1.02;
  const width = i === 0 ? 3.04 : gate ? 2.90 : i < CLOUD_GATE ? 2.28 : i < 16 ? 1.98 : 1.76;
  const perfect = i < 4 ? 0.32 : gate ? 0.27 : i < 16 ? 0.26 : 0.22;
  return { i, x, s, depth, width, y: s * SLOPE, perfect, gate };
};

export function makeCourse() {
  const steps = [stair(0, 0, 0)];
  for (const [gap, x] of layouts) steps.push(stair(steps.length, x, steps[steps.length-1].s + gap));
  return steps;
}

export function predict(from, currentStep, nextStep, charge) {
  const s = from.s + strideFor(charge);
  const nextOffset = s - nextStep.s;
  const nextEdge = nextStep.depth * 0.5 - 0.04;
  if (Math.abs(nextOffset) <= nextEdge) {
    return {
      kind: Math.abs(nextOffset) <= nextStep.perfect ? 'perfect' : 'land',
      s,
      x: nextStep.x,
      y: nextStep.y,
      offset: nextOffset,
      stay: false,
    };
  }
  const stayOffset = s - currentStep.s;
  const stayEdge = currentStep.depth * 0.5 - 0.04;
  if (Math.abs(stayOffset) <= stayEdge) {
    return {
      kind: 'stay',
      s,
      x: currentStep.x,
      y: currentStep.y,
      offset: stayOffset,
      stay: true,
    };
  }
  const span = Math.max(0.001, nextStep.s - currentStep.s);
  const t = clamp((s - currentStep.s) / span, 0, 1);
  return {
    kind: nextOffset < 0 ? 'short' : 'long',
    s,
    x: mix(currentStep.x, nextStep.x, t),
    y: s * SLOPE,
    offset: nextOffset,
    stay: false,
  };
}
