import * as THREE from 'three';
import { group, mesh, box, ball, facet, cylinder, cutout, batch } from './shapes.js';

const ink = 0x191932;
const hair = 0x292237;
const navy = 0x293762;
const skin = 0xffb079;

function blossom(parent, x, y, z, scale) {
  const flower = group(parent, x, y, z);
  flower.scale.setScalar(scale);
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5;
    ball(flower, 0xff83b3, Math.sin(a) * .11, Math.cos(a) * .11, 0,
      .145, .216, .085).rotation.z = -a;
  }
  ball(flower, 0xffdc64, 0, 0, 0, .15, .15, .14);
}

function makeHead(parent, sakura) {
  const head = group(parent, 0, 0.94, 0.06);
  ball(head, skin, 0, 0, 0, 1.25, 1.13, 1.13);
  ball(head, hair, 0, 0.16, -0.13, 1.41, 1.25, 1.28);
  facet(head, 0x34293d, -0.12, 0.48, 0.2, 1.24, 0.64, 0.78).rotation.z = 0.22;
  facet(head, hair, 0.35, 0.44, 0.12, 0.68, 0.64, 0.9);
  if (sakura) {
    for (const side of [-1, 1]) {
      facet(head, hair, side * .55, -.02, .23, .27, .85, .46).rotation.z = side * .19;
    }
    blossom(head, -.51, .37, .46, .9);
  } else {
    mesh(
      head,
      cutout(
        [
          [-0.15, 0],
          [-0.26, 0.23],
          [0.11, 0.43],
          [-0.02, 0.23],
          [0.12, 0],
        ],
        0.12,
        0.022,
      ),
      hair,
      0.03,
      0.67,
      -0.08,
    );
  }
  // 黑框镜片留空，眉眼和笑脸由薄片组成。
  const smile = cutout(
    [
      [-0.19, 0],
      [0.19, 0],
      [0.13, -0.1],
      [0.035, -0.15],
      [-0.06, -0.14],
      [-0.15, -0.09],
    ],
    0.02,
    0.008,
  );
  mesh(head, smile, 0x5a1832, 0, -0.19, 0.54);
  ball(head, 0xff696c, 0, -0.295, 0.56, 0.19, 0.067, 0.035);
  if (!sakura) box(head, ink, 0, 0.04, 0.61, 0.14, 0.048, 0.07);
  for (const s of [-1, 1]) {
    ball(head, skin, 0.61 * s, -0.08, 0, 0.27, 0.34, 0.24);
    ball(head, 0xff786a, 0.39 * s, -0.18, 0.434, 0.18, 0.084, 0.055);
    if (sakura) {
      ball(head, ink, .243*s, .01, .54, .137, .206, .084);
      ball(head, 0xffffff, .243*s-.02, .052, .583, .05, .055, .028);
      box(head, hair, .25*s, .196, .51, .18, .036, .04).rotation.z = -s*.1;
      box(head, ink, .32*s, .055, .533, .11, .032, .034).rotation.z = s*.42;
      continue;
    }
    box(head, ink, s * 0.56, 0.05, 0.278, 0.058, 0.07, 0.64).rotation.y = -s * 0.13;
    const frame = group(head, s * 0.278, 0.022, 0.588);
    frame.rotation.y = s * 0.17;
    for (const t of [-1, 1]) {
      box(frame, ink, 0, 0.16 * t, 0, 0.478, 0.055, 0.065);
      box(frame, ink, 0.215 * t, 0, 0, 0.055, 0.32, 0.065);
      box(frame, ink, 0.053 * t, -0.014, 0, 0.14, 0.038, 0.04).rotation.z = -t * 0.6;
    }
    box(frame, hair, 0, 0.241, -0.04, 0.22, 0.043, 0.05).rotation.z = -s * 0.18;
  }
  batch(head);
  return head;
}

const feather = cutout(
  [
    [0, 0.015],
    [0.46, 0.085],
    [0.88, 0.15],
    [1, 0.16],
    [0.98, 0.058],
    [0.89, -0.042],
    [0.6, -0.124],
    [0.24, -0.115],
    [0, -0.06],
  ],
  0.065,
  0.028,
);

function makeWing(parent, sign, theme) {
  const root = group(parent, sign * 0.23, 0.22, -0.18);
  const fan = group(root);
  fan.scale.x = sign;
  const feathers = [];
  for (let i = 0; i < 5; i++) {
    const joint = group(fan, 0.045 * i, -0.013 * i, 0.055 * i);
    const length = [2.47, 2.34, 2.06, 1.68, 1.28][i];
    const blade = mesh(
      joint,
      feather,
      theme.blades[i],
      0,
      0,
      0,
      length,
      1.32,
      1,
    );
    blade.rotation.z = 0.256 - i * 0.208;
    feathers.push(joint);
  }
  // 近肩的副羽在正面和背面都覆盖羽根。
  const cover = group(fan);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const tuft = mesh(
        cover,
        feather,
        theme.tufts[i < 2 ? 0 : 1],
        0,
        0.04,
        side * (0.25 + i * 0.049),
        1.43 - i * 0.21,
        1.05,
        0.85,
      );
      tuft.rotation.z = 0.178 - i * 0.246;
    }
  }
  if (theme.sakura) {
    blossom(cover, .8, .04, -.49, 1.05);
    blossom(cover, 1.12, .2, -.42, .62);
  }
  batch(cover);
  return { root, feathers, sign };
}

export function createCommuter(scene, theme) {
  const { shirt, tie: scarlet } = theme;
  const player = group(scene);
  const body = group(player);
  cylinder(body, shirt, 0, 0, 0, 0.84, 0.85, 0.68);
  cylinder(body, navy, 0, -0.398, 0, 0.854, 0.27, 0.69);
  cylinder(body, ink, 0, -0.28, 0, 0.861, 0.09, 0.71);
  box(body, 0xffb72c, 0, -0.28, 0.365, 0.16, 0.087, 0.035);
  for (const s of [-1, 1]) {
    box(body, navy, s * 0.29, 0.21, 0.237, 0.068, 0.49, 0.09).rotation.z = -s * 0.2;
    box(body, navy, s * 0.24, 0.32, -0.28, 0.078, 0.4, 0.17).rotation.z = -s * 0.38;
  }
  // 公文包压住左右翅根。
  box(body, 0x202746, 0, 0.048, -0.485, 0.7, 0.53, 0.25);
  box(body, 0x424776, 0, 0.156, -0.63, 0.73, 0.29, 0.064);
  box(body, 0xffba1c, 0, 0.022, -0.69, 0.147, 0.117, 0.06);
  facet(body, scarlet, 0, 0.355, 0.385, 0.19, 0.19, 0.17);
  batch(body);
  const head = makeHead(player, theme.sakura);
  let ponytail;
  if (theme.sakura) {
    ponytail = group(head, 0, .54, -.41);
    ball(ponytail, hair, 0, .06, -.22, .67, .65, .67);
    facet(ponytail, 0x402341, .06, -.18, -.52, .7, .83, .6);
    facet(ponytail, hair, .13, -.54, -.68, .52, .68, .43).rotation.z = .24;
    for (const side of [-1, 1]) {
      facet(ponytail, 0xec427b, side*.31, .08, -.59, .54, .44, .18).rotation.z = side*.22;
    }
    blossom(ponytail, 0, .065, -.76, 1);
    batch(ponytail);
  }
  const tie = group(player, 0, 0.34, 0.39);
  const ribbon = cutout(
    [
      [0, 0],
      [0.48, 0.04],
      [0.83, 0.31],
      [1.21, 0.19],
      [1.59, 0.25],
      [1.35, 0.068],
      [0.92, 0.115],
      [0.59, -0.134],
      [0, -0.09],
    ],
    0.034,
    0.014,
  );
  mesh(tie, ribbon, scarlet, 0, 0, 0);
  tie.scale.x = 1.14;
  const wings = [makeWing(player, 1, theme), makeWing(player, -1, theme)];
  const legs = [],
    arms = [];
  for (const { sign: s } of wings) {
    const leg = group(player, s * 0.192, -0.426, 0);
    cylinder(leg, navy, 0, -0.235, 0, 0.331, 0.54, 0.31);
    cylinder(leg, 0x555783, 0, -0.473, 0, 0.348, 0.1, 0.33);
    cylinder(leg, skin, 0, -0.55, 0, 0.245, 0.15, 0.235);
    ball(leg, ink, 0, -0.694, 0.058, 0.34, 0.302, 0.53);
    box(leg, 0x181a35, 0, -0.77, 0.058, 0.28, 0.1, 0.43);
    batch(leg);
    legs.push(leg);
    const arm = group(player, s * 0.41, 0.234, 0.06);
    cylinder(arm, shirt, 0, -0.156, 0, 0.28, 0.355, 0.286);
    cylinder(arm, 0xd6dafa, 0, -0.303, 0, 0.306, 0.081, 0.302);
    cylinder(arm, skin, 0, -0.419, 0, 0.214, 0.24, 0.209);
    ball(arm, skin, 0, -0.58, 0.05, 0.33, 0.34, 0.35);
    batch(arm);
    arms.push(arm);
  }

  // 累加步态相位。转弯只影响下一步的速度，不会重算此前整段飞行的摆腿。
  let phase = Math.PI / 2;
  let bank = 0;
  let run = 1;
  function pose(state, time, opening, dt) {
    const blend = 1 - Math.exp(-9 * dt);
    bank += (Math.min(1, Math.abs(state.roll)) - bank) * blend;
    const running = opening ? 1 - THREE.MathUtils.smoothstep(state.launchProgress || 0, 0.35, 0.9) : 0;
    run += (running - run) * blend;
    if (state.phase !== 'title') {
      phase = (phase + dt * (3.5 + bank * 2.5 + run * 7)) % (2 * Math.PI);
    }
    const stride = Math.sin(phase);
    const kick = stride * (0.12 + bank * 0.11 + run * 0.30);
    head.rotation.y = opening ? 0.16 : 0.05 * Math.sin(time * 4);
    if (ponytail) {
      ponytail.rotation.z = .15 * Math.sin(5*time) - state.roll*.28;
      ponytail.rotation.x = .12 * Math.sin(7*time) + .07 * state.vy;
    }
    tie.rotation.set(0, opening ? 2.92 : 0.57, (opening ? -0.05 : 0.18) + 0.135 * Math.sin(time * 12));
    for (let i = 0; i < wings.length; i++) {
      const { root, feathers, sign } = wings[i];
      const angle = i ? state.rightAngle : state.leftAngle;
      const velocity = i ? state.rightVel : state.leftVel;
      const flap = opening ? 0.095 * Math.sin(time * 6) : angle * 0.87;
      root.rotation.z = sign * flap;
      root.scale.x =
        state.phase === 'launch'
          ? 0.28 + 0.72 * THREE.MathUtils.smoothstep(state.launchProgress, 0.25, 0.62)
          : state.isDiving
            ? 0.65
            : 1;
      const flex = THREE.MathUtils.clamp(-velocity * 0.038, -0.21, 0.21);
      feathers.forEach((joint, j) => {
        joint.rotation.z = (flex + Math.sin(time * 5 - j * 0.5) * 0.034) * (1 - 0.13 * j);
      });
      legs[i].rotation.set(
        0.49 - run * 0.30 + sign * kick,
        0,
        sign * 0.32,
      );
      arms[i].rotation.set(
        opening ? (i ? -0.55 : -2.17) : 0.34 - sign * stride * 0.36,
        0,
        sign * (opening ? 0.87 : 0.44),
        'XYZ',
      );
    }
  }
  return { player, pose };
}
