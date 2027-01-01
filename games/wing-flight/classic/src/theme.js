import { BLOCK_LENGTH, planBlock, variation } from '../../shared/src/blocks.js';

// 每三个街区组成一段。后续段落交替抽取开阔水面和街区，回退续飞时按同一局种子还原。
function district(index, { stage, runSeed }) {
  if (stage === 1) return index >= 2 ? 'beach' : 'office';
  if (stage === 2) return index >= 4 ? 'neon' : 'beach';
  const segment = Math.max(0, Math.floor(index / 3));
  if (segment < 4) return ['neon', 'bridge', 'moon', 'center'][segment];
  const alternatives = segment % 2 ? ['neon', 'center'] : ['bridge', 'moon'];
  return alternatives[variation(runSeed + segment * 97) < .5 ? 0 : 1];
}

function planDistrict(index, course) {
  const plan = planBlock(index);
  plan.kind = district(index, course);
  plan.water = ['beach', 'bridge', 'moon'].includes(plan.kind);
  plan.variant = course.stage === 1 ? index - 2 : index;
  // 从相邻街区推断海岸方向。桥面可通车，只有接到开阔海面时才收口。
  const sea = kind => kind === 'beach' || kind === 'moon';
  plan.openSea = sea(plan.kind);
  if (!plan.openSea) {
    const shore = sea(district(index+1, course)) ? 1 : sea(district(index-1, course)) ? -1 : 0;
    if (shore) {
      plan.seafront = shore;
      plan.cross = plan.start + (shore > 0 ? BLOCK_LENGTH - 13 : 13);
      plan.half = 7;
      // 同时裁剪碰撞和可见楼座，给横路、步道和护栏留出位置。
      plan.lots = plan.lots.filter(lot => {
        const near = Math.max(lot.z - lot.depth / 2, shore < 0 ? plan.cross + 10 : plan.start);
        const far = Math.min(lot.z + lot.depth / 2, shore > 0 ? plan.cross - 10 : plan.start + BLOCK_LENGTH);
        lot.z = (near + far) / 2;
        lot.depth = far - near;
        return lot.depth > 5;
      });
    }
  }
  if (plan.water) {
    plan.lots = [];
    if (plan.kind === 'bridge') {
      for (const side of [-1, 1]) {
        plan.lots.push({ side, z: plan.start + 54, front: 10, width: 2, depth: 3, height: 36 });
      }
    }
  }
  return plan;
}

export const theme = {
  sky: ['#55c7e8', '#97d7ed', '#ffbeac', '#ffcca7', '#edb6b5'],
  clouds: ['#fff2cd', '#ffd9bf'],
  viewDistance: 280,
  fog: 0xe6b6c8, shade: 0xada2e4, sun: 0xffd5a0, rim: 0xffd2bc,
  blades: [0xfff6dc, 0xffdce5, 0xffbfd1, 0xff98ba, 0xea6297],
  tufts: [0xfff8ed, 0xffc4db], feather: 0xffa6cb,
  crossingExtra: 0, planDistrict,
};
