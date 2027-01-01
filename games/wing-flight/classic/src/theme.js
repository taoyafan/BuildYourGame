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
  if (course.stage === 1 && index === 1) {
    // 用最后一个街口做滨海丁字路，临海侧留出步道。渲染和碰撞共用楼座边界。
    plan.seafront = true;
    plan.cross = plan.start + BLOCK_LENGTH - 13;
    plan.half = 7;
    const limit = plan.cross - plan.half - 3;
    plan.lots = plan.lots.filter(lot => {
      const front = lot.z - lot.depth / 2;
      lot.depth = Math.min(lot.depth, limit - front);
      lot.z = front + lot.depth / 2;
      return lot.depth > 5;
    });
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
