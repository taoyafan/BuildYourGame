import * as THREE from 'three';
import { group, mesh, box, ball, cylinder, batch } from './shapes.js';
import { facade } from './city.js';

const ink = 0x28223b,
  suit = 0x323a60,
  skin = 0xff976a;

function createBoss(parent) {
  const boss = group(parent);
  const body = group(boss);
  ball(body, suit, 0, 0, 0, 1.21, 1.35, 0.89);
  box(body, 0xffffff, 0, 0.24, 0.367, 0.41, 0.49, 0.14);
  box(body, 0xffae10, 0, 0.067, 0.493, 0.158, 0.69, 0.071).rotation.z = -0.25;
  ball(body, skin, 0, 0.89, 0, 1.25, 1.22, 1.15);
  ball(body, ink, 0, 0.86, -0.243, 1.35, 1.13, 0.94);
  ball(body, 0x721f36, 0, 0.69, 0.556, 0.45, 0.224, 0.095);
  box(body, 0xfff5ec, 0, 0.739, 0.605, 0.326, 0.046, 0.028);
  ball(body, 0xf47749, 0, 0.879, 0.584, 0.21, 0.167, 0.136);
  const feet = [];
  for (const s of [-1, 1]) {
    ball(body, skin, s * 0.594, 0.81, 0, 0.25, 0.31, 0.2);
    ball(body, 0xffe7de, s * 0.215, 0.96, 0.504, 0.307, 0.205, 0.144);
    ball(body, ink, s * 0.179, 0.945, 0.586, 0.11, 0.135, 0.073);
    box(body, ink, s * 0.219, 1.074, 0.586, 0.433, 0.092, 0.078).rotation.z = s * 0.49;
    const leg = group(boss, s * 0.232, -0.41, 0);
    cylinder(leg, suit, 0, -0.254, 0, 0.374, 0.58, 0.362);
    ball(leg, ink, 0, -0.57, 0.077, 0.407, 0.303, 0.563);
    feet.push(leg);
  }
  const files = group(body, -0.62, 0.15, 0.391);
  files.rotation.z = 0.51;
  box(files, 0xff771a, 0, 0, 0, 0.56, 0.89, 0.42);
  box(files, 0xfff5db, 0, 0.413, 0, 0.52, 0.21, 0.34);
  ball(files, skin, -0.24, 0, 0.22, 0.34, 0.32, 0.24);
  batch(body);
  const arm = group(boss, 0.48, 0.26, 0.1);
  cylinder(arm, suit, 0, 0, 0.4, 0.324, 0.86, 0.324).rotation.x = Math.PI / 2;
  ball(arm, skin, 0, 0, 0.945, 0.382, 0.38, 0.264);
  for (let i = 0; i < 4; i++) {
    const a = i * 0.86 - 0.84;
    ball(arm, skin, 0.226 * Math.sin(a), 0.226 * Math.cos(a), 1.01, 0.112, 0.307, 0.127).rotation.z = -a;
  }
  batch(arm);
  return (p, t) => {
    boss.position.set(-3.39 + 0.68 * p, 0.03 + Math.abs(Math.sin(t * 9)) * 0.1, -1.47 + p * 1.24);
    boss.rotation.set(0.14 + p * 0.23, 0.48, -0.067);
    arm.rotation.set(-0.13 + 0.24 * Math.sin(t * 7), 0.4, 0);
    feet[0].rotation.x = Math.sin(t * 10) * 0.82;
    feet[1].rotation.x = -feet[0].rotation.x;
  };
}

export function createOffice(scene) {
  const root = group(scene);
  const floor = group(root, 0, 2.38, 0);
  const room = group(floor, -1.31, 0, 0);
  const wall = facade(2);
  const edge = 0xffd8b2;
  const slate = 0x566288;
  // 朝 +Z 敞开的整层办公室，左右窗框与上下楼板共同构成出窗轮廓。
  box(room, wall, -4.29, -12.15, -5.15, 11.9, 22, 10);
  box(room, wall, -4.29, 11.85, -5.15, 11.9, 14, 10);
  box(room, edge, -4.3, -1.29, -4.82, 12, 0.41, 10.12);
  box(room, edge, -4.3, 4.65, -4.82, 12, 0.45, 10.12);
  box(room, 0xf5c2a1, -4.3, 1.72, -6.15, 12, 5.75, 0.24);
  for (let i = 0; i < 5; i++) {
    const x = 1.56 - i * 2.87;
    box(room, slate, x, -11.34, -0.012, 0.154, 19.65, 0.26);
    box(room, slate, x, 11.48, -0.012, 0.154, 13.24, 0.26);
    if (i === 0 || i === 3) box(room, slate, x, 1.75, 0, 0.18, 5.66, 0.27);
    box(room, 0xfff9d6, x, 4.38, -3.45, 1.84, 0.13, 2.44);
  }
  for (let j = 0; j < 3; j++) {
    const x = -5.35 + j * 2.52;
    const desk = group(room, x, 0, -3.65);
    box(desk, 0xe9ad81, 0, -0.14, 0, 2.44, 0.13, 1.3);
    for (const side of [-1, 1]) box(desk, slate, side * 0.94, -0.57, 0, 0.11, 1, 0.96);
    box(desk, ink, 0, 0.44, 0, 1.17, 0.718, 0.13);
    box(desk, 0x41739b, 0, 0.44, 0.072, 1.04, 0.607, 0.026);
    box(desk, ink, 0, 0, 0, 0.092, 0.315, 0.135);
    box(desk, slate, 0.46, 0.018, 1.05, 0.74, 0.86, 0.19);
    box(desk, ink, 0.46, -0.362, 0.89, 0.77, 0.13, 0.62);
    box(desk, ink, 0.46, -0.747, 0.958, 0.124, 0.7, 0.15);
    cylinder(desk, 0xffeed5, -0.86, 0.126, 0.21, 0.32, 0.41, 0.32);
    for (let n = -1; n <= 1; n++)
      ball(desk, 0x5b9b47, -0.86 + n * 0.143, 0.52, 0.21, 0.19, 0.55, 0.16).rotation.z = -n * 0.53;
  }
  const clock = group(room, -2.54, 2.52, -5.84);
  cylinder(clock, ink, 0, 0, 0, 1.76, 0.13, 1.76).rotation.x = Math.PI / 2;
  cylinder(clock, 0xfff4cd, 0, 0, 0.08, 1.64, 0.092, 1.64).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    box(clock, ink, 0.7 * Math.sin(a), 0.7 * Math.cos(a), 0.14, 0.038, 0.12, 0.03).rotation.z = -a;
  }
  box(clock, ink, 0, 0.312, 0.164, 0.051, 0.625, 0.034);
  box(clock, ink, 0, -0.219, 0.164, 0.091, 0.438, 0.039);
  for (let i = 0; i < 6; i++) {
    box(room, wall, 5 + i * 4, -14 - (i % 2) * 4, -17 - i * 6, 6, 20 + (i % 3) * 2, 7);
  }
  batch(room);
  const run = createBoss(floor);
  const papers = Array.from({ length: 5 }, () => box(root, 0xfffff0, 0, 0, 0, 0.38, 0.028, 0.48));
  function animate(player, camera, time, p) {
    run(p === null ? 0.42 : Math.min(1, 1.45 * p), time);
    papers.forEach((m, i) => {
      const t = (time * 0.63 + i * 0.2) % 1;
      m.position.set(-1.85 + 1.43 * t, 2.4 + 0.43 * Math.sin(4 * t + i) - 2.65 * t * t, 0.92 + 2.1 * t);
      m.rotation.set(time * 2 + i, 0.56 * i, 0.25 + i + time);
    });
    // 首屏展示出窗动作。点击后从办公室内起跑，掠过窗台，再展开双翼。
    const takeoff = p === null ? 1 : THREE.MathUtils.smoothstep(p, 0, 0.62);
    const burst = p === null ? 0 : THREE.MathUtils.smoothstep(p, 0.46, 1);
    player.position.set(
      0.39 + 1.54 * burst,
      -0.33 + 0.085 * Math.sin(time * 4) - 0.72 * burst,
      2.36 + burst * 5.08,
    );
    player.position.x -= 1.72 * (1 - takeoff);
    player.position.y += 2.66 * (1 - takeoff) + 0.77 * Math.sin(Math.PI * takeoff);
    player.position.z -= 3.8 * (1 - takeoff);
    player.rotation.set(-0.13 + burst * 0.28, 0.38, 0.1 + 0.057 * Math.sin(time * 4));
    const distance = Math.max(8.7, 6.25 / camera.aspect);
    camera.position.set(0.32 * distance + 0.48 + burst * 1.32, 4.16 + 0.31 * burst, 2.36 + distance + burst * 3.83);
    camera.position.x -= 3.21 * (1 - takeoff);
    camera.position.z -= 5.41 * (1 - takeoff);
    camera.lookAt(
      0.33 + 1.45 * burst - 2.24 * (1 - takeoff),
      1.34 - 0.69 * burst + 1.29 * (1 - takeoff),
      2.36 + burst * 5.08 - 3.8 * (1 - takeoff),
    );
  }
  return { root, animate };
}
