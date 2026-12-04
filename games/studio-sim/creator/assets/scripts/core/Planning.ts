// Plain JavaScript syntax, so a throwaway Node script can load this module without a TypeScript compiler.
// One source for the economic model's work, office staffing, salary speed and market reference time.
export const STANDARD_SPEED = 100;
export const LABOR_PARAMETERS = { wageDay: 400, standardQ: 60, wageExp: 3 };
export function salaryFactor(quality) {
  const ratio = Math.max(0, quality) / LABOR_PARAMETERS.standardQ;
  return ratio <= 1 ? ratio : Math.pow(ratio, LABOR_PARAMETERS.wageExp);
}
export function qualityFromFactor(value) {
  return Math.min(100, LABOR_PARAMETERS.standardQ * (value <= 1 ? Math.max(0, value) : Math.pow(value, 1 / LABOR_PARAMETERS.wageExp)));
}
export function moduleUpdateWork(work, oldQuality, target) {
  const value = salaryFactor(target);
  return value > 0 ? work * Math.max(0, 1 - salaryFactor(oldQuality) / value) : 0;
}
export function moduleUpdatedQuality(work, oldQuality, target, effort) {
  if (work <= 0 || target <= oldQuality) return oldQuality;
  return Math.max(oldQuality, Math.min(target, qualityFromFactor(salaryFactor(oldQuality) + Math.max(0, effort) / work * salaryFactor(target))));
}
export const PLANNING_OFFICES = [
  { name: '自家', seats: 1, rent: 0, cost: 0, crew: 1, peak: 45 },
  { name: '起步小屋', seats: 4, rent: 1.5, cost: 0, crew: 3, peak: 48 },
  { name: '正式办公室', seats: 10, rent: 3, cost: 8, crew: 6, peak: 60 },
  { name: '独立工作室', seats: 20, rent: 6, cost: 32, crew: 10, peak: 70 },
  { name: '写字楼整层', seats: 40, rent: 12, cost: 64, crew: 24, peak: 85 },
  { name: '园区大楼', seats: 100, rent: 30, cost: 160, crew: 60, peak: 93 }
];
// `price` is the unit price that makes a title scored at the break-even line pay back exactly.
// `scoreExp` rises with scale so break-even stays at 48 while higher scales earn higher ROI above it.
export const PLANNING_SCALES = [
  { name: '小', w: 1, W: 47, price: 69.6, scoreExp: 1.24, office: 1 },
  { name: '中', w: 5, W: 235, price: 90.4, scoreExp: 1.52, office: 2 },
  { name: '大', w: 20, W: 940, price: 124.1, scoreExp: 1.82, office: 3 },
  { name: '超大', w: 90, W: 4230, price: 174.4, scoreExp: 2.14, office: 4 }
];
// A title's display scale is read from its nominal person-days: 85% of the next anchor W.
export const SCALE_BOUNDS = [200, 800, 3600];
export function scaleOfWork(work, medium = SCALE_BOUNDS[0]) {
  if (work < medium) return 0;
  const index = SCALE_BOUNDS.findIndex((bound, position) => position > 0 && work < bound);
  return index < 0 ? SCALE_BOUNDS.length : index;
}

// The shape of one market round: a quarter rising, half holding, a quarter falling. The length of a round
// and how far each axis swings are decided in Studio.ts, where the module table is known.
export const ROTATION_PARAMETERS = { rise: 0.5, hold: 2, fall: 0.5 };

export function referenceProduction(scale, crew, speed = STANDARD_SPEED) {
  const plan = PLANNING_SCALES[scale];
  const office = PLANNING_OFFICES[plan.office];
  const workers = crew === undefined ? office.crew : crew;
  if (!Number.isFinite(workers) || workers <= 0 || !Number.isFinite(speed) || speed <= 0) throw new Error('人数和速度必须为正数');
  return Math.ceil(plan.W / (workers * speed / STANDARD_SPEED));
}

export function cycleSpan(scale) {
  const production = referenceProduction(scale);
  const r = ROTATION_PARAMETERS;
  const rise = Math.ceil(production * r.rise);
  const hold = Math.ceil(production * r.hold);
  const fall = Math.ceil(production * r.fall);
  return { production, rise, hold, fall, total: rise + hold + fall };
}

export function cyclePhase(scale, age) {
  const t = cycleSpan(scale);
  if (age < t.rise) return { phase: '升温', strength: Math.max(0, age / t.rise) };
  if (age < t.rise + t.hold) return { phase: '持续', strength: 1 };
  return { phase: '退潮', strength: Math.max(0, Math.min(1, (t.total - age) / t.fall)) };
}

// ---- Single-title economy ----
// The formulas of 数值设计.md §四–§六, used by the running game and by throwaway checks. Nothing here
// knows about save files; callers pass plain numbers.
// Fitted so the best campaign moves none → full → none at scores 50 / 70 / 85 / 95 for every scale.
export const ECONOMY = {
  pool: 6000, poolExp: 0.93, scoreExp: 1.24,
  breakEven: 48, receptFrom: 36.207,
  convBase: 0.032, convGain: 0.1372, convExp: 1.2124, forget: 0.0588,
  kSlope: 4.85, kOffset: 2.4, kMax: 2.15,
  half: 60, natural: 0.0008, platform: 0.30,
  fanCarry: 0.7, valuationDays: 540,
  unitBase: 0.289, unitSlope: 0.4387,
  drift: 1, driftCap: 10
};
// Total launch attention as a share of the market, and what each paid step buys. The first row is no
// campaign at all: only the platform's own recommendation.
export const PROMOTION_TIERS = [['不投', 0.30], ['试水', 0.409], ['常规', 0.517], ['力推', 0.626], ['全力', 0.735]];

const bound = (v, a, b) => Math.min(b, Math.max(a, v));
export function monthlyWage(quality, speed = STANDARD_SPEED) {
  return LABOR_PARAMETERS.wageDay * 30 / 10000 * salaryFactor(quality) * (speed / STANDARD_SPEED);
}
// The industry bar rises a point a year (capped): every curve reads the score minus this shift.
export function industryShift(day) {
  return Math.min(ECONOMY.driftCap, Math.floor(Math.max(0, day - 1) / 360) * ECONOMY.drift);
}
export function marketScore(q, day) { return bound(q - industryShift(day), 0, 100); }
export function receptionOf(q) { return bound((q - ECONOMY.receptFrom) / (100 - ECONOMY.receptFrom), 0, 1); }
export function scaleWeightOfWork(work) {
  return Math.max(0.25, work / PLANNING_SCALES[0].W);
}
export function scoreExpOfWork(work) {
  if (work <= PLANNING_SCALES[0].W) return PLANNING_SCALES[0].scoreExp;
  const last = PLANNING_SCALES[PLANNING_SCALES.length - 1];
  if (work >= last.W) return last.scoreExp;
  for (let i = 0; i < PLANNING_SCALES.length - 1; i++) {
    const a = PLANNING_SCALES[i];
    const b = PLANNING_SCALES[i + 1];
    if (work <= b.W) {
      const t = Math.log(work / a.W) / Math.log(b.W / a.W);
      return a.scoreExp + (b.scoreExp - a.scoreExp) * t;
    }
  }
  return last.scoreExp;
}
export function scoreExpOf(scale, work = 0) {
  return work > 0 ? scoreExpOfWork(work) : (PLANNING_SCALES[scale]?.scoreExp ?? ECONOMY.scoreExp);
}
export function rentPerDayOfWork(work) {
  const low = PLANNING_SCALES[0].W;
  const mid = PLANNING_SCALES[1].W;
  if (work <= low) return 125;
  if (work >= mid) return 100;
  return 125 - 25 * Math.log(work / low) / Math.log(mid / low);
}
export function marketCapacity(scale, q, work = 0) {
  const w = work > 0 ? scaleWeightOfWork(work) : PLANNING_SCALES[scale].w;
  const exp = scoreExpOf(scale, work);
  return ECONOMY.pool * Math.pow(w, ECONOMY.poolExp) * Math.pow(q / 100, exp);
}
let breakEvenSoldRatio = 0;
function soldRatioAtBreakEven() {
  if (breakEvenSoldRatio > 0) return breakEvenSoldRatio;
  const q = ECONOMY.breakEven;
  const conv = conversionRate(q);
  const spread = spreadRate(q);
  let attention = ECONOMY.platform;
  let sold = 0;
  for (let day = 1; day <= ECONOMY.valuationDays; day++) {
    if (1 - sold <= 1e-6) break;
    const step = salesStep(attention, sold, 1, conv, spread, day);
    attention = step.attention;
    sold += step.units;
  }
  breakEvenSoldRatio = sold;
  return sold;
}
export function unitPriceOfWork(work) {
  const w = scaleWeightOfWork(work);
  const exp = scoreExpOfWork(work);
  const wage = LABOR_PARAMETERS.wageDay * salaryFactor(ECONOMY.breakEven);
  const cost = work * (wage + rentPerDayOfWork(work));
  const market = ECONOMY.pool * Math.pow(w, ECONOMY.poolExp) * Math.pow(ECONOMY.breakEven / 100, exp);
  return Math.round(cost / (market * soldRatioAtBreakEven()) * 10) / 10;
}
export function unitPriceOf(scale, work = 0) {
  return work > 0 ? unitPriceOfWork(work) : PLANNING_SCALES[scale].price;
}
export function conversionRate(q) {
  return ECONOMY.convBase + ECONOMY.convGain * Math.pow(receptionOf(q), ECONOMY.convExp);
}
export function spreadRate(q) {
  return bound(ECONOMY.kSlope * receptionOf(q) - ECONOMY.kOffset, -1, ECONOMY.kMax);
}
export function attentionPrice(scale, cover, work = 0) {
  return unitPriceOf(scale, work) * (ECONOMY.unitBase + ECONOMY.unitSlope * Math.max(0, cover - ECONOMY.platform));
}
export function promotionCost(scale, qe, cover, demand = 1, share = 1, work = 0) {
  const paid = Math.max(0, cover - ECONOMY.platform);
  return paid * marketCapacity(scale, qe, work) * share * demand * attentionPrice(scale, cover, work) / 10000;
}
// The inverse of promotionCost: the launch cover a total spend (in 万) reaches, never past the whole market.
export function promotionReach(scale, qe, spend, demand = 1, share = 1, work = 0) {
  const k = marketCapacity(scale, qe, work) * share * demand * unitPriceOf(scale, work) / 10000;
  const b = ECONOMY.unitBase;
  const s = ECONOMY.unitSlope;
  const paid = k > 0 && spend > 0 ? (-b + Math.sqrt(b * b + 4 * s * spend / k)) / (2 * s) : 0;
  return Math.min(1, ECONOMY.platform + paid);
}
export function launchAttention(market, cover, stock = 0, extra = 0) {
  return Math.min(market, cover * market + ECONOMY.fanCarry * stock + extra);
}
export function heatOf(day) { return Math.pow(0.5, (day - 1) / ECONOMY.half); }
// One day of sales. `push` scales the day's purchase rate (a sale lifts it, a clashing launch lowers it).
export function salesStep(attention, sold, market, conv, spread, day, push = 1) {
  const units = Math.min(conv * push * attention, Math.max(0, market - sold));
  const room = Math.max(0, 1 - sold / market);
  const heat = heatOf(day);
  return {
    units,
    attention: Math.max(0, attention * (1 - ECONOMY.forget) - units + units * spread * room * heat + market * ECONOMY.natural * heat)
  };
}
// Sales over the valuation window for a launch at this relative score and coverage.
export function simulateTitle(scale, qe, cover, stock = 0, demand = 1, share = 1, work = 0) {
  const market = marketCapacity(scale, qe, work) * demand * share;
  const conv = conversionRate(qe);
  const spread = spreadRate(qe);
  let attention = launchAttention(market, cover, stock);
  let sold = 0;
  for (let day = 1; day <= ECONOMY.valuationDays; day++) {
    if (market - sold <= 1e-4) break;
    const step = salesStep(attention, sold, market, conv, spread, day);
    attention = step.attention;
    sold += step.units;
  }
  return { market, conv, spread, sold };
}
// Units sold in the first week; rivals use it too, so their charts and the player's share one model.
export function firstWeekOf(scale, q, cover, demand = 1) {
  const market = marketCapacity(scale, q) * demand;
  const conv = conversionRate(q);
  const spread = spreadRate(q);
  let attention = launchAttention(market, cover);
  let sold = 0;
  for (let day = 1; day <= 7; day++) {
    const step = salesStep(attention, sold, market, conv, spread, day);
    attention = step.attention;
    sold += step.units;
  }
  return sold;
}
