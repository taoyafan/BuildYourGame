import { batch } from './facets.js';
import { skin, tube } from './soft-mesh.js';
import { createWatcher } from './watchers.js';
export { createTorchMesh } from './torchbearer.js';
export { createIceBolt } from './frost-hunter.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

// This is the single source of truth for in-run prices, effects and player-facing copy.
export const BUILD = {
  spear: { pierceStep:1.0, pierceMax:3.0, pierceExtra:2, forkArea:1.55, instantWindow:5, instantCooldown:2.4 },
  torch_thrower:{ rangePerLevel:.20, tempoPerLevel:.28, burnDmg:.38, burnTick:.65, burnFirstTick:.35, burnTime:2.2, burnZonesMax:2, burnTickCap:3, burnTotalCap:5, blastPush:2.6, blastRadius:.75, blastTargets:2 },
  frost_hunter:{ rangePerLevel:.32, slowPerLevel:.36, freezeTime:1.4, freezeCooldown:3.2, brittle:.45, bossStun:.6, shatterBonus:1.2 },
  arbalest:{ tempoPerLevel:.16, armorPerLevel:.45, pierceHits:4, shatterDamage:2.2, shatterRadius:3.3 },
  drummer:{ tempoPerLevel:.48, auraPerLevel:.055, damage:.40, rallyDuration:3.4, rallyInterval:5 },
  collector:{ income:10, perLevel:3, loot:4, lootCap:12, interestRate:.20, interestCap:10 },
  crow_scout:{ perLevel:.26, bonusCrystal:2, cadence:4, resonance:.30, resonanceTime:4.0, diveDamage:1.8, divePush:1.4 },
  spike_barricade:{ thorn:.72, biteThorn:1.25, fracturePush:3.0, fractureStun:1.2, bitePush:1.4, biteStun:.5 },
  frost_pool:{ slipTime:.65, poison:.45, poisonInterval:.75 },
  flame_gate:{ echoDamage:1.0, chainDmg:2.0, chainRadius:3.0 },
  snare_traps:{ armorRelease:3.2, breakDamage:1.2, firstHitBonus:.50 },
  icefire:{ damage:3.0, radius:3.8, cooldown:.9 },
  spear_assist:{ cooldown:1.1, allies:2 },
  defense_resonance:{ damage:.65 },
  crystal_war:{ step:10, bonus:.10, cap:.50 },
};
const pct = value => Math.round(value * 100) + '%';
const early = (id,name,tag,cost,maxStacks,description,unit=id,tier='normal',kind='deploy') =>
  ({id,unit,icon:unit,tag,cost,maxStacks,name,tier,kind,desc:typeof description==='function'?description:()=>description});
export const SPEAR_BASICS = ['swift_throw','rapid_pierce','spear_pouch'];
const spearPurchases=owned=>SPEAR_BASICS.reduce((sum,id)=>sum+Math.max(0,Number(owned[id])||0),0);
export const ALLY_IDS = ['torch_thrower','frost_hunter','arbalest','drummer','collector','crow_scout'];
export const DEFENSE_IDS = ['spike_barricade','frost_pool','flame_gate','snare_traps'];

const UNIT_BASES = {
  spear: '主武器沿用当前标枪；在营地累计购入两次标枪基础强化（同一张升两级也算），即可随机刷出本局质变。',
  torch_thrower: '瞄准靠前敌人，投火把炸伤附近影狼。',
  frost_hunter: '优先攻击尚未减速的敌人，让附近影狼放慢。',
  arbalest: '优先狙击披甲兽与狼王，破甲并造成重伤。',
  drummer: '周期性擂鼓，提高场上同伴的攻击频率。',
  collector: '守完一夜额外带回 '+BUILD.collector.income+' 晶石。',
  crow_scout: '自动高速拾晶并额外 +'+BUILD.crow_scout.bonusCrystal+' 晶石；独立啄击，每拾 3 颗强化下一击。',
  spike_barricade: '拦住冲中路的影狼；啃障狼可将其咬断。',
  frost_pool: '减缓穿过雪道中段的敌人。',
  flame_gate: '穿门标枪被点燃，命中或落地会爆炸。',
  snare_traps: '夹住过境影狼，松开后自动复位。',
};
const BASICS = {
  torch_thrower:['炽焰投术', '大幅加快投火频率，连续轰炸狼群，并小幅扩大范围。'],
  frost_hunter:['寒霜棱刺', '扩张减速溅射范围，延长减速时间。'],
  arbalest:['重型箭匣', '提高射击频率和对披甲兽的伤害。'],
  drummer:['激昂鼓点', '擂鼓更频繁，鼓舞时同伴出手更快。'],
  collector:['加急矿车', '每级每夜多带回 '+BUILD.collector.perLevel+' 晶石。'],
  crow_scout:['疾掠鸦群', '每级多拾 1 颗晶石，并提高啄击伤害。'],
};
const VARIANTS = {
  spear:[
    ['pierce','穿星递增','满蓄贯穿数 +'+BUILD.spear.pierceExtra+'，每多命中一只伤害额外 +'+BUILD.spear.pierceStep+'；范围标枪也能贯穿。'],
    ['snipe','狙击瞬蓄','爆头命中或单矛击杀任意敌人后，'+BUILD.spear.instantWindow+' 秒内下一支矛无需蓄力。']],
  torch_thrower:[
    ['tar','焦油火海','落点留下 '+BUILD.torch_thrower.burnTime+' 秒燃烧火海，持续灼烧踏入的影狼。'],
    ['blast','震爆火把','大幅扩大爆炸范围并强力震退狼群，可打断嚎叫与啃咬。']],
  frost_hunter:[
    ['freeze','极寒冻结','每隔数秒冻结命中点附近敌人并打断嚎叫/啃咬，对狼王造成短暂僵直与额外冰伤。'],
    ['brittle','碎冰易伤','减速中的敌人额外承受 '+pct(BUILD.frost_hunter.brittle)+' 伤害。']],
  arbalest:[
    ['line','穿甲贯箭','重弩高速平射可穿透至多 '+BUILD.arbalest.pierceHits+' 名敌人。'],
    ['shatter','爆裂弩矢','重弩击破披甲兽、精英或狼王时，在附近迸出穿甲破片。']],
  drummer:[
    ['fury','战意狂潮','鼓舞期间，全队额外造成 '+pct(BUILD.drummer.damage)+' 伤害。'],
    ['volley','齐鸣号令','擂鼓时，在场输出同伴各追加 1 次攻击。']],
  collector:[
    ['mine','战地掘金','击破精英或每第 5 个敌人时掉落额外晶石，每夜最多 '+BUILD.collector.lootCap+'。'],
    ['vault','利息金库','进营地额外获得结余 '+pct(BUILD.collector.interestRate)+' 的晶石，上限 '+BUILD.collector.interestCap+'。']],
  crow_scout:[
    ['chorus','鸦羽共鸣','每拾 '+BUILD.crow_scout.cadence+' 颗晶石，全队短暂提高 '+pct(BUILD.crow_scout.resonance)+' 伤害。'],
    ['dive','俯冲收割','优先扑击残血或近身的狼，追加伤害并将其击退。']],
  spike_barricade:[
    ['thorns','灼热倒刺','拦住的敌人脱离时受伤；啃障狼每次啃咬受额外反伤。'],
    ['fracture','崩裂震退','啃障狼每次啃咬被小幅震退；拒马折断时震退全场并打断动作。']],
  frost_pool:[
    ['slip','冰面滑倒','普通敌人首次踏入霜池时会打滑停顿。'],
    ['poison','刺骨寒毒','影狼在霜池内持续受到冰伤。']],
  flame_gate:[
    ['echo','双倍炽矛','每次满蓄投矛首次穿门，额外分出一支全额伤害火矛。'],
    ['chain','连环引燃','穿门火矛首个击杀引发大范围二次爆炸，每次投矛只触发一回。']],
  snare_traps:[
    ['break','破甲重夹','捕兽夹造成伤害并暂时破掉披甲兽正面减伤。'],
    ['volatile','诱爆夹','敌人被夹期间承受的所有伤害额外 +'+pct(BUILD.snare_traps.firstHitBonus)+'。']],
};
const WEAPON_NAMES = {spear:'标枪',torch_thrower:'火把掷手',frost_hunter:'霜晶猎手',arbalest:'重弩手',drummer:'战鼓手',
  collector:'采集员',crow_scout:'拾晶鸦',spike_barricade:'拒马',frost_pool:'霜池',flame_gate:'烈焰门',snare_traps:'捕兽夹'};

export const SYNERGIES = [
  { id:'icefire', unit:'flame_gate', name:'冰火骤裂', cost:30,
    condition:'冰火单位合计 ≥ 3 件且冰、火各至少 1 件', desc:'火焰命中减速敌人时迸出强力冰火冲击波。',
    ready:has=>{
      const ice=['frost_hunter','frost_pool'].filter(has).length;
      const fire=['torch_thrower','flame_gate'].filter(has).length;
      return ice>=1 && fire>=1 && ice+fire>=3;
    } },
  { id:'spear_assist', unit:'spear', name:'标枪协击', cost:30,
    condition:'震退 + 三连齐射 + 场上至少 2 名攻击同伴', desc:'满蓄矛命中后，至多 2 名攻击同伴立即齐射追击。',
    ready:has=>has('knockback') && has('triple_volley') && ['torch_thrower','frost_hunter','arbalest','crow_scout'].filter(has).length>=2 },
  { id:'defense_resonance', unit:'spike_barricade', name:'防线共鸣', cost:30,
    condition:'场上部署至少 3 种防线', desc:'控制或灼伤期间，敌人承伤 +'+pct(BUILD.defense_resonance.damage)+'。',
    ready:has=>DEFENSE_IDS.filter(has).length>=3 },
  { id:'crystal_war', unit:'collector', name:'以富养战', cost:30,
    condition:'晶石采集员 + 拾晶鸦 + 战鼓手齐聚', desc:'每留 '+BUILD.crystal_war.step+' 晶石提高全队 '+pct(BUILD.crystal_war.bonus)+' 伤害，上限 '+pct(BUILD.crystal_war.cap)+'。',
    ready:has=>has('collector') && has('crow_scout') && has('drummer') },
];
export const availableSynergies = deployed => SYNERGIES.filter(card=>card.ready(id=>deployed.has(id)));
const basicIcons={swift_throw:'swift_throw',rapid_pierce:'rapid_pierce',spear_pouch:'spear_pouch',
  torch_thrower_training:'torch_haste'};
const basic = (id,name,unit,cost,levels,description) => ({
  ...early(id,name,'基础强化',cost,levels,description,unit,'normal','basic'),icon:basicIcons[id]||unit,
});
export const UPGRADE_CARDS = [
  basic('swift_throw','疾风连掷','spear',10,1,'缩短每次取矛间隔，便于短按快投。'),
  basic('rapid_pierce','极速蓄力','spear',10,1,'缩短蓄满时间，满蓄矛可贯穿 4 只狼。'),
  basic('spear_pouch','矛袋','spear',10,2,'容量 +1，回矛更快，并立即补充一支。'),
  ...ALLY_IDS.map(id=>early(id,id==='collector'?'晶石采集员':WEAPON_NAMES[id],'同伴',20,1,UNIT_BASES[id])),
  ...DEFENSE_IDS.map(id=>early(id,id==='spike_barricade'?'尖刺拒马':id==='flame_gate'?'附魔烈焰门':WEAPON_NAMES[id],'防线',20,1,UNIT_BASES[id])),
  early('knockback','震退','强化蓝图',20,1,'满蓄命中可震退附近狼群并打断特殊动作。'),
  early('triple_volley','三连齐射','强化蓝图',20,1,'满蓄时多投两支伴随标枪，只消耗一支矛。'),
  ...Object.entries(BASICS).map(([unit,[name,desc]])=>basic(unit+'_training',name,unit,10,2,desc)),
  ...Object.entries(VARIANTS).map(([unit,choices])=>({
    ...early(unit+'_evolution','进阶 · '+WEAPON_NAMES[unit],'二选一',30,1,
      choices.map(choice=>choice[1]).join(' / '),unit,'evolution','evolution'),
    choices:choices.map(([id,name,desc])=>({id,name,desc})),
  })),
  ...SYNERGIES.map(c=>({...early(c.id,c.name,'联动',c.cost,1,c.desc,c.unit,'synergy','synergy'),ready:c.ready})),
  early('sharp_spear','锋锐磨矛','余量强化',30,9,'标枪直击伤害 +1，爆炸伤害 +0.5。','sharp_spear','normal','fallback'),
  early('war_rally','全军鼓舞','余量强化',30,9,'同伴攻击频率提高 10%。','war_rally','normal','fallback'),
];
export const CAMP_CARDS = new Map(UPGRADE_CARDS.map(card=>[card.id,card]));
export function buildCharge(unit, owned) {
  const count=unit==='spear'?spearPurchases(owned):Number(owned[unit+'_training'])||0;
  return Math.max(0,Math.min(2,count));
}
export function getBuildInfo(id) {
  const unit = ['spear','blast','lance'].includes(id) ? 'spear' : id;
  if (!VARIANTS[unit]) return null;
  return { core:UNIT_BASES[unit], basic:unit==='spear'
    ? SPEAR_BASICS.map(key=>CAMP_CARDS.get(key)) : CAMP_CARDS.has(unit+'_training')?[CAMP_CARDS.get(unit+'_training')]:[],
    evolution:CAMP_CARDS.get(unit+'_evolution') };
}
export function campCandidates({owned, choices, party, plans, allowAdvanced, allowEvolutionGate = true, allowEvolution = ()=>true, late = false}) {
  const has = id => Boolean(owned[id]);
  const carried = new Set([...party,...plans]);
  const eligible = card => {
    if ((owned[card.id] || 0)>=card.maxStacks) return false;
    if (card.kind==='deploy') return carried.has(card.id);
    if (card.kind==='basic') return card.unit==='spear' || (has(card.unit) && (allowEvolutionGate || card.unit==='torch_thrower'));
    if (card.kind==='evolution') {
      if (!allowEvolutionGate || choices[card.unit] || !allowEvolution(card.unit)) return false;
      return card.unit==='spear' ? spearPurchases(owned)>=2 :
        has(card.unit) && (DEFENSE_IDS.includes(card.unit) || owned[card.unit+'_training']>=2);
    }
    if (!allowAdvanced) return false;
    return card.kind==='synergy' && card.ready(has);
  };
  const cards=UPGRADE_CARDS.filter(eligible);
  if (allowAdvanced && (!cards.length || late)) {
    cards.push(...UPGRADE_CARDS.filter(card=>card.kind==='fallback' && eligibleFallback(card,owned,has)));
  }
  return cards;
}
function eligibleFallback(card,owned,has) {
  return (owned[card.id]||0)<card.maxStacks && (card.id==='sharp_spear' || ALLY_IDS.some(has));
}
export function rollCampCards(cards, {count=3, firstVisits=false, previous=[], pinned=[], owned={}, rng=Math.random}={}) {
  const ids = new Set(cards.map(card=>card.id));
  const selection = [...new Set(pinned)].filter(id=>ids.has(id)).slice(0,count);
  const oldPage=new Set(previous);
  const isSynergy=card=>card.kind==='synergy';
  const starter=card=>ALLY_IDS.includes(card.id)||DEFENSE_IDS.includes(card.id);
  const spearInvested=spearPurchases(owned);
  const weight = card => {
    if(card.kind==='evolution') return DEFENSE_IDS.includes(card.unit)?1.6:2.6;
    if(card.kind==='synergy') return 1.0;
    if(card.kind==='basic'){
      if(card.unit==='spear') return spearInvested===1?7.5:6.5;
      return owned[card.id]?7.8:6.5;
    }
    return card.kind==='fallback'?.55:starter(card)&&firstVisits?4.6:3.6;
  };
  const take = group => {
    if(!group.length) return false;
    let cursor=rng()*group.reduce((total,card)=>total+weight(card),0);
    for(const card of group) {
      cursor-=weight(card);
      if(cursor<0){selection.push(card.id);return true;}
    }
    selection.push(group[group.length-1].id);
    return true;
  };
  // Early deployments have extra weight, but only tutorial-specific lessons and held cards are pinned.
  const free=()=>cards.filter(card=>!selection.includes(card.id));
  while(selection.length<count){
    const someSynergy=selection.some(id=>CAMP_CARDS.get(id)?.kind==='synergy');
    const allowed=free().filter(card=>!someSynergy||!isSynergy(card));
    const fresh=allowed.filter(card=>!oldPage.has(card.id));
    // A paid refresh tries the fresh unlocked pool first without guaranteeing any specific item.
    // If that pool is exhausted, ordinary cards may repeat; no second new synergy is added.
    if(!take(fresh.length?fresh:allowed)) break;
  }
  return selection;
}

/**
 * 1. 可见同伴：哨台左侧的 Low-Poly 霜晶猎手
 */
export function createFrostHunterVisual() {
  return createWatcher('frost_hunter');
}

export function createTorchThrowerVisual() {
  return createWatcher('torch_thrower');
}

export function createSupportAlly(id) {
  return createWatcher(id);
}

/**
 * 重弩射出的冰晶短矢（+Z 朝前）
 */
const frostShaftMat = new THREE.MeshStandardMaterial({
  color: 0x62b7e8,
  emissive: 0x2a88cc,
  emissiveIntensity: 0.9,
  roughness: 0.3,
  flatShading: true,
});
const frostTipMat = new THREE.MeshStandardMaterial({
  color: 0xcbf6ff,
  emissive: 0x6be8ff,
  emissiveIntensity: 2.2,
  roughness: 0.15,
  flatShading: true,
});

export function createFrostSpearMesh() {
  const g = new THREE.Group();
  const shaftGeo = new THREE.CylinderGeometry(0.02, 0.024, 1.15, 5);
  shaftGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(shaftGeo, frostShaftMat));

  const tipGeo = new THREE.ConeGeometry(0.055, 0.34, 4);
  tipGeo.rotateX(Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, frostTipMat);
  tip.position.z = 0.72;
  g.add(tip);
  return g;
}

/**
 * 2. 物理联动塔防：雪道中段的「附魔烈焰门」
 * 标枪穿过门框即点燃变成烈焰矛
 */
export const FLAME_GATE_CONFIG = {
  z: -15.0,       // 离玩家约 21.2 米，在捕兽夹（z=-11.5）后方 3.5 米，确保「门比夹子远」
  halfWidth: 4.0, // 门洞总宽 8 米（原 6.3 米）
  height: 10.5,   // 抬满准星 45° 时矛在门处高约 9.2 米，门高必须盖住才穿得过
};

function stoneMaterial() {
  return new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
}

export function createFrostPoolVisual() {
  const root=new THREE.Group();
  root.position.set(0,.082,-12);
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.66,depthWrite:false,toneMapped:false});
  const {face,finish}=batch(root,mat);
  const point=(i,r)=>[3.5*r*Math.cos(i*Math.PI/10),0,3.1*r*Math.sin(i*Math.PI/10)];
  for(let i=0;i<20;i++){
    const a=point(i,.944),b=point(i+1,.944);
    const inner=point(i,.43+.11*Math.cos(i*2));
    const next=point(i+1,.43+.11*Math.cos((i+1)*2));
    face(i%2 ? 0x439ac9 : 0x60bcd4,[0,0,0],inner,next);
    face([0x89d8fc,0x6eb6ec,0x86d8e8][i%3],inner,a,b,next);
    face(i%2 ? 0xdbffff : 0x93eaff,a,point(i,1),point(i+1,1),b);
    if(i%3===0) face(0xecffff,a,point(i+.26,.943),inner);
  }
  const sheet=finish();
  sheet.castShadow=sheet.receiveShadow=false;
  return root;
}

export function createFlameGateVisual() {
  const root = new THREE.Group();
  root.position.set(0, 0, FLAME_GATE_CONFIG.z);

  const {height:h, halfWidth:w}=FLAME_GATE_CONFIG;
  const basalt=0x383649, copper=0xc47742, ember=0xff8d2b, snow=0xc8dded;
  const stone=stoneMaterial();
  const {box,face,finish}=batch(root,stone);
  const fire=batch(root,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:THREE.DoubleSide}));
  // Light sits along the edges so the central lane keeps its contrast.
  for(const s of [-1,1]){
    const x=s*w;
    box(basalt,x,0,0,.66,h,.72,0,.73);
    box(0x56475a,x,0,0,1.05,1.53,1,0,.8);
    box(copper,x,1.48,0,.95,.13,.92);
    fire.box(ember,x-s*.18,1.61,.37,.058,h-2.36,.03);
    for (const y of [2.4,h-2.15,h-.58]){
      box(copper,x,y,0,.84,.29,.85);
      fire.box(ember,x,y+.12,0,.87,.075,.88);
    }
    face(copper,[x,h-2.3,.32],[x-s*1.9,h,.32],[x-s*1.3,h,.32],[x,h-1.42,.32]);
    box(basalt,x,h-.26,0,1.37,.63,1.2,0,.74);
    box(copper,x,h+.36,0,1.15,.12,1.08);
    fire.round(0xff6d23,x,h+.48,0,.38,1.06,.34,.025,6,s*.13);
    fire.round(0xffe792,x,h+.48,.19,.192,.74,.2,.025,6,-s*.08);
    fire.round(ember,x+s*.27,h+.48,0,.15,.59,.17,.01,6,s*.12);
  }
  box(basalt,0,h-.35,0,w*2,.51,.71);
  fire.box(ember,0,h-.35,.37,w*2-.56,.068,.06);
  box(snow,0,h+.16,0,w*2,.13,.79);
  for(const [size,z,color] of [[.86,.48,copper],[.67,.49,basalt],[.42,.5,ember]]){
    face(color,[-size,h,z],[0,h+size*1.3,z],[size,h,z],[0,h-size*1.3,z]);
  }
  fire.face(0xff9d22,[0,h+.42,.53],[.31,h,.53],[0,h-.42,.53],[-.31,h,.53]);
  fire.face(0xffedac,[0,h+.22,.54],[.15,h,.54],[0,h-.22,.54],[-.15,h,.54]);
  fire.finish().castShadow=false;
  finish();
  const veil=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    uniforms:{time:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float time;
      void main(){
        float d=min(min(v.x,1.-v.x),1.-v.y);
        float wave=sin(v.y*29.-time*3.+v.x*7.)*.12;
        float light=.012+(.45+wave)*pow(1.-d,19.);
        gl_FragColor=vec4(1.,.32,.035,light);
      }`,
  });
  const curtain=new THREE.Mesh(new THREE.PlaneGeometry(2*w-.47,h-.26),veil);
  curtain.position.y=(h-.26)/2;
  root.add(curtain);
  const gateLight=new THREE.PointLight(0xff7722,4.6,16,1.5);
  gateLight.position.set(0,h*.65,.6);
  root.add(gateLight);
  function update(elapsed) {
    gateLight.intensity=4.2+Math.sin(elapsed*8)*.56;
    veil.uniforms.time.value=elapsed;
  }
  return {root,update};
}

/**
 * 3. 防线控场：雪道前方的「尖刺木拒马」
 */
export const BARRICADE_CONFIG = {
  z: -7.2,
  holdDuration: 3.1,
};

// 削尖的粗木桩捆在横梁上，两端用人字架撑住；分左右两半，被啃时从正中折断
const STAKES = [[0.39, 1.2], [1.11, 1.0], [1.83, 1.26]];
export function createSpikeBarricadeVisual() {
  const root = new THREE.Group();
  root.position.set(0, 0, BARRICADE_CONFIG.z);
  const bark = [0xa4512e, 0x8b4326], cut = [0xffcf98, 0xf0b078, 0xffdcb0], rope = 0x57343a, snow = 0xe4eeff, shade = 0xb9cdf2;
  const beam = 0.56;

  const heat = [];
  const halves = [-1, 1].map((s) => {
    const half = new THREE.Group();
    half.rotation.order = 'YXZ';
    half.position.set(0, beam, 0);
    root.add(half);
    const { face, loft, finish } = batch(half, stoneMaterial(), new Map([[snow, 1.5], [shade, 1.3], ...cut.map((tone) => [tone, 1.8]), [0xb05c30, 1.3], [0x97492a, 1.3]]));
    const pole = (tones, points, n) => skin(face, tube(points, n), (a, b) => tones[(a + b) % tones.length]);
    const drift = (x, y, z, w, d, t) => {
      const base = [[-0.5, -0.3], [-0.28, -0.5], [0.3, -0.5], [0.5, -0.26], [0.5, 0.3], [0.26, 0.5], [-0.3, 0.5], [-0.5, 0.28]].map(([a, b]) => [a * w, b * d]);
      loft(shade, base, [[y - 0.03, 0.95, x, z], [y + t * 0.4, 1.04, x, z]]);
      loft(snow, base, [[y + t * 0.4, 1.04, x, z], [y + t * 0.8, 0.78, x, z], [y + t, 0.4, x + 0.02 * s, z]]);
    };
    pole([0xb05c30, 0x97492a], [[0, 0, 0, 0.115], [s * 2.2, 0, 0, 0.115]], 6);
    pole(cut, [[s * 2.2, 0, 0, 0.112], [s * 2.21, 0, 0, 0.004]], 6);
    for (const z of [-1, 1]) pole([0xb05c30, 0x97492a], [[s * 2.02, 0.12, z * 0.03, 0.095], [s * 2.2, -beam, z * 0.4, 0.12]], 5);
    drift(s * 2.06, 0.1, 0, 0.44, 0.38, 0.17);
    for (const [k, [x, top]] of STAKES.entries()) {
      const y = top - beam, r = 0.155;
      pole(bark, [[s * x, 0.06 - beam, -0.02, r * 0.8], [s * x, y - 0.38, -0.02, r]], 7);
      pole(cut, [[s * x, y - 0.38, -0.02, r * 1.04], [s * x, y - 0.33, -0.02, r * 1.1], [s * x, y, -0.02, 0.008]], 7);
      if (k !== 1) for (const d of [-1, 1]) {
        // 交叉的麻绳
        const at = (a, b) => [s * x + a, b, 0];
        for (const z of [-1, 1]) {
          const lift = z * (r + 0.03);
          const [a, b, c, e] = [at(-0.19, -d * 0.13), at(-0.19, -d * 0.03), at(0.19, d * 0.13), at(0.19, d * 0.03)];
          face(rope, [a[0], a[1], lift], [b[0], b[1], lift], [c[0], c[1], lift], [e[0], e[1], lift]);
        }
      }
    }
    for (const [x, w] of [[0.75, 0.42], [1.47, 0.4]]) drift(s * x, 0.1, 0, w, 0.27, 0.1);
    finish();
    const paint = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const embers = batch(half, paint);
    for (const [x, top] of STAKES) {
      const y = top - beam;
      skin(embers.face, tube([[s * x, y - 0.34, -0.02, 0.19], [s * x, y - 0.16, -0.02, 0.12], [s * x, y + 0.12, -0.02, 0.01]], 7), (a) => a ? 0xff5b26 : 0xffb057);
    }
    const hot = embers.finish(); hot.visible = false; hot.castShadow = false; heat.push(hot);
    return half;
  });
  const [leftHalf, rightHalf] = halves;

  // 碎木屑：每次被啃飞出几片，彻底断裂时整座炸开
  const chipShape = batch(new THREE.Group());
  chipShape.loft(0x9a4d2b, [[-0.5, -0.5], [0.5, -0.35], [0.5, 0.5], [-0.5, 0.4]], [[-0.5, 0.55], [0.28, 1], [0.5, 0.2, 0.3]]);
  const chips = new THREE.InstancedMesh(chipShape.finish().geometry, stoneMaterial(), 30);
  chips.frustumCulled = false; chips.castShadow = true; chips.count = 0;
  root.add(chips);
  const flying = [], pose = new THREE.Object3D(), tone = new THREE.Color();
  function splinter(count, spread) {
    for (let i = 0; i < count && flying.length < 30; i++) {
      const x = (Math.random() - 0.5) * spread, long = 0.16 + Math.random() * 0.36;
      chips.setColorAt(flying.length, tone.setHex(i % 4 ? 0xffffff : 0xffe0b0).multiplyScalar(i % 4 ? 1 : 2.2));
      flying.push({ at: new THREE.Vector3(x, 0.35 + Math.random() * 0.6, 0), speed: new THREE.Vector3(x * 0.8 + (Math.random() - 0.5) * 2, 2 + Math.random() * 3.2, 1 + Math.random() * 3),
        turn: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), size: [0.06 + Math.random() * 0.07, long, 0.05 + Math.random() * 0.05], age: 0 });
    }
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
  }

  let rattle = 0;
  function triggerRattle() {
    rattle = 1.0;
  }

  function update(dt) {
    if (rattle > 0) {
      rattle = Math.max(0, rattle - dt * 5.0);
      root.position.z = BARRICADE_CONFIG.z + Math.sin(rattle * 35) * 0.08 * rattle;
    } else {
      root.position.z = BARRICADE_CONFIG.z;
    }
    if (!flying.length) return;
    for (const [i, chip] of flying.entries()) {
      chip.age += dt;
      if (chip.at.y > 0.04 || chip.speed.y > 0) {
        chip.speed.y -= 13 * dt;
        chip.at.addScaledVector(chip.speed, dt);
        chip.at.y = Math.max(0.04, chip.at.y);
        pose.rotation.set(chip.turn.x * (1 + chip.age * 2), chip.turn.y, chip.turn.z * (1 + chip.age * 2));
        chip.rest = pose.rotation.clone();
      }
      pose.position.copy(chip.at);
      pose.rotation.copy(chip.rest);
      pose.scale.fromArray(chip.size).multiplyScalar(Math.max(0.001, 1 - Math.max(0, chip.age - 1.4) * 2));
      pose.updateMatrix();
      chips.setMatrixAt(i, pose.matrix);
    }
    chips.count = flying.length;
    chips.instanceMatrix.needsUpdate = true;
    if (flying.every((chip) => chip.age > 1.9)) { flying.length = 0; chips.count = 0; }
  }

  const crack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.27, 0.27), new THREE.MeshBasicMaterial({ color: 0x1b1416 }));
  crack.position.set(0, beam, 0);
  crack.visible = false;
  root.add(crack);
  let bites = 0;
  function bite() {
    bites++;
    triggerRattle();
    crack.visible = true;
    if (bites === 1) {
      // 第 1 次被啃：正中折断，左半整段向前放倒平躺在雪地上
      leftHalf.rotation.set(Math.PI / 2 - 0.08, 0.12, 0);
      leftHalf.position.set(-0.18, 0.26, 0.48);
      splinter(7, 0.9);
    }
    if (bites === 2) {
      // 第 2 次被啃：右半整段也放倒平躺在雪地上
      rightHalf.rotation.set(Math.PI / 2 - 0.08, -0.12, 0);
      rightHalf.position.set(0.18, 0.26, 0.48);
      crack.visible = false;
      splinter(8, 1.4);
    }
    if (bites >= 3) {
      leftHalf.visible = rightHalf.visible = crack.visible = false;
      flying.length = 0;
      splinter(30, 4.2);
    }
    return bites;
  }
  return { root, triggerRattle, update, bite,
    setThornHeat(active,t){
      for(const part of heat){part.visible=active; if(active) part.material.opacity=.44+.18*Math.sin(t*4);}
    },
    get bites(){return bites;} };
}

/**
 * 3b. 防线控场：雪道中段的 3 个「捕兽夹」，夹住踩中的影狼
 */
export const SNARE_CONFIG = {
  z: -11.5,
  xs: [-3.2, -1.6, 0, 1.6, 3.2],
  radius: 0.85,
  holdDuration: 2.5,
  rearm: 3.5,
  baseDamage: 1.0,
};

export function createSnareTrapsVisual() {
  const root = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x5d6673, metalness: 0.6, roughness: 0.45, flatShading: true });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xc9d2dc, metalness: 0.5, roughness: 0.35, flatShading: true });

  const traps = SNARE_CONFIG.xs.map((x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, SNARE_CONFIG.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 5, 14), ironMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    const jaws = new THREE.Group();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 4), toothMat);
      tooth.position.set(Math.cos(a) * 0.38, 0.08, Math.sin(a) * 0.38);
      jaws.add(tooth);
    }
    g.add(jaws);
    root.add(g);
    return { g, jaws, ready: true, cooldown: 0, snap: 0 };
  });

  // 返回能夹住该位置的已张开夹子；夹中后进入冷却
  function tryTrigger(x) {
    for (const t of traps) {
      if (t.ready && Math.abs(t.g.position.x - x) <= SNARE_CONFIG.radius) {
        t.ready = false;
        t.cooldown = SNARE_CONFIG.rearm;
        t.snap = 1;
        return true;
      }
    }
    return false;
  }

  function update(dt, rearmRate = 1) {
    for (const t of traps) {
      if (!t.ready) {
        t.cooldown -= dt * rearmRate;
        if (t.cooldown <= 0) t.ready = true;
      }
      if (t.snap > 0) t.snap = Math.max(0, t.snap - dt * 3);
      t.jaws.scale.setScalar(t.ready ? 1 : 0.55);
      t.g.position.y = 0.04 + t.snap * 0.12;
    }
  }

  return { root, tryTrigger, update };
}

/**
 * 4. 烈焰矛落地/命中时爆开的 3D 火焰冲击环
 */
export function createFlameShockwave(scene, pos, radius = 3.8, color = 0xff7b29) {
  const geo = new THREE.RingGeometry(color===0xff7b29 ? .25 : .53, .58, 40);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(pos.x, Math.max(0.14, pos.y * 0.35), pos.z);
  scene.add(mesh);

  let life = 0.42;
  const maxLife = 0.42;
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(mesh);
    geo.dispose();
    mat.dispose();
  }

  function update(dt) {
    if (disposed) return false;
    life -= dt;
    if (life <= 0) {
      dispose();
      return false;
    }
    const p = 1 - life / maxLife;
    const sc = 0.6 + p * (radius / 0.55);
    mesh.scale.setScalar(sc);
    mat.opacity = (1 - p) * 0.88;
    return true;
  }

  return { update, dispose };
}
