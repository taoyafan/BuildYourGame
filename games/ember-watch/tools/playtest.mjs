/**
 * 微光守望 · 自动试玩。用真实战斗核心打完全部主线和挑战，随机搭配阵容、货架和进阶，找报错、卡关和坏数值。
 * 用法：node games/ember-watch/tools/playtest.mjs [--runs 120]
 * 有问题时打印可复现的设定并以 1 退出。只检查规则，不检查画面和平台适配。
 */
import { CHALLENGE_MODIFIERS, OUTPOSTS } from '../src/campaign.js';
import { ALLY_IDS, CAMP_CARDS, DEFENSE_IDS } from '../src/roguelike.js';
import { allLevels, playRun, seededRandom, SKILLS } from './autoplay.js';

const at = process.argv.indexOf('--runs'), runs = at >= 0 ? Number(process.argv[at + 1]) : 120;
const bought = new Set(), branches = new Set(), problems = [];
let nights = 0, won = 0;

function pickSome(random, list, count) {
  return list.map(item => [random(), item]).sort((a, b) => a[0] - b[0]).slice(0, count).map(([, item]) => item);
}
function randomShopper(random) {
  return ({ run, camp }) => {
    const bag = [];
    // 多给晶石，让少见的进阶和联动也能轮到
    run.embers += 60;
    run.embersEarned += 60;
    if (random() < .5) camp.heal();
    if (random() < .3) camp.locked = camp.offers.some(o => !o.sold);
    for (let round = 0; round < 3; round++) {
      for (const offer of camp.offers) {
        const { id, choices } = offer.card, branch = choices ? choices[Math.floor(random() * choices.length)].id : '';
        if (!camp.buy(offer, branch)) continue;
        bag.push(id);
        bought.add(id);
        if (branch) branches.add(id + ':' + branch);
      }
      if (!camp.refresh()) break;
    }
    return { bought: bag };
  };
}

function inspect({ run, camp }) {
  nights++;
  const bad = Object.entries(run).filter(([, value]) => typeof value === 'number' && !Number.isFinite(value)).map(([key]) => key);
  if (bad.length) throw new Error('数值异常：' + bad.join('、'));
  if (run.embers < 0) throw new Error('晶石为负：' + run.embers);
  if (run.phase !== 'shop') return;
  // 营地断点：存下再读回，进度必须一致
  const saved = JSON.stringify(camp.snapshot());
  run.restore(JSON.parse(saved));
  run.damage = JSON.parse(saved).damageBySource;
  camp.restore(JSON.parse(saved));
  run.phase = 'shop';
  const again = JSON.stringify(camp.snapshot());
  if (again !== saved) throw new Error(`断点读回后不一致\n存：${saved}\n读：${again}`);
}

const plans = [...DEFENSE_IDS, 'knockback', 'triple_volley'], skills = Object.keys(SKILLS).slice(1);
for (let i = 0; i < runs; i++) {
  const random = seededRandom(i * 31 + 7), fresh = i < OUTPOSTS.length * skills.length;
  // 前几轮让每个水平按顺序打通主线，第一据点会走完整教学；其余随机
  const setup = fresh
    ? { stage: i % OUTPOSTS.length + 1, skill: skills[Math.floor(i / OUTPOSTS.length)], profile: { party: i % OUTPOSTS.length ? ['torch_thrower'] : [] } }
    : {
      ...(i % 2 ? { tier: i % CHALLENGE_MODIFIERS.length + 1 } : { stage: Math.floor(random() * OUTPOSTS.length) + 1 }),
      skill: skills[i % skills.length],
      profile: { cleared: 10, weapon: ['spear', 'blast', 'lance'][i % 3], tool: i % 4 ? 'hook' : 'magnet', party: pickSome(random, ALLY_IDS, 4),
        blueprints: pickSome(random, plans, 3), frontPlan: random() < .5 ? pickSome(random, DEFENSE_IDS, 1)[0] : '', itemTraining: allLevels([0, 5, 10, 20][i % 4]) },
    };
  try {
    won += playRun({ ...setup, seed: i + 1, shopper: randomShopper(random), onNight: inspect }).won;
  } catch (error) {
    problems.push(`第 ${i + 1} 局 ${JSON.stringify(setup)}\n${error.stack.split('\n').slice(0, 6).join('\n')}`);
  }
}

const cards = [...CAMP_CARDS.values()], missing = cards.filter(card => !bought.has(card.id)).map(card => card.name);
const unseen = cards.flatMap(card => (card.choices || []).filter(c => !branches.has(card.id + ':' + c.id)).map(c => c.name));
console.log(`试玩 ${runs} 局 ${nights} 夜，通关 ${won} 局，问题 ${problems.length} 个。买到过 ${bought.size}/${cards.length} 张卡${missing.length ? '，没轮到：' + missing.join('、') : ''}${unseen.length ? '；没轮到的进阶：' + unseen.join('、') : ''}`);
for (const problem of problems) console.log('\n' + problem);
process.exitCode = problems.length ? 1 : 0;