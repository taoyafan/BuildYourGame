/**
 * 微光守望 · 数值体检。用真实的战斗核心和营地规则自动对局，不另写一套公式。
 * 用法：node games/ember-watch/tools/balance-check.mjs [main] [challenge] [cards] [curve] [--runs 24]
 * 不带名称时输出全部。--runs 是每个格子的局数，越大越稳。
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { CHALLENGE_MODIFIERS, createChallengeStages, ENEMY_STATS, OUTPOSTS } from '../src/campaign.js';
import { CAMP_CARDS } from '../src/roguelike.js';
import { allLevels, createGame, createPlayer, playNight, playRun, seededRandom, SKILLS } from './autoplay.js';

// ---------- 单局任务，在子线程里执行 ----------

/** 单夜测试：心数不设上限，看一套构筑会放过多少只狼。 */
function playBench({ stage, tier, night, cards, evolutions = {}, embers = 0, level, seed, skill = '普通' }) {
  const random = seededRandom(seed);
  Math.random = random;
  const game = createGame({ stage, tier, random, profile: { cleared: 9, weapon: 'spear', party: cards.filter(id => CAMP_CARDS.get(id).kind === 'deploy'), itemTraining: allLevels(level) } });
  const { run, camp } = game;
  // 开局会带上第一位同伴，这里由卡组统一部署
  const { party } = run.profile;
  run.profile.party = [];
  run.start(night);
  run.profile.party = party;
  for (const id of cards) run.addCard(id, true);
  Object.assign(run.evolutions, evolutions);
  run.quiver = run.mods.quiverMax;
  run.embers = run.nightInterestPrincipal = embers;
  run.fenceHp = 999;
  playNight(game, createPlayer(game, SKILLS[skill], random));
  if (run.phase === 'shop') camp.collect();
  return { lost: 999 - run.fenceHp, gained: run.embers - embers, seconds: run.battleSec };
}
const JOBS = { run: playRun, bench: playBench };

// ---------- 汇总与输出 ----------

function startPool() {
  const waiting = new Map(), workers = Array.from({ length: Math.max(1, availableParallelism() - 1) }, () => new Worker(new URL(import.meta.url)));
  let next = 0;
  for (const worker of workers) {
    worker.on('message', ({ id, result, error }) => {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      error ? reject(new Error(error)) : resolve(result);
    });
    worker.on('error', error => { for (const { reject } of waiting.values()) reject(error); });
  }
  return {
    play: (job, setup) => new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      workers[id % workers.length].postMessage({ id, job, setup });
    }),
    stop: () => Promise.all(workers.map(worker => worker.terminate())),
  };
}

async function report() {
  const args = process.argv.slice(2), at = args.indexOf('--runs');
  const runs = at >= 0 ? Number(args.splice(at, 2)[1]) : 24;
  const sections = { main: mainline, challenge, cards: cardValue, curve };
  const unknown = args.filter(name => !sections[name]);
  if (unknown.length || !(runs > 0)) {
    console.log('用法：node tools/balance-check.mjs [main] [challenge] [cards] [curve] [--runs 24]');
    process.exitCode = unknown.length || at >= 0 ? 1 : 0;
    return;
  }
  const pool = startPool();
  try {
    console.log('命中率由程序玩家的瞄准误差和反应时间产生，不等于真人数据；适合比较改动前后和方案之间的差异。');
    for (const name of args.length ? args : Object.keys(sections)) await sections[name](pool, runs);
  } finally { await pool.stop(); }
}

const mean = (rows, pick) => rows.reduce((sum, row) => sum + pick(row), 0) / rows.length;
const percent = value => Math.round(value * 100) + '%';
// 中文占两格
const width = text => [...text].reduce((sum, ch) => sum + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
function table(head, rows) {
  const all = [head, ...rows].map(row => row.map(String)), sizes = head.map((_, i) => Math.max(...all.map(row => width(row[i]))));
  const line = row => row.map((cell, i) => cell + ' '.repeat(sizes[i] - width(cell))).join(' | ').trimEnd();
  console.log([line(all[0]), sizes.map(n => '-'.repeat(n)).join('-|-'), ...all.slice(1).map(line)].join('\n'));
}
const batch = (pool, runs, setup) => Promise.all(Array.from({ length: runs }, (_, k) => pool.play('run', { ...setup, seed: k * 7919 + 17 })));
const lostByNight = rows => Array.from({ length: Math.max(...rows.map(r => r.nights.length)) }, (_, i) => {
  const played = rows.filter(r => r.nights[i]);
  return mean(played, r => r.nights[i].lost).toFixed(1);
}).join(' ');

// 只用主线送的军备，不抽军需、不操练
function gearFor(stage) {
  const got = (post, id) => stage > post ? [id] : [];
  return {
    weapon: stage > 5 ? 'blast' : 'spear',
    party: [...got(1, 'torch_thrower'), ...got(3, 'frost_hunter'), ...got(8, 'collector')],
    blueprints: [...(stage === 3 || stage === 4 ? ['spike_barricade'] : []), ...got(4, 'knockback'), ...got(9, 'frost_pool')],
    frontPlan: stage > 4 ? 'spike_barricade' : '',
  };
}
async function mainline(pool, runs) {
  console.log(`\n=== 主线 10 据点 · 只用主线送的军备 · 操练 0 级 · 每格 ${runs} 局 ===`);
  const rows = await Promise.all(OUTPOSTS.map(async ({ id: stage, name }) => {
    const play = skill => batch(pool, runs, { stage, skill, profile: gearFor(stage) });
    // 第一据点的教学不投矛就不会推进，没有挂机结果
    const [idle, novice, normal, expert] = await Promise.all([stage > 1 ? play('挂机') : null, play('新手'), play('普通'), play('熟练')]);
    const show = rows => rows ? percent(mean(rows, r => r.won)) + ' / ' + mean(rows, r => r.hearts).toFixed(1) : '—';
    return [`${stage} ${name}`, show(idle), show(novice), show(normal), show(expert), [novice, normal, expert].map(r => percent(mean(r, x => x.hitRate))).join(' '), lostByNight(normal)];
  }));
  console.log('通关率 / 平均剩余心；命中率依次为新手、普通、熟练；最后一列是普通玩家每夜平均掉心。');
  table(['据点', '挂机', '新手', '普通', '熟练', '命中率', '每夜掉心'], rows);
}

const BUILDS = {
  火把群攻: { weapon: 'blast', party: ['torch_thrower', 'frost_hunter', 'drummer', 'collector'], frontPlan: 'spike_barricade', blueprints: ['frost_pool', 'flame_gate'] },
  重弩破甲: { weapon: 'lance', party: ['arbalest', 'frost_hunter', 'drummer', 'collector'], frontPlan: 'spike_barricade', blueprints: ['frost_pool', 'snare_traps'] },
  双防线: { weapon: 'spear', party: ['frost_hunter', 'torch_thrower', 'drummer', 'arbalest'], frontPlan: 'frost_pool', blueprints: ['flame_gate', 'spike_barricade'] },
  经济转火: { weapon: 'blast', party: ['collector', 'torch_thrower', 'frost_hunter', 'crow_scout'], frontPlan: 'spike_barricade', blueprints: ['frost_pool', 'flame_gate'] },
};
async function challenge(pool, runs) {
  console.log(`\n=== 星辉岛整局 10 关 · 抽卡、购买、治疗、跨关留心都走游戏规则 · 每格 ${runs} 局 ===`);
  console.log('每格为 通关率 / 平均通过关数。挂机列用 20 级操练，检查满练度能不能不动手通关。');
  const curves = [], money = [];
  const rows = (await Promise.all(CHALLENGE_MODIFIERS.map((mod, i) => Promise.all(Object.entries(BUILDS).map(async ([name, build]) => {
    const play = (skill, level) => batch(pool, runs, { tier: i + 1, skill, profile: { ...build, itemTraining: allLevels(level) } });
    const cells = await Promise.all([play('挂机', 20), play('普通', 0), play('普通', 10), play('普通', 20), play('熟练', 20)]);
    const show = rows => percent(mean(rows, r => r.won)) + ' / ' + mean(rows, r => r.cleared).toFixed(1);
    curves.push([mod.name, name, lostByNight(cells[3])]);
    const all = cells[3], nights = all.flatMap(r => r.nights.filter(n => n.income !== undefined));
    money.push([mod.name, name, mean(nights, n => n.income).toFixed(1), mean(nights, n => n.bought.length).toFixed(2), mean(nights, n => n.refreshed).toFixed(2), mean(all, r => r.evolutions).toFixed(1),
      percent(mean(all, r => r.nights.some(n => n.bought?.some(id => CAMP_CARDS.get(id)?.kind === 'synergy'))))]);
    return [mod.name, name, ...cells.map(show)];
  }))))).flat();
  table(['挑战阶', '阵容', '挂机 20 级', '普通 0 级', '普通 10 级', '普通 20 级', '熟练 20 级'], rows);
  const order = row => rows.findIndex(r => r[0] === row[0] && r[1] === row[1]);
  console.log('\n普通玩家、20 级操练时每关平均掉心（只统计打到该关的局）：');
  table(['挑战阶', '阵容', 'C-1 → C-10'], curves.sort((a, b) => order(a) - order(b)));
  console.log('\n同一批对局的营地账目：');
  table(['挑战阶', '阵容', '每关晶石', '每关购入', '每关刷新', '整局进阶数', '买到联动的局'], money.sort((a, b) => order(a) - order(b)));
}

// 单卡价值：同一套底牌，有这张卡和没有这张卡各打一遍，比较放过的狼
const BENCHES = [{ stage: 7, night: 4 }, { stage: 8, night: 3 }, { stage: 9, night: 3 }, { stage: 10, night: 3 }, { tier: 1, night: 3 }, { tier: 2, night: 3 }, { tier: 3, night: 2 }];
const NEEDS = {
  icefire: ['frost_hunter', 'flame_gate'], spear_assist: ['frost_hunter', 'knockback', 'triple_volley'],
  defense_resonance: ['spike_barricade', 'frost_pool', 'snare_traps'], crystal_war: ['collector', 'crow_scout', 'drummer'],
};
async function cardValue(pool, runs) {
  const seeds = Math.max(8, runs);
  console.log(`\n=== 单卡价值 · 普通玩家 · 操练 0 级 · ${BENCHES.length} 个中后期夜晚各 ${seeds} 局 ===`);
  const cache = new Map();
  const measure = setup => {
    const key = JSON.stringify(setup);
    if (!cache.has(key)) cache.set(key, Promise.all(BENCHES.map(async bench => {
      const rows = await Promise.all(Array.from({ length: seeds }, (_, k) => pool.play('bench', { ...bench, ...setup, level: 0, seed: k * 104729 + 5 })));
      const lost = mean(rows, r => r.lost);
      return { lost, gained: mean(rows, r => r.gained), noise: mean(rows, r => (r.lost - lost) ** 2) / seeds };
    })));
    return cache.get(key);
  };
  const jobs = [];
  for (const card of CAMP_CARDS.values()) {
    if (card.kind === 'fallback') continue;
    const unit = card.kind === 'deploy' || card.unit === 'spear' || card.kind === 'synergy' ? [] : [card.unit];
    const base = [...new Set(['torch_thrower', ...unit, ...(NEEDS[card.id] || [])])].filter(id => id !== card.id);
    if (card.kind === 'evolution' && CAMP_CARDS.has(card.unit + '_training')) base.push(card.unit + '_training', card.unit + '_training');
    for (const branch of card.choices || [null])
      jobs.push({ card, branch, embers: card.id === 'crystal_war' ? 40 : 20, base, evolutions: branch ? { [card.unit]: branch.id } : {} });
  }
  const rows = await Promise.all(jobs.map(async ({ card, branch, embers, base, evolutions }) => {
    const [without, withIt] = await Promise.all([measure({ cards: base, embers }), measure({ cards: [...base, card.id], embers, evolutions })]);
    const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
    const saved = total(without, 'lost') - total(withIt, 'lost');
    const noise = 2 * Math.sqrt([...without, ...withIt].reduce((sum, row) => sum + row.noise, 0)) / without.length;
    return { value: saved / card.cost * 10, cells: [branch ? `${card.name} · ${branch.name}` : card.name, card.cost, total(without, 'lost').toFixed(1), total(withIt, 'lost').toFixed(1),
      (saved / card.cost * 10).toFixed(2), '±' + (noise / card.cost * 10).toFixed(2), (total(withIt, 'gained') - total(without, 'gained')).toFixed(1)] };
  }));
  console.log('「每 10 晶石少漏」越高越划算，同价位的卡应当接近；差距小于误差时视为相同。经济卡看最后一列。');
  console.log('程序玩家不会专门排队穿刺、对准烈焰门或连续快投，穿星、烈焰门、震退、矛袋的实际价值会更高。');
  table(['卡牌', '售价', '没有时漏狼', '有时漏狼', '每 10 晶石少漏', '误差', '每夜多得晶石'], rows.sort((a, b) => b.value - a.value).map(r => r.cells));
}

/** 只读编排，不对局：三阶血量横向递增，除中场狼王峰外逐关递增。 */
function curve() {
  console.log('\n=== 星辉岛编排节奏（怪数 / 总血量）===');
  const hp = stage => stage.spawns.reduce((sum, s) => sum + (s.hp || (ENEMY_STATS[s.type]?.hp ?? 1)), 0);
  const tiers = CHALLENGE_MODIFIERS.map(mod => createChallengeStages(mod));
  let floor = tiers.map(() => 0);
  table(['关', ...CHALLENGE_MODIFIERS.map(mod => mod.name), '三阶递增', '逐关递增'], tiers[0].map((_, i) => {
    const now = tiers.map(stages => hp(stages[i]));
    const across = now.every((value, k) => !k || value > now[k - 1]), along = now.every((value, k) => value > floor[k]);
    if (i !== 4) floor = now;
    return [`C-${i + 1}${i === 4 ? ' 狼王峰' : ''}`, ...tiers.map((stages, k) => stages[i].spawns.length + ' / ' + now[k]), across ? '是' : '否 ←', along ? '是' : '否 ←'];
  }));
}

if (!isMainThread) {
  parentPort.on('message', ({ id, job, setup }) => {
    try { parentPort.postMessage({ id, result: JOBS[job](setup) }); }
    catch (error) { parentPort.postMessage({ id, error: `${error.message}\n设定：${JSON.stringify(setup)}` }); }
  });
} else await report();
