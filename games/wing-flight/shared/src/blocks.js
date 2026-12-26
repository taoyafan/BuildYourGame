// 每条横街两侧都留出街角空地。渲染和碰撞共用同一份临街建筑轮廓。
export const BLOCK_LENGTH = 108;
export const ROAD_HALF = 6.6;
export function variation(seed) {
  const n = Math.sin(seed * 731.27 + 37.41) * 41289.11;
  return n - Math.floor(n);
}

export function crossAt(index) {
  return index * BLOCK_LENGTH + (index === 0 ? 48 : 44 + Math.floor(variation(index) * 21));
}

export function planBlock(index, crossingExtra = 0) {
  const start = index * BLOCK_LENGTH;
  const cross = crossAt(index);
  const half = [10, 8, 13, 9][Math.abs(index) % 4] + crossingExtra;
  const plazaSide = variation(index + 41) > 0.5 ? 1 : -1;
  const lots = [];
  for (const side of [-1, 1]) {
    const gap = half + 5 + (side === plazaSide ? 7 : 0);
    for (const [a, b] of [
      [start, cross - gap],
      [cross + gap, start + BLOCK_LENGTH],
    ]) {
      const count = b - a > 30 ? 2 : 1;
      const step = (b - a) / count;
      for (let j = 0; j < count; j++) {
        const seed = index * 53 + lots.length * 3;
        const inset = side === plazaSide && j === 0 ? (index % 4 === 2 ? 12 : 5) : 0;
        lots.push({
          side,
          seed,
          z: a + (j + 0.5) * step,
          depth: step - 1.1,
          front: 9.9 + inset + variation(seed + 5) * 2.8,
          height: 23 + Math.floor(variation(seed + 2) * 7) * 3.3,
          width: 13 + Math.floor(variation(seed + 1) * 7),
        });
      }
    }
  }
  return { start, cross, half, lots };
}

export function inBuilding(block, x, y, z) {
  return block.lots.some(
    (lot) =>
      -x * lot.side >= lot.front - 0.5 &&
      -x * lot.side <= lot.front + lot.width + 0.5 &&
      Math.abs(z - lot.z) <= lot.depth / 2 + 0.5 &&
      y <= lot.height + 0.5,
  );
}
