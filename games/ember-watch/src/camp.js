import { campInterestForBalance, getCardPrice, getHealPrice, NIGHT_SALARY, SHOP_REFRESH_BASE, SHOP_REFRESH_STEP } from './campaign.js';
import { BUILD, CAMP_CARDS, campCandidates, rollCampCards } from './roguelike.js';
import { MAX_FENCE_HP } from './battle.js';

/*
 * 营地规则：每夜收入、货架、购买、刷新与治疗。界面只负责展示和转发点击，验算工具直接调用同一份规则。
 */
export function createCamp(run, random = Math.random) {
  const camp = { offers: [], locked: false, visit: 0, refreshCost: SHOP_REFRESH_BASE, healBuys: 0, income: null, serial: 0 };

  const evolutionOpen = () => run.daily || run.post.id > 1 || run.profile.cleared >= 1;
  // 开局带的拒马被啃坏后，仍可在营地重买
  const plans = () => run.plan === 'spike_barricade' && !run.upgrades[run.plan] ? [run.plan, ...run.profile.blueprints] : run.profile.blueprints;
  const candidates = () => campCandidates({
    owned: run.upgrades, choices: run.evolutions, party: run.profile.party, plans: plans(),
    allowAdvanced: run.daily || run.post.id >= 7 || run.profile.cleared >= 7,
    allowEvolutionGate: evolutionOpen(),
    late: run.daily && run.waveIndex >= 7,
  });
  function lesson() {
    if (run.daily || run.waveIndex !== 0 || run.profile.cleared !== run.post.id - 1) return '';
    return run.post.id === 3 ? 'spike_barricade' : run.post.id === 4 ? run.profile.party[1] || '' : '';
  }

  function roll(previous = [], held = []) {
    const all = candidates(), possible = new Set(all.map(card => card.id));
    const { daily, post, profile, waveIndex, plan } = run;
    const preserved = held.filter(o => !o.sold && possible.has(o.card.id));
    const taught = lesson();
    const count = !daily && profile.cleared < 2 && post.id <= 2 ? 2 : 3;
    const pinned = preserved.map(o => o.card.id);
    if (!previous.length && possible.has(taught) && !pinned.includes(taught)) pinned.unshift(taught);
    if (!daily && post.id === 1 && !profile.cleared)
      pinned.push(...(waveIndex === 0 ? ['swift_throw', 'spear_pouch'] : ['rapid_pierce', 'swift_throw']));
    if (!daily && post.id === 2 && profile.cleared < 2) {
      if (possible.has('torch_thrower_training')) pinned.push('torch_thrower_training');
      if (possible.has('torch_thrower_evolution')) pinned.push('torch_thrower_evolution');
      if (possible.has('spear_evolution') && pinned.length < count) pinned.push('spear_evolution');
    }
    if (plan === 'spike_barricade' && possible.has(plan) && !run.upgrades[plan] && pinned.length < count) pinned.push(plan);
    const ids = rollCampCards(all, { count, firstVisits: camp.visit <= 2, previous, pinned, owned: run.upgrades, rng: random });
    camp.offers = ids.map(id => {
      const card = CAMP_CARDS.get(id), prior = preserved.find(offer => offer.card.id === id), cost = getCardPrice(card);
      return {
        card, deliveryId: prior?.deliveryId ?? ++camp.serial, level: run.upgrades[id] || 0, sold: false,
        price: prior?.price ?? (id === taught ? Math.min(cost, Math.max(NIGHT_SALARY, run.embers)) : cost),
      };
    });
  }

  /** 新的一局：清空货架与购买记录。 */
  function reset() {
    Object.assign(camp, { offers: [], locked: false, visit: 0, refreshCost: SHOP_REFRESH_BASE, healBuys: 0, income: null });
  }

  /** 发放本夜收入。 */
  function collect() {
    const { upgrades } = run, collector = Boolean(upgrades.collector), lv = run.level('collector');
    const extraInterestCap = collector ? Math.ceil(lv / 2) + (lv >= 20 ? 4 : 0) : 0;
    const interest = campInterestForBalance(run.nightInterestPrincipal, extraInterestCap);
    const vault = collector && run.evolved('collector', 'vault')
      ? Math.min(BUILD.collector.interestCap, Math.floor(run.embers * BUILD.collector.interestRate)) : 0;
    const bonus = collector ? BUILD.collector.income + BUILD.collector.perLevel * run.training('collector') + vault
      + Math.floor(lv / 2) + (lv >= 5 ? 2 : 0) + (lv >= 10 ? 1 : 0) + (lv >= 20 ? 3 : 0) : 0;
    const total = NIGHT_SALARY + interest + bonus;
    run.embers += total;
    run.embersEarned += total;
    camp.income = { picked: run.nightPickedCrystals, salary: NIGHT_SALARY, interest, collector: bonus, collectorInterestBonus: extraInterestCap };
    return camp.income;
  }

  /** 摆出新货架；锁货时保留没卖掉的。 */
  function restock() {
    camp.refreshCost = SHOP_REFRESH_BASE;
    const held = camp.locked ? camp.offers : [];
    camp.locked = false;
    camp.visit++;
    roll([], held);
  }

  /** 营地里的完整进度，存盘后可由 run.restore 与 camp.restore 恢复。 */
  function snapshot() {
    const { waveIndex, fenceHp, embers, embersEarned, kills, headshots, airKills, spearsThrown, spearsHit, feathers } = run;
    return {
      waveIndex, fenceHp, embers, embersEarned, kills, headshots, airKills, spearsThrown, spearsHit, feathers,
      healBuys: camp.healBuys, lastCampBreakdown: camp.income, runPlan: run.plan,
      biteCount: run.mods.hasBarricade ? run.bites : 0,
      ownedUpgrades: { ...run.upgrades }, runEvolutions: { ...run.evolutions }, damageBySource: { ...run.damage },
      shopVisit: camp.visit, shopLocked: camp.locked, shopRefreshCost: camp.refreshCost,
      shopOffers: camp.offers.map(({ card, price, level, sold }) => ({ id: card.id, price, level, sold })),
      runBattleSec: Math.floor(run.battleSec),
    };
  }

  function restore(cp) {
    reset();
    camp.visit = Math.max(1, Number(cp.shopVisit) || (Number(cp.waveIndex) || 0) + 1);
    camp.locked = cp.shopLocked === true;
    camp.healBuys = Math.max(0, Math.floor(Number(cp.healBuys) || 0));
    camp.income = cp.lastCampBreakdown && typeof cp.lastCampBreakdown === 'object' ? cp.lastCampBreakdown : null;
    const saved = Array.isArray(cp.shopOffers) ? cp.shopOffers.map(entry => ({ ...entry, deliveryId: ++camp.serial, card: CAMP_CARDS.get(entry?.id) })) : [];
    if (saved.length && saved.every(o => o.card && Number.isFinite(o.price) && o.price >= 0 && Number.isInteger(o.level) && o.level >= 0)) {
      camp.offers = saved;
      camp.refreshCost = Math.max(SHOP_REFRESH_BASE, Number(cp.shopRefreshCost) || SHOP_REFRESH_BASE);
    } else {
      camp.locked = false;
      roll();
    }
  }

  const affordable = offer => !offer.sold && run.embers >= offer.price;
  /** 购买。进阶卡需要给出分支 choice。 */
  function buy(offer, choice = '') {
    const { card } = offer;
    if (!affordable(offer)) return false;
    if (card.choices && (!card.choices.some(item => item.id === choice) || run.evolutions[card.unit])) return false;
    run.embers -= offer.price;
    offer.sold = true;
    if (choice) run.evolutions[card.unit] = choice;
    run.addCard(card.id);
    return true;
  }

  function canRefresh() {
    const unsold = camp.offers.filter(o => !o.sold);
    if (camp.locked && unsold.length === camp.offers.length) return false;
    const heldSynergy = camp.locked && unsold.some(o => o.card.kind === 'synergy');
    return candidates().some(card => !unsold.some(o => o.card.id === card.id) && !(heldSynergy && card.kind === 'synergy'));
  }
  function refresh() {
    if (!canRefresh() || run.embers < camp.refreshCost) return false;
    run.embers -= camp.refreshCost;
    camp.refreshCost += SHOP_REFRESH_STEP;
    roll(camp.offers.map(offer => offer.card.id), camp.locked ? camp.offers : []);
    return true;
  }

  const healPrice = () => getHealPrice(camp.healBuys);
  function heal() {
    const price = healPrice();
    if (run.fenceHp >= MAX_FENCE_HP || run.embers < price) return false;
    run.embers -= price;
    camp.healBuys++;
    run.fenceHp++;
    return true;
  }

  return Object.assign(camp, { evolutionOpen, reset, collect, restock, snapshot, restore, affordable, buy, canRefresh, refresh, healPrice, heal });
}