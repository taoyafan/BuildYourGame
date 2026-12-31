import * as core from './Studio';

// One formatter for every figure in the UI; the rule lives in core so log text matches the cards.
export const money = core.moneyText;
export const number = (value: number) => Math.round(value).toLocaleString('zh-CN');
export const price = (value: number) => (value * 10000).toFixed(0) + ' 元/份';
export function salesHistory(book: any) {
  const weekly: number[] = Array.isArray(book.weekly) && book.weekly.length ? book.weekly.map((value: number) => Number.isFinite(value) ? Math.max(0, value) : 0) : [0];
  let total = 0;
  const cumulative = weekly.map(value => { total = Number((total + value).toFixed(2)); return total; });
  return { weekly, cumulative, cost: Math.max(0, Number(book.invested) || 0) };
}
// Spent this month: purchases already paid plus wages and rent accrued until month-end settlement.
export const monthSpent = (state: any) => state.ledger.expense + state.accrued;

const dimensionName = (key: string) => core.DIMENSIONS.find(item => item.key === key)?.name || key;

export function guideOn(state: any) {
  const seen = state.tutorial.seen;
  const first = state.catalog[0];
  const needMarket = !!(first?.leanDetail || []).length;
  const needPromo = !!first?.promo;
  const reviewDone = !!(seen.review && seen.bookStats && seen.bookDiagnosis && seen.bookReasons && (!needMarket || seen.bookMarket) && (!needPromo || seen.bookPromo));
  return !!state.company && !state.tutorial.skipped && (state.catalog.length === 0 || (state.catalog.length === 1 && !reviewDone));
}

export function menuLock(state: any, menu: string) {
  // The market is about a build that exists. Opening it at day one let a player walk into an empty
  // page before the prototype was even done.
  const shown = core.projectOpen(state).some((project: any) => project.checkpoints.demo) || state.catalog.length > 0;
  if (menu === 'market' && !shown) return '任一项目 体验版完成后开放';
  return '';
}

export function bestChannel(state: any) {
  return ['headhunt', 'web', 'friends'].find(channel => core.channelOpen(state, channel));
}

// The main screen can look at any running title, so the bottom card speaks only for the one on
// screen. Global alerts (a pending event, a full office) stay global; every project-specific line
// resolves against `shown` rather than the first title in the list.
export function advice(state: any, projectId?: string) {
  const shown = projectId ? state.projects.find((item: any) => item.id === projectId) || null : null;
  const project = shown || core.liveProjects(state)[0] || core.projectOpen(state)[0] || null;
  if (state.over) return { title: '公司没能支付月底开支', text: '点这里到「公司」页底部，加载别的存档或重新创业。', menu: 'finance' };
  if (state.event) return { title: state.event.title, text: '需要你做个决定，时间已暂停。', menu: 'event' };
  if (project?.job) {
    const missing = core.jobMissing(state, project);
    if (project.progress >= 100 && missing.length) return { title: '委托的质量还不够', text: missing.map((item: any) => dimensionName(item.key) + ' ' + item.have + ' / ' + item.need).join('、') + '。换更擅长的人接着做，或者放弃这份委托。', menu: 'assign', id: project.id };
    return { title: '完成委托', text: '做完' + core.MODULES[project.job.module].name + '可得 ' + money(project.job.pay) + '，模块留给你。完成度 ' + project.progress.toFixed(0) + '%。', menu: 'project', id: project.id };
  }
  if (project?.kind === 'module' && !state.staff.some((person: any) => core.personWorks(state, project, person).length)) return { title: project.name + '还没有人做', text: '点这里安排人手；一个人同一时间只做一个项目。', menu: 'assign', id: project.id };
  const worker = state.staff[0];
  if (!worker) return { title: '招一位同事', text: '先从熟人推荐里招一位同事，一起把第一款游戏做出来。', menu: 'recruit', id: weakestRole(state) + ':' + bestChannel(state) };
  // `chosenWorks` only reads explicit assignments and is empty for someone on their default home
  // work, yet production uses `personWorks`. Counting explicit assignments alone said "nobody is
  // fixing the bugs" while the whole crew was busy. Use the same rule the day simulation uses.
  const staffed = (item: any) => !!item && state.staff.some((person: any) => core.personWorks(state, item, person).length);
  if (project?.patch && !staffed(project)) return { title: '《' + project.name + '》的补丁还没有人做', text: '需要安排人手，做完自动上线。', menu: 'assign', id: project.id };
  // Known defects are repaired by whoever still works on this title: once a person's own items are
  // finished, their hours go to repairs. Only a completely unstaffed title leaves them open.
  if (project && !project.released && defectsByDimension(project) && !staffed(project)) return { title: '《' + project.name + '》的缺陷没人修', text: '待修：' + defectsByDimension(project) + '。给它留一个人，做完自己的部分就会去修。', menu: 'assign', id: project.id };
  // A finished, clean build has exactly one thing left to do. Give it priority over optional advice
  // (playtest, promotion, a bigger office) and land the player on the release button itself.
  if (project && !project.released && project.kind === 'game' && project.progress >= 100 && !defectsByDimension(project)) {
    return { title: '发售《' + project.name + '》', text: '内容做满、缺陷修完。点这里到项目页最下方正式发售。', menu: 'project', id: project.id, bottom: true, emphasis: true };
  }
  const bigger = state.office >= 1 ? core.OFFICES[state.office + 1] : null;
  if (bigger && state.staff.length >= core.seats(state) && state.cash >= bigger.cost + core.monthlyCost(state) * 2) return { title: '工位坐满了：可以考虑搬到更大的办公室', text: bigger.name + ' ' + bigger.seats + ' 个工位，搬家 ' + money(bigger.cost) + '，月租 ' + money(bigger.rent) + '。点这里去「公司」看看。', menu: 'finance' };
  // A shipped title has no six-dimension pipeline left; only its patch is actionable.
  if (project?.released) {
    if (!project.patch) return { title: '《' + project.name + '》已发售', text: '看看成绩单，或者再开一部新作品。', menu: 'project', id: project.id };
    const patch = core.patchForecast(state, project);
    const left = patch ? Number(patch.left) : NaN;
    const days = patch ? patch.days : null;
    const text = !Number.isFinite(left) ? '点开可看补丁进度与人手。' : days === null ? '还没有人做这个补丁，安排人手后才会开始修。' : days === 0 ? '即将上线。' : `现有 ${state.staff.length} 人，约 ${days} 天上线。`;
    return { title: '推进《' + project.name + '》补丁', text, menu: 'project', id: project.id };
  }
  if (!project) {
    if (state.office === 0 && core.moveCost(state) !== null) return { title: '搬进' + core.OFFICES[1].name, text: '委托已完成，去「公司」租下第一间工作室，就能招人做自己的游戏。', menu: 'finance' };
    if (!state.catalog.length) return { title: '为第一款游戏立项', text: '首作是练习，建议选小型作品。', menu: 'new-project' };
    return { title: '为下一款作品立项', text: '参考上一作复盘，先补最被在意的短板。', menu: 'new-project' };
  }
  if (!staffed(project) && !state.staff.some((person: any) => person.role === 'code' || person.role === 'design' || person.role === 'art')) {
    return { title: '还没有人做《' + project.name + '》', text: '在「项目」里给同事分配要做的工作。', menu: 'project', id: project.id };
  }
  const pipeline = core.dimensionPipeline(state, project);
  // Testing can be skipped on purpose, but an unstaffed test is still called out like any other row.
  const idle = pipeline.rows.filter((row: any) => row.days === null && row.remaining > 0);
  if (idle.length) return { title: '《' + project.name + '》有评分项没人做', text: `${idle.map((row: any) => core.DIMENSIONS.find(d => d.key === row.key)?.name).join('、')}还没有人负责。`, menu: 'project', id: project.id };
  if (state.staff.some((person: any) => person.stressTags.length)) return { title: '有人状态不对', text: '负面标签正在拉低产出，团建能清掉它们，但要全队停工。', menu: 'team' };
  if (project.kind === 'game' && project.progress >= 55 && !project.test && core.playtestOffer(state, project).available) return { title: '《' + project.name + '》招募玩家试玩体验版', text: '试玩能发现缺陷，看看玩家买不买账。', menu: 'testing', id: project.id };
  if (pipeline.bottlenecks.length) {
    const names = pipeline.bottlenecks.map((key: string) => core.bottleneckName(key));
    const days = Math.max(...pipeline.bottlenecks.map((key: string) => pipeline.rows.find((row: any) => row.key === key)?.days || 0));
    return { title: '推进《' + project.name + '》', text: `最慢的是${names.join('、')}，约 ${days} 天。`, menu: 'project', id: project.id };
  }
  return { title: '推进《' + project.name + '》', text: '各项预期还要几天做完，点开可调整分工。', menu: 'project', id: project.id };
}

function recruitMenu(state: any, id: string) {
  // 没有指定岗位或渠道时不报错：退回第一个已开放的组合，界面上仍有可点的入口。
  const openRole = Object.keys(core.ROLES).find((key: string) => core.roleOpen(state, key)) || 'code';
  const openChannel = bestChannel(state) || 'friends';
  let [role, channel] = String(id || openRole + ':' + openChannel).split(':');
  // Old links and stale routes may point at a job or channel that is still locked. Fall back to an
  // open combination instead of rendering a dead page.
  if (!core.ROLES[role] || !core.roleOpen(state, role)) role = openRole;
  if (!core.CHANNELS[channel] || !core.channelOpen(state, channel)) channel = openChannel;
  const pool = state.candidates[role + ':' + channel];
  const fee = core.recruitFee(state, channel);
  const roles = Object.keys(core.ROLES).filter((key: string) => core.roleOpen(state, key));
  const channels = Object.keys(core.CHANNELS);
  const blocks: any[] = [
    { type: 'tabs', anchor: 'recruit-roles', items: roles.map(key => ({ text: core.ROLES[key].name, route: { menu: 'recruit', id: key + ':' + channel }, active: key === role, anchor: 'recruit-role-' + key })) },
    { type: 'text', text: core.ROLES[role].task, muted: true },
    { type: 'tabs', anchor: 'recruit-channels', items: channels.map(key => ({ text: core.CHANNELS[key].name + (core.channelOpen(state, key) ? '' : ' · 待解锁'), route: { menu: 'recruit', id: role + ':' + key }, active: key === channel, locked: !core.channelOpen(state, key) })) },
    // Channels differ in who answers and in what they ask for, so each one gets its own line with
    // the wage band it actually pays instead of one shared note under the whole page.
    { type: 'text', text: core.CHANNELS[channel].text, muted: true }
  ];
  if ((state.notices.layout || 0) > 0) blocks.push({ type: 'note', icon: 'Users', text: '近期裁员影响了公司的招聘吸引力，招聘费用已上浮。' });
  const lockedRoles = Object.keys(core.ROLES).filter((key: string) => !core.roleOpen(state, key));
  const lockedChannels = Object.keys(core.CHANNELS).filter((key: string) => !core.channelOpen(state, key));
  const locks = [...(lockedRoles.length ? [lockedRoles.map((key: string) => core.ROLES[key].name).join('、') + '岗位在首作发售后开放。'] : []), ...lockedChannels.map((key: string) => core.CHANNELS[key].name + core.CHANNELS[key].lock + '。')];
  if (locks.length) blocks.push({ type: 'text', text: locks.join(''), muted: true });
  if (pool) blocks.push({ type: 'candidates', people: pool.people });
  const fresh = !pool || pool.batch !== Math.floor((state.day - 1) / 14);
  if (fresh) blocks.push({ type: 'buttons', items: [{ text: (pool ? '查看新一批简历' : '发布招聘') + ' · ' + money(fee), action: 'recruit', data: { role, channel }, disabled: state.cash < fee, anchor: 'recruit' }] });
  blocks.push({ type: 'text', text: '工位 ' + state.staff.length + ' / ' + core.seats(state) + (pool ? ' · 名单保持一阵' : ''), muted: true });
  return { title: '招聘' + core.ROLES[role].name, blocks };
}

export function menu(state: any, route: any, slots: any[] = [], onlineRankings = false, canShare = false, canClub = false) {
  if (!route) return null;
  switch (route.menu) {
    case 'setup': return { title: '成立工作室', blocks: [] };
    case 'slots': return slotsMenu(slots);
    case 'new-slot-confirm': return newSlotConfirmMenu(slots);
    case 'slot': return slotMenu(slots, route.id);
    case 'slot-delete': return slotDeleteMenu(slots, route.id);
    case 'new-project': return { title: '立项', blocks: [] };
    case 'project': return projectMenu(state, route.id);
    case 'content': return contentMenu(state, route.id);
    case 'launch-confirm': return launchConfirmMenu(state, route.id);
    case 'abandon': return abandonMenu(state, route.id);
    case 'dimension': return dimensionMenu(state, route.id, route.dim);
    case 'assign': return assignMenu(state, route.id);
    case 'testing': return testingMenu(state, route.id);
    case 'library': return libraryMenu(state, route.id);
    case 'module': return moduleMenu(state, route.id);
    case 'market': return marketMenu(state, route.id);
    case 'exhibition-confirm': return exhibitionConfirmMenu(state, route.id, route.dim);
    case 'book': return bookMenu(state, route.id);
    case 'rankings':
    case 'industry': return industryMenu(state, route.id);
    case 'rival': return rivalMenu(state, route.id);
    case 'exhibitions': return exhibitionsMenu(state);
    case 'team': return teamMenu(state, route.id);
    case 'recruit': return recruitMenu(state, route.id);
    case 'candidate': return candidateMenu(state, route.id);
    case 'person': return personMenu(state, route.id);
    case 'dismiss': return dismissMenu(state, route.id);
    case 'patch': return patchMenu(state, route.id);
    case 'jobs': return jobsMenu(state);
    case 'job': return jobDetailMenu(state, route.id);
    case 'rating': return ratingMenu(state);
    case 'archive':
    case 'finance': return financeMenu(state, onlineRankings, canClub);
    case 'gameover': return { title: '经营失败', blocks: [
      { type: 'note', icon: 'Lock', text: '公司没能支付月底开支，时间已经停下。这份存档会保留，也可以换一份接着玩。' },
      { type: 'lines', items: [['现金', money(state.cash)], ['月开支（整月）', money(core.monthlyCost(state))], ['经营天数', state.day + ' 天']] },
      { type: 'buttons', columns: 2, items: [
        { text: '重新创业', action: 'menu', icon: 'RotateCcw', data: { menu: 'restart' } },
        { text: '存档管理', action: 'menu', icon: 'ScrollText', data: { menu: 'slots' } }
      ] },
      { type: 'actions', items: [
        { text: '公司页底部', detail: '存档、新游戏与重新创业都在那里。', icon: 'Building2', action: 'menu', data: { menu: 'finance' } }
      ] }
    ] };
    case 'restart': return { title: '确认重新创业？', blocks: [
      { type: 'note', icon: 'Target', text: '重新创业会清空当前存档的公司、员工、作品和经营记录，且无法撤销；其它存档不受影响。' },
      { type: 'text', text: '想保留当前进度，可以先到「存档管理」新建一个存档，把这份留着。' },
      { type: 'buttons', items: [
        { text: '取消，返回公司', action: 'menu', data: { menu: 'finance' } },
        { text: '确认清空并重新创业', action: 'restart-confirm' }
      ] }
    ] };
    case 'history': return historyMenu(state);
    case 'goals':
    case 'achievements': return achievementsMenu(state);
    case 'mentor': return mentorMenu(state, route.id);
    case 'talents': return talentsMenu(state);
    case 'talent': return talentMenu(state, route.id);
    case 'outings': return outingsMenu(state);
    case 'outing': return { title: '团建结果', blocks: outingReport(state, (state.outing.history || [])[Number(route.id) || 0]) };
    case 'event': {
      if (!state.event) return { title: '没有待决事项', blocks: [{ type: 'text', text: '继续经营即可。' }] };
      const event = state.event;
      const choices = { type: 'choices', items: event.choices.map((choice: any) => ({ ...choice, action: 'decision' })) };
      // The feedback that arrives right after a playtest is the same report the 试玩 page shows later.
      const tested = event.id === 'feedback' ? core.activeProject(state, event.project) : null;
      if (tested?.test) return { title: event.title, blocks: [...testReport(state, tested), choices] };
      if (event.id === 'dream') return { title: '那天夜里', blocks: [{ type: 'dream', lines: dreamLines(state) }, choices] };
      if (event.id === 'story') {
        const founder = state.staff.find((person: any) => person.founder);
        return { title: event.title, blocks: [{ type: 'story', art: core.artOf(founder), name: founder?.name || '创始人', text: storyLine(state, event.key) }, choices] };
      }
      if (event.id === 'outing') return { title: event.title, blocks: [...outingReport(state, (state.outing.history || [])[0]), choices] };
      if (event.id === 'job') return { title: event.title, blocks: [{ type: 'text', text: event.text }, ...gainedBlocks(state, event), choices] };
      // 发售瞬间既是决策页，也是这一作的成绩单：封面、首发到账、玩家评价和复盘入口。
      // 重构时这几块被删到只剩一行文字，发售就变成了一个没有仪式感的确认框。
      const released = event.id === 'release' ? state.catalog.find((book: any) => book.id === state.lastRelease) : null;
      if (!released) return { title: event.title, blocks: [{ type: 'text', text: event.text }, choices] };
      const expectedSub = released.expectedTotal > 0
        ? (() => {
            const net = released.expectedTotal - released.invested;
            return '按当前口碑预计总回款约 ' + money(released.expectedTotal) + '（预计' + (net >= 0 ? '盈利 ' : '小亏 ') + money(Math.abs(net)) + '）';
          })()
        : '';
      const blocks: any[] = [
        { type: 'cover', book: released },
        { type: 'payout', amount: released.openingReceipt, units: released.openingUnits, label: '首日到账', note: '首日售出 ' + number(released.openingUnits) + ' 份 · 玩家评价 ' + released.reviewScore.toFixed(1), subnote: expectedSub, score: released.reviewScore.toFixed(1) },
        ...(released.review?.quotes?.length ? [{ type: 'quotes', items: released.review.quotes }] : []),
        { type: 'text', text: event.text },
        ...gainedBlocks(state, event),
        { type: 'buttons', columns: canShare ? 2 : 1, items: [
          { text: released.tutorial ? '查看首作复盘' : '查看发售复盘', action: 'review', data: { id: released.id }, anchor: 'review' },
          ...(canShare ? [{ text: '分享成绩', icon: 'Share2', action: 'share', data: { bookId: released.id, headline: '《' + released.name + '》首日到账 ' + money(released.openingReceipt), detail: '首日售出 ' + number(released.openingUnits) + ' 份 · 玩家评价 ' + released.reviewScore.toFixed(1) } }] : [])
        ] },
        choices
      ];
      return { title: event.title, blocks };
    }
    default: return { title: '菜单', blocks: [{ type: 'text', text: '没有找到该页面。' }] };
  }
}

// Preview under the project form: the same work at the current team's speed, its cost, and the size the
// plan reads as. One line, so it sits directly under the six-dimension chart instead of pushing the
// confirm button below the fold. No market trend here: the trend is only read from news, the charts and
// past releases, so picking a genre is never a case of reading today's weather report.
export function planPreview(state: any, draft: any) {
  const issue = core.planIssue(state, draft);
  if (issue) return issue;
  const plan = core.planWork(state, draft);
  const workload = plan.total + plan.test;
  // Output per day is the team's combined speed. People on an outing still count: they are back in days.
  const capacity = state.staff.reduce((total: number, person: any) => total + person.speed / 100, 0);
  const days = capacity > 0.0001 ? Math.ceil(workload / capacity) : null;
  // Wages buy person-days, so the cost follows the workload; a lone unpaid founder would make every plan look free.
  const paid = state.staff.filter((person: any) => !person.founder);
  const wage = paid.length ? paid.reduce((total: number, person: any) => total + person.wage, 0) / paid.length : 1;
  const rentCost = plan.rentCost || 0;
  const cost = workload / 30 * wage + core.OFFICES[state.office].rent * (days || 30) / 30 + rentCost;
  const team = days === null ? '还没有能推进的人' : '现有 ' + state.staff.length + ' 人预估约 ' + days + ' 天做完';
  return team + ' · 成本约 ' + money(cost) + ' · 预估体量 ' + core.SCALES[core.planScale(draft)].name;
}

// The moment the library grows: the bricks this job or title added or levelled up, and what opened up.
function gainedBlocks(state: any, event: any) {
  const blocks: any[] = [];
  if (event.gained?.length) {
    blocks.push({ type: 'section', title: '模块库新增' });
    blocks.push({ type: 'bricks', items: event.gained.map((item: any) => brickOf(state, item.id, { level: item.level, status: 'have', detail: item.from ? '升到 ' + item.level + ' 级' : '新获得 · ' + item.level + ' 级' })) });
  }
  if (event.unlocked?.length) blocks.push({ type: 'note', icon: 'Sparkles', text: '立项新开放：' + event.unlocked.join('、') });
  return blocks;
}

// Ready-made names. The picker shows a few at a time; there is no free-text field to moderate.
const STUDIO_NAMES = ['造游工坊', '日光工作室', '小灯塔工作室', '纸飞机游戏', '橙子味工作室', '晚风游戏', '星屑工作室', '慢火车游戏', '白鸽工作室', '半盏茶游戏', '山海工作室', '萤火虫游戏', '北窗工作室', '青柠工作室', '夜航船游戏', '白鲸工作室', '拾光游戏', '雨伞工作室', '黑猫游戏', '薄荷工作室', '羽毛笔游戏', '暖炉工作室', '折纸游戏', '岛屿工作室', '葡萄工作室', '月光游戏', '向日葵工作室', '齿轮游戏', '云朵工作室', '琥珀虫游戏'];
const TITLE_FIRST = ['星落', '雾港', '回声', '白夜', '潮汐', '灯塔', '风语', '深空', '纸鸢', '霜华', '远航', '浮岛', '琥珀', '钟楼', '萤火', '沙海', '雪原', '花园', '月台', '海盐', '雨巷', '孤岛', '晨雾', '暮云', '霜月', '荒野', '流萤', '折光', '晚钟', '青藤', '残雪', '旧梦', '长夜', '晨曦', '行云', '落叶'];
const TITLE_LAST = ['物语', '旅人', '回廊', '序章', '日记', '小镇', '彼岸', '方舟', '归途', '来信', '之歌', '传奇', '编年', '手记', '迷宫', '行者', '纪事', '篇章', '余响', '图鉴', '面具', '书信', '都市', '边陲'];
// Imagery tied to each genre/setting tag, so a fantasy run reads as 秘境物语 rather than generic filler.
const TOPIC_WORDS: Record<string, string[]> = {
  奇幻: ['秘境', '魔法', '龙鳞', '星辉', '晶石', '咒语'],
  科幻: ['星舰', '机械', '轨道', '芯片', '合金', '真空'],
  末日: ['废土', '余烬', '避难', '残阳', '锈城', '灰烬'],
  悬疑: ['迷雾', '真相', '暗巷', '谜题', '回声', '无声'],
  武侠: ['江湖', '剑影', '山门', '长风', '刀客', '古道'],
  校园: ['夏末', '课桌', '社团', '蝉鸣', '校道', '晚自修'],
  动作: ['疾风', '连击', '拳影', '烈焰'],
  射击: ['弹幕', '准星', '火线', '狙击'],
  跳跃: ['云端', '阶梯', '飞跃', '浮台'],
  策略: ['棋局', '谋略', '阵线', '帷幕'],
  解谜: ['机关', '密钥', '迷宫', '推理'],
  经营: ['工坊', '商路', '账本', '契约'],
  叙事: ['长信', '独白', '篇章', '抉择'],
  文字: ['墨迹', '书页', '铅字', '行间'],
  RPG: ['远征', '羁绊', '命运', '成长']
};
const pickOne = (list: string[]) => list[Math.floor(Math.random() * list.length)];
export const randomStudioName = () => pickOne(STUDIO_NAMES);

// Shuffle seeded by the batch: one batch renders identically on every redraw, while "换一批" jumps to a
// different, non-adjacent set. A bare Math.random would reshuffle on every render and drop the selection.
function batchRandom(batch: number) {
  let s = ((batch + 1) * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const uniq = (list: string[]) => Array.from(new Set(list.filter(Boolean)));

export function studioNameChoices(batch = 0, count = 3) {
  const names = shuffled(STUDIO_NAMES, batchRandom(batch)).slice(0, Math.min(count, STUDIO_NAMES.length));
  // A fresh company still opens on 造游工坊; later batches are free to move on.
  if (batch === 0) {
    const at = names.indexOf('造游工坊');
    if (at > 0) { names.splice(at, 1); names.unshift('造游工坊'); }
    else if (at < 0) names[0] = '造游工坊';
  }
  return names;
}

export function titleNameChoices(state: any, batch = 0, count = 3, draft?: any) {
  const taken = new Set([...(state.projects || []), ...(state.catalog || [])].map((item: any) => item.name));
  const axes = draft?.axes || {};
  const tagsOf = (ids: string[]) => uniq((ids || []).flatMap((id: string) => (core.MODULES as any)[id]?.tags?.slice(0, 1) || []));
  // Genre/setting tags plus their imagery feed the front; tags may also close a name, generic words never crowd it out.
  const tags = uniq([...tagsOf(axes.theme), ...tagsOf(axes.core)]);
  const topical = uniq([...tags, ...tags.flatMap(tag => TOPIC_WORDS[tag] || [])]);
  const fronts = uniq([...topical, ...TITLE_FIRST]);
  const backs = uniq([...TITLE_LAST, ...tags]);
  const rand = batchRandom(batch);
  const candidates = shuffled(fronts.flatMap(front => backs
    .filter(back => back !== front && (!topical.length || topical.indexOf(front) >= 0 || topical.indexOf(back) >= 0))
    .map(back => ({ name: front + back, front, back }))), rand)
    .filter(item => !taken.has(item.name));
  const picked: { name: string; front: string; back: string }[] = [];
  const usedFront = new Set<string>();
  const usedBack = new Set<string>();
  for (const item of candidates) {
    if (usedFront.has(item.front) || usedBack.has(item.back)) continue;
    picked.push(item);
    usedFront.add(item.front);
    usedBack.add(item.back);
    if (picked.length >= count) break;
  }
  return picked.map(item => item.name);
}

export function randomTitle(state: any) {
  const taken = new Set([...state.projects, ...state.catalog].map((item: any) => item.name));
  for (let tries = 0; tries < 20; tries++) {
    const name = pickOne(TITLE_FIRST) + pickOne(TITLE_LAST);
    if (!taken.has(name)) return name;
  }
  return pickOne(TITLE_FIRST) + pickOne(TITLE_LAST) + ' ' + (state.catalog.length + 1);
}

// Work is never shown as person-days: the player only ever sees the current crew and the days it needs.
function crewDays(state: any, work: number) {
  const crew = (state.staff || []).length;
  const capacity = (state.staff || []).reduce((total: number, person: any) => total + (person.leaveUntil > state.day ? 0 : person.speed / 100), 0);
  if (capacity <= 0.0001 || !Number.isFinite(work)) return '现有 ' + crew + ' 人，还没有能推进的人手';
  return '现有 ' + crew + ' 人约 ' + Math.max(1, Math.ceil(work / capacity)) + ' 天';
}

// Known, unfixed defects grouped by the dimension that left them, e.g. "流畅 3 · 画面 1"; '' when none.
function defectsByDimension(project: any) {
  const counts: any = {};
  for (const defect of project.defects || []) if (defect.found && !defect.fixed) counts[defect.dimension] = (counts[defect.dimension] || 0) + 1;
  return Object.keys(counts).sort((left, right) => counts[right] - counts[left]).map(key => core.DIMENSIONS.find((item: any) => item.key === key)?.name + ' ' + counts[key]).join(' · ');
}

// What the title is made of: every axis, the modules it uses, and the level each one is at. Read-only,
// so it lives beside the project rather than inside the plan form.
function contentMenu(state: any, id?: string) {
  const project = core.activeProject(state, id) || core.projectOpen(state)[0];
  if (!project) return { title: '游戏内容', blocks: [{ type: 'text', text: '先立项。' }] };
  const line = (key: string) => ({ module: key, name: core.MODULES[key].name, level: core.levelFor(project, key), rented: (project.rent || []).includes(key) });
  const only = project.kind === 'module' ? (project.rebuild ? [core.partOf(project.rebuild)?.line].filter(Boolean) : project.only || []) : [];
  const axes = core.AXES.map((axis: any) => ({ name: axis.name, field: axis.field, lines: ((project.axes || {})[axis.key] || []).map(line) })).filter((axis: any) => axis.lines.length);
  const items = only.length ? [{ name: '模块', field: core.MODULES[only[0]].field, lines: only.map(line) }, ...axes] : axes;
  return { title: '游戏内容', blocks: [
    items.length ? { type: 'plan-axes', items } : { type: 'text', text: '这部作品还没有内容清单。', muted: true }
  ] };
}

function projectMenu(state: any, id?: string) {
  const live = core.liveProjects(state);
  const project = (id ? core.activeProject(state, id) : null) || live[0];
  if (!project) return { title: '项目', blocks: [{ type: 'actions', anchor: 'new-project', items: [
    ...jobAction(state),
    { text: '新项目', detail: '选玩法、题材与模块等级，开始下一部作品。', icon: 'Rocket', action: 'menu', data: { menu: 'new-project' }, anchor: 'new-game-0' }
  ] }] };
  if (project.released && !project.patch) return patchProjectMenu(state, project);
  const tabs = live.length > 1 || project.job ? [{
    type: 'tabs',
    items: live.map((item: any) => ({
      text: item.released ? item.name + ' · 补丁' : item.name,
      route: { menu: 'project', id: item.id },
      active: item.id === project.id
    }))
  }] : [];
  const detail = project.released ? patchProjectMenu(state, project) : projectDetails(state, project);
  return { title: '项目', blocks: [...tabs, ...detail.blocks] };
}

function projectDetails(state: any, project: any) {
  if (project.kind === 'module') {
    const lines = project.rebuild ? [core.partOf(project.rebuild)?.line].filter(Boolean) : project.only || [];
    const status = project.progress >= 100 ? 'have' : project.progress > 0 ? 'partial' : 'missing';
    const metrics = core.visibleMetrics(project);
    const forecast = core.projectForecast(state, project);
    // A module has no test work: its stability row is not "done/remaining" but the defect score the
    // library card also shows, so the row says what the number means instead of "已完成".
    const short = new Map(core.jobMissing(state, project).map(item => [item.key, item]));
    const rows = forecast.rows.map((row: any) => {
      if (row.key === 'stability') return { ...row, text: '按待修缺陷计 ' + Math.round(metrics.dimensions.stability) + ' 分' };
      const missing = short.get(row.key);
      return missing && !row.remaining ? { ...row, text: '待返工 · ' + missing.have + ' / ' + missing.need + ' 分' } : row;
    });
    return {
      blocks: [
        { type: 'text', text: project.job ? project.job.client + '。验收后到账 ' + money(project.job.pay) + '，模块留给工作室。' : project.rebuild ? '从头重做这一级，做完后哪一项比原来好就换上哪一项；之后用它的作品受益，已发售的作品不变。' : '不跟着作品，单独把这个模块做出来；做完自动收进模块库。' },
        { type: 'bricks', items: lines.map((line: string) => brickOf(state, line, { status, level: project.scale + 1, progress: project.progress / 100, detail: '完成度 ' + project.progress.toFixed(0) + '%', actions: [] })) },
        { type: 'section', title: '各项预期时间' },
        { type: 'dimensions', items: rows, bottlenecks: forecast.bottlenecks || [], projectId: project.id },
        { type: 'lines', items: [['完成度', metrics.progress.toFixed(0) + '%'], ['待修缺陷', metrics.known ? metrics.known + ' 项：' + defectsByDimension(project) : '0 项']] },
        { type: 'actions', items: [
          { text: '调整分工', detail: project.job ? '默认做你最拿手的那一项。' : '', icon: 'Users', action: 'menu', data: { menu: 'assign', id: project.id }, anchor: 'assign' }
        ] },
        { type: 'actions', items: [abandonAction(project)] },
        { type: 'divider' },
        { type: 'actions', items: [
          ...jobAction(state),
          { text: '新项目', detail: '', icon: 'Rocket', action: 'menu', data: { menu: 'new-project' }, anchor: 'new-project' }
        ] }
      ]
    };
  }
  const metrics = core.visibleMetrics(project);
  const forecast = core.projectForecast(state, project);
  const idle = (forecast.idle || []).map((key: string) => core.DIMENSIONS.find(dimension => dimension.key === key)?.name);
  const demo = project.checkpoints.demo;
  const fix = core.fixForecast(state, project);
  const idlers = core.idleStaff(state).length;
  // The page opens on the six numbers that decide the date: who is on each one and how many days it needs.
  // Everything that used to sit above them (name, stage, progress, radar) repeated what the tab bar and
  // the six rows already said, so the section title is the top of the page.
  const blocks: any[] = [
    { type: 'section', title: '各项预期时间' },
    { type: 'dimensions', items: forecast.rows, bottlenecks: forecast.bottlenecks || [], projectId: project.id },
    { type: 'lines', items: [['待修缺陷', metrics.known ? metrics.known + ' 项：' + defectsByDimension(project) : '0 项']] },
    ...(idle.length ? [{ type: 'note', icon: 'Users', text: idle.join('、') + '还没有人做，作品完不成。' }] : []),
    { type: 'actions', items: [
      { text: '调整分工', detail: '谁做哪几项工作', icon: 'Users', action: 'menu', data: { menu: 'assign', id: project.id }, anchor: 'assign' },
      { text: '自动分工', detail: idlers ? idlers + ' 人空闲 · 各做最拿手的未完成项' : '现在没有空闲的人', icon: 'UserPlus', action: 'auto-assign', data: { id: project.id }, disabled: !idlers },
      { text: '试玩', detail: demo ? (project.test ? '最近一次新发现 ' + (project.test.found ?? 0) + ' 项缺陷 · 查看反馈或再招一批' : '花一点钱招玩家，找缺陷、看玩家买不买账') : '体验版完成后开放', icon: 'FlaskConical', action: 'menu', data: { menu: 'testing', id: project.id }, disabled: !demo, anchor: 'testing' },
      { text: '市场与推广', detail: demo ? (project.promoted ? '共投入 ' + money(project.promoted) + (core.expoOpen(state) ? ' · 报名展会' : '') : (core.expoOpen(state) ? '推广 · 报名展会' : '推广')) : '体验版完成后开放', icon: 'Megaphone', action: 'menu', data: { menu: 'market', id: project.id }, disabled: !demo },
      { text: '游戏内容', detail: '每个轴用了哪些模块', icon: 'Wrench', action: 'menu', data: { menu: 'content', id: project.id } }
    ] },
    { type: 'checklist', items: core.launchChecklist(state, project) },
    // Shipping is irreversible. Keep the button below the five self-check rows so the player reads
    // them first and cannot hit it while scrolling through the action cards.
    { type: 'section', title: '发售（不可撤销）' },
    { type: 'actions', items: [
      ...(fix.known || project.fixFirst ? [{ text: project.fixFirst ? '正在先修复缺陷 · 点击恢复做内容' : '先修复缺陷', detail: '待修 ' + fix.known + ' 项' + (fix.days ? '，约 ' + fix.days + ' 天修完' : '') + (fix.unstaffed.length ? '；' + fix.unstaffed.join('、') + '没人修' : '') + '。各项负责人暂停做内容，修完自动恢复。', icon: 'Hammer', action: 'fix-first', data: { id: project.id, on: !project.fixFirst } }] : []),
      { text: project.progress >= 100 ? '正式发售' : project.progress >= 55 ? (metrics.unfinished.length ? '提前发售' : '正式发售') : '发售', detail: project.progress >= 55 ? (metrics.unfinished.length ? '还没做满，带着短板上市换回款。' : '已做满，带着当前表现上市。') : '体验版完成后才能发售', icon: 'Rocket', action: 'launch', data: { id: project.id }, disabled: metrics.progress < 55, anchor: 'launch', tag: project.progress >= 100 ? '可发售' : '', emphasis: project.progress >= 100 && !defectsByDimension(project) }
    ] },
    // Dropping this title stays with the work above; the two ways to move on are the very last row,
    // cut off from it by a rule.
    { type: 'actions', items: [abandonAction(project)] },
    { type: 'divider' },
    { type: 'actions', items: [
      ...jobAction(state),
      { text: '再开一个项目', detail: '', icon: 'FolderKanban', action: 'menu', data: { menu: 'new-project' }, anchor: 'new-project' }
    ] }
  ];
  return { blocks };
}

// Giving up is its own confirmation page; the button only says what kind of project it would drop.
function abandonAction(project: any) {
  const info = core.PROJECT_KINDS[core.projectKind(project)];
  const locked = !!project.job?.opening;
  return { text: '放弃' + info.name, detail: locked ? '开局的这份委托要做完，才能租下小屋。' : '', icon: 'X', action: 'menu', data: { menu: 'abandon', id: project.id }, disabled: locked };
}

function abandonMenu(state: any, id?: string) {
  const project = state.projects.find((item: any) => item.id === id);
  if (!project) return { title: '放弃', blocks: [{ type: 'text', text: '这个项目已经不在了。' }] };
  const kind = core.projectKind(project);
  const info = core.PROJECT_KINDS[kind];
  const label = kind === 'game' || kind === 'dlc' ? '《' + project.name + '》' : kind === 'patch' ? '《' + project.name + '》的补丁' : project.name;
  return { title: '放弃' + info.name + '？', blocks: [
    { type: 'note', icon: 'Target', text: label + '放弃后不能恢复。' + info.abandon },
    { type: 'buttons', items: [
      { text: '再想想', action: 'abandon-cancel' },
      { text: '确认放弃', action: 'abandon-final', data: { id: project.id }, icon: 'X' }
    ] }
  ] };
}

// A second step before an irreversible release: name the work, show what is unfinished, and make the
// confirming press a different action from the one that opened this page.
function launchConfirmMenu(state: any, id?: string) {
  const project = core.activeProject(state, id);
  // The project page already disables the launch button before the trial build; do not add a second
  // progress gate here, since two different metrics would let the button open a page that refuses it.
  if (!project || project.released) return { title: '确认发售', blocks: [{ type: 'text', text: '这部作品现在不能发售。' }] };
  const metrics = core.visibleMetrics(project);
  const early = metrics.unfinished.length > 0;
  const blocks: any[] = [
    { type: 'note', icon: 'Rocket', text: '《' + project.name + '》发售后立即结算首发成绩，转入作品履历，不能再继续制作、返工或推广。' },
    { type: 'text', text: early ? '还有 ' + metrics.unfinished.length + ' 维没做满（完成度 ' + metrics.progress.toFixed(0) + '%），提前发售会带着这些短板上架，评分与首发收入都会受影响。' : '已做满（完成度 ' + metrics.progress.toFixed(0) + '%）。', muted: true },
    { type: 'buttons', items: [
      { text: '再想想', action: 'launch-cancel' },
      { text: early ? '确认提前发售' : '确认发售', action: 'launch-final', data: { id: project.id }, icon: 'Rocket' }
    ] }
  ];
  return { title: early ? '确认提前发售？' : '确认发售？', blocks };
}

// A running patch is a small project of its own: its scope, crew, progress and launch date.
function patchProjectMenu(state: any, project: any) {
  const book = state.catalog.find((item: any) => item.id === project.id);
  if (!project.patch) return { title: '《' + project.name + '》', blocks: [{ type: 'text', text: '这部作品已发售，没有进行中的补丁。' }, { type: 'actions', items: [{ text: '作品档案', detail: '销量、口碑与补丁记录。', icon: 'ChartNoAxesCombined', action: 'menu', data: { menu: 'book', id: project.id } }, { text: '再开一个项目', detail: '', icon: 'FolderKanban', action: 'menu', data: { menu: 'new-project' }, anchor: 'new-project' }, ...jobAction(state)] }] };
  const forecast = core.patchForecast(state, project);
  const crew = state.staff.filter((person: any) => core.personWorks(state, project, person).length);
  const rework = project.patch.rework ? core.DIMENSIONS.find(item => item.key === project.patch.rework)?.name : '';
  return {
    blocks: [
      { type: 'lines', items: [
        ['《' + project.name + '》补丁', core.dateText(project.patch.started) + '开始'],
        ['修复', forecast.fixed + ' / ' + forecast.targets + ' 项已报告缺陷'],
        ...(rework ? [['返工' + rework, Math.round(forecast.reworkDone / Math.max(0.001, forecast.reworkTotal) * 100) + '%']] : []),
        ...(forecast.sync ? [['同步更新', forecast.synced ? '已做好，上线时生效' : '进行中']] : []),
        ['剩余', forecast.days === null ? '现有 ' + state.staff.length + ' 人，还没安排人手' : '现有 ' + state.staff.length + ' 人约 ' + forecast.days + ' 天'],
        ['预计上线', forecast.days === null ? '还没有人做' : forecast.days === 0 ? '即将上线' : core.dueText(state, forecast.eta)],
        ['人手', crew.length ? crew.map((person: any) => person.name).join('、') : '无']
      ] },
      { type: 'radar', metrics: core.projectMetrics(project), genre: project.type, projectId: project.id },
      ...(book ? [{ type: 'lines', items: [['当前口碑', book.reviewScore.toFixed(1)], ['最近一日销量', number(book.lastDayUnits) + ' 份']] }] : []),
      { type: 'actions', items: [
        { text: '安排补丁人手', detail: '谁参与补丁', icon: 'Users', action: 'menu', data: { menu: 'assign', id: project.id }, anchor: 'assign' },
        { text: '立即上线', detail: '先发出已完成的部分', icon: 'Rocket', action: 'patch-release', data: { id: project.id } },
        { text: '作品档案', detail: '销量、口碑与补丁记录。', icon: 'ChartNoAxesCombined', action: 'menu', data: { menu: 'book', id: project.id } }
      ] },
      { type: 'actions', items: [abandonAction(project)] },
      { type: 'divider' },
      { type: 'actions', items: [
        ...jobAction(state),
        { text: '再开一个项目', detail: '', icon: 'FolderKanban', action: 'menu', data: { menu: 'new-project' }, anchor: 'new-project' }
      ] }
    ]
  };
}

// The way into the job board, when there is one.
function jobAction(state: any) {
  if (state.office < 1) return [];
  const offers = core.jobBoard(state);
  return [{ text: '接委托', detail: offers.length ? offers.length + ' 份委托' : '暂时没有委托', icon: 'Briefcase', action: 'menu', data: { menu: 'jobs' }, disabled: !offers.length }];
}

const jobDaysLeft = (state: any, offer: any) => core.JOB_EXPIRY - (state.day - offer.day);

function jobsMenu(state: any) {
  const offers = core.jobBoard(state);
  return { title: '接委托', blocks: [
    ...(offers.length ? [] : [{ type: 'text', text: '暂时没有委托。', muted: true }]),
    { type: 'choices', items: [...offers].reverse().map((offer: any) => ({ text: core.MODULES[offer.line].name + (core.lineTiers(offer.line) > 1 ? ' ' + offer.level + ' 级' : '') + ' · ' + money(offer.pay), detail: offer.client + ' · 还剩 ' + jobDaysLeft(state, offer) + ' 天', action: 'menu', data: { menu: 'job', id: offer.id } })) }
  ] };
}

// A commission starts the clock immediately, so the board only opens this page. The player gets to
// read the client, the deliverable, the pay and the workload before committing.
function jobDetailMenu(state: any, id: string) {
  const offer = core.jobBoard(state).find((item: any) => item.id === id);
  if (!offer) return { title: '委托详情', blocks: [
    { type: 'text', text: '这份委托已经不在了。' },
    { type: 'buttons', items: [{ text: '返回委托列表', action: 'menu', data: { menu: 'jobs' } }] }
  ] };
  const module = core.MODULES[offer.line];
  const tiers = core.lineTiers(offer.line);
  const work = Array.from({ length: offer.level }, (_v, index) => core.partId(offer.line, index + 1))
    .filter((part: string) => !core.partBuilt(state, part))
    .reduce((total: number, part: string) => total + (Object.values(core.partOf(part)?.work || {}) as number[]).reduce((a, b) => a + b, 0), 0);
  // Six axes for the workload radar: a commission only has module work, so testing stays empty.
  const dims: any = {};
  const active: any = {};
  for (const key of core.DIM_KEYS) { dims[key] = 0; active[key] = false; }
  for (const key of Object.keys(module.work || {})) {
    const dim = key === 'discover' ? 'stability' : key;
    if (active[dim] !== undefined) active[dim] = true;
  }
  for (let tier = 1; tier <= offer.level; tier += 1) {
    const id = core.partId(offer.line, tier);
    if (core.partBuilt(state, id)) continue;
    for (const [key, amount] of Object.entries(core.partOf(id)?.work || {}) as any) {
      const dim = key === 'discover' ? 'stability' : key;
      if (dims[dim] !== undefined) dims[dim] += amount;
    }
  }
  return {
    title: '委托详情',
    blocks: [
      { type: 'text', text: offer.client + '。' + (module.desc || '') + (core.moduleOpen(state, offer.line) ? '' : ' 公司还不会这个模块，做完就学会了。') },
      { type: 'lines', items: [
        ['交付内容', module.name + (tiers > 1 ? ' · ' + offer.level + ' 级' : '')],
        ...Object.entries(offer.requires || {}).map(([key, floor]: any) => [dimensionName(key) + '至少', floor + ' 分']),
        ['报酬', money(offer.pay) + '（交付时一次到账）'],
        ['工作量', '单人约 ' + Math.max(1, Math.round(work)) + ' 天'],
        ['有效期', '还剩 ' + jobDaysLeft(state, offer) + ' 天']
      ] },
      { type: 'workload', values: dims, active },
      { type: 'buttons', items: [
        { text: '接下这份委托', action: 'take-job', data: { id: offer.id } },
        { text: '返回委托列表', action: 'menu', data: { menu: 'jobs' } }
      ] }
    ]
  };
}

// Opening a patch: fix what players have reported, optionally rework one dimension, and bring the title up
// to date with the library. The route id carries "|bare" when the player turned the update off.
function patchMenu(state: any, routeId: string) {
  const [id, mode] = String(routeId || '').split('|');
  const project = state.projects.find((item: any) => item.id === id && item.released);
  if (!project) return { title: '开补丁', blocks: [{ type: 'text', text: '作品不存在。' }] };
  if (project.patch) return projectMenu(state, project.id);
  const metrics = core.projectMetrics(project);
  const preview = core.syncPreview(state, project);
  const sync = preview.any && mode !== 'bare';
  const fix = core.patchPlan(state, project, null, sync);
  const items: any[] = [];
  if (sync && !fix.targets) items.push({ text: '只同步更新', detail: crewDays(state, core.SYNC_WORK), icon: 'RotateCcw', action: 'patch-start', data: { id, rework: null, sync: true } });
  if (fix.targets) items.push({ text: '只修缺陷', detail: '修复已报告的 ' + fix.targets + ' 项缺陷 · ' + crewDays(state, fix.work), icon: 'Bug', action: 'patch-start', data: { id, rework: null, sync } });
  for (const key of core.CONTENT_KEYS) {
    const plan = core.patchPlan(state, project, key, sync);
    const name = core.DIMENSIONS.find(item => item.key === key)?.name;
    items.push({ text: (fix.targets ? '修缺陷 + 返工' : '返工') + name, detail: '当前 ' + Math.round(metrics.dimensions[key]) + ' 分 · ' + crewDays(state, plan.work), icon: 'Hammer', action: 'patch-start', data: { id, rework: key, sync } });
  }
  const updates: any[] = preview.any ? [
    { type: 'section', title: '可同步的更新' },
    { type: 'lines', items: [
      ...(preview.better.length ? [['变好的模块', preview.better.join('、')]] : []),
      ...(preview.fixed.length ? [['已在别处修好的缺陷', preview.fixed.length + ' 项']] : []),
      ['预计综合分', Math.round(preview.before) + ' → ' + Math.round(preview.after)]
    ] },
    { type: 'tabs', items: [
      { text: '带上同步更新', route: { menu: 'patch', id }, active: sync },
      { text: '不同步', route: { menu: 'patch', id: id + '|bare' }, active: !sync }
    ] }
  ] : [];
  return {
    title: '开补丁',
    blocks: [
      { type: 'lines', items: [['已报告待修', fix.targets + ' 项'], ['综合评分', metrics.overall.toFixed(0)]] },
      ...updates,
      { type: 'actions', items }
    ]
  };
}

function dimensionMenu(state: any, projectId: string, dimKey: string) {
  const project = core.activeProject(state, projectId);
  if (!project) return { title: '评分项', blocks: [{ type: 'text', text: '项目不存在。' }] };
  const dimension = core.DIMENSIONS.find(entry => entry.key === dimKey);
  if (!dimension) return { title: '评分项', blocks: [{ type: 'text', text: '没有这一项。' }] };
  const metrics = core.visibleMetrics(project);
  const forecast = core.projectForecast(state, project);
  const row = forecast.rows.find((entry: any) => entry.key === dimKey);
  // The works whose dimension maps to this one (stability is fed by testing).
  const works = core.WORKS.filter(work => work.dimension === dimKey);
  const workKeys = works.map(work => work.key);
  // A finished dimension is not "staffed" or "unstaffed" any more: whoever is on it is already
  // spending their day elsewhere, so the page says so instead of listing people who look idle here.
  const finished = !!row && row.remaining <= 0.0001;
  const assignedPeople = finished ? [] : state.staff.filter((person: any) => core.personWorks(state, project, person).some((key: string) => workKeys.includes(key)));
  const weight = core.TYPES[project.type].weights[dimKey];
  const score = metrics.dimensions[dimKey] || 0;
  const remainingText = row && row.remaining > 0.0001
    ? (row.days === null ? '无人负责' : '约 ' + row.days + ' 天')
    : '已做满';
  // Two figures, not three: "expected time" and "finish date" were the same number under two labels.
  const head: any[] = [{ type: 'stats', tone: 'plain', items: [['当前评分', dimKey === 'stability' && metrics.untested ? '未测' : score.toFixed(0) + ' 分'], ['预期时间', remainingText]] }];
  if (dimKey === 'stability') {
    const found = project.defects.filter((defect: any) => defect.found).length;
    const fixed = project.defects.filter((defect: any) => defect.fixed).length;
    // A module has no test workload of its own: its stability is read from open defects, so a coverage
    // figure here would always be zero and mean nothing.
    if (project.kind === 'module') head.push({ type: 'lines', items: [['缺陷', '已发现 ' + found + ' · 已修 ' + fixed + ' · 待修 ' + metrics.known + (metrics.known ? '（' + defectsByDimension(project) + '）' : '')]] });
    else head.push({ type: 'lines', items: [['测试覆盖', metrics.coverage.toFixed(0) + '%'], ['缺陷', '已发现 ' + found + ' · 已修 ' + fixed + ' · 待修 ' + metrics.known + (metrics.known ? '（' + defectsByDimension(project) + '）' : '')], ['修复投入', '分摊现有 ' + state.staff.length + ' 人的每日工时']] });
  }
  const blocks: any[] = [
    ...head,
    { type: 'text', text: dimension.desc + (weight >= 0.3 ? ' ' + core.TYPES[project.type].audience + '玩家很看重这一项。' : ' 这类玩家相对不挑剔这一项。'), muted: true },
    { type: 'section', title: finished ? '这一项已做满：负责人会把这部分时间让给还没做完的项' : assignedPeople.length ? '负责这一项的人（点工作块直接调整）' : '还没有人做，点工作块安排人手' },
    // Best at this dimension first: the page is for picking who should do it.
    ...state.staff.map((person: any, index: number) => ({ person, index }))
      .sort((left: any, right: any) => (right.person.abilities[works[0]?.ability] || 0) - (left.person.abilities[works[0]?.ability] || 0))
      .map(({ person, index }: any) => {
      const assigned = core.personWorks(state, project, person);
      const elsewhere = state.projects.find((item: any) => item.id !== projectId && core.personWorks(state, item, person).length);
      return {
        type: 'person-assign', art: core.artOf(person), title: person.name + ' · ' + core.ROLES[person.role].name,
        detail: core.personActivity(state, project, person),
        personId: person.id, projectId, index, assigned,
        status: elsewhere ? '在《' + elsewhere.name + '》' : '',
        stress: person.stressTags.map((key: string) => core.STRESS_TAGS[key].name),
        fame: !!person.fame && state.day - (person.joined || 0) < 30,
        works: works.map(work => ({ key: work.key, name: work.name, ability: person.abilities[work.ability], on: assigned.includes(work.key), done: finished }))
      };
    }),
    { type: 'buttons', items: [{ text: '查看整部作品的分工', action: 'menu', data: { menu: 'assign', id: projectId }, anchor: 'to-assign' }] },
    { type: 'text', text: dimKey !== 'stability' ? '评分 = 完成部分的质量 × 进度。做满后继续返工，优先替换最低能力的成果。' : project.kind === 'module' ? '模块没有单独的测试工序，稳定分只看还没修的缺陷：每项扣 8 分，修完就是满分。' : '评分按未修缺陷估计：测试覆盖越高，找出的缺陷越多，估计也越准；找出的缺陷由做完自己工作的人自动修复，修好就加分。覆盖不到 10% 时无从估计；没测到的缺陷会在发售后被玩家碰到。', muted: true }
  ];
  return { title: dimension.name, blocks };
}

function assignMenu(state: any, projectId: string) {
  const project = core.activeProject(state, projectId);
  if (!project) return { title: '分工', blocks: [{ type: 'text', text: '项目不存在。' }] };
  if (!state.staff.length) return { title: '分工', blocks: [{ type: 'text', text: '还没有同事，先去招聘。' }] };
  if (project.released) {
    if (!project.patch) return { title: '分工', blocks: [{ type: 'text', text: '这部作品没有进行中的补丁。先在作品档案里开补丁。' }] };
    return { title: '补丁人手', blocks: [
      { type: 'text', text: '参与的人先修开工时已报告的缺陷，再做返工；修复按缺陷所属那一项的能力计算速度。每人同时只属于一个项目，加入补丁会离开原来的项目。', muted: true },
      { type: 'choices', anchor: 'patch-crew', items: state.staff.map((person: any) => {
        const on = core.personWorks(state, project, person).length > 0;
        const elsewhere = core.projectOf(state, person);
        const away = elsewhere && elsewhere.id !== project.id ? '现在在《' + elsewhere.name + '》' + (core.personWorks(state, elsewhere, person).length ? '' : '（空闲）') : '';
        return { text: person.name + ' · ' + core.ROLES[person.role].name, detail: (on ? '参与中：' + core.personActivity(state, project, person) : away || '现在做默认项目') + '\n速度 ' + person.speed + (person.leaveUntil > state.day ? ' · 外出中' : ''), action: 'patch-crew', data: { id: project.id, person: person.id, on: !on }, tag: on ? '参与' : '' };
      }) }
    ] };
  }
  const slots = Array.from({ length: core.TEMPLATE_SLOTS }, (_v, slot) => ({ slot, template: core.assignTemplate(state, slot) }));
  const blocks: any[] = [
    { type: 'section', title: '分工模板', help: '把这个项目现在的分工存成模板，之后一键套用到任何项目：模板里的人会调到这个项目，按存下时的工作分工。存到已有模板的位置会覆盖。立项页也能按模板估算工期并在立项后直接套用。' },
    { type: 'buttons', columns: core.TEMPLATE_SLOTS, items: slots.map(({ slot, template }: any) => ({ text: template ? '套用模板' + (slot + 1) + ' · ' + template.people.length + '人' : '模板' + (slot + 1) + '（空）', action: 'template-apply', data: { id: project.id, slot }, disabled: !template })) },
    { type: 'buttons', columns: core.TEMPLATE_SLOTS, items: slots.map(({ slot }: any) => ({ text: '存为模板' + (slot + 1), action: 'template-save', data: { id: project.id, slot } })) },
    { type: 'section', title: '每个人做什么' }
  ];
  // Read the remaining work once for the whole page instead of per card, so every box agrees with the
  // production numbers it sits next to.
  const pipeline = core.dimensionPipeline(state, project);
  const short = new Set(core.jobMissing(state, project).map(item => item.key));
  const leftOf = (key: string) => pipeline.rows.find((row: any) => row.key === (key === 'discover' ? 'stability' : key))?.remaining ?? 0;
  state.staff.forEach((person: any, index: number) => {
    // Show what the person actually does in this project (explicit assignment, else their default
    // home work) rather than the belongsTo-gated personWorks. personWorks hides every box when a
    // founder/employee is "locked out" by an old assignment on a shipped title, which made the whole
    // assign page read as unassigned and every click report "已退出".
    const assigned: string[] = core.personWorks(state, project, person);
    const home = core.projectOf(state, person);
    const elsewhere = home && home.id !== projectId ? home : null;
    const works = core.WORKS.map(work => ({ key: work.key, name: work.name, ability: person.abilities[work.ability], on: assigned.includes(work.key), done: leftOf(work.key) <= 0.0001 && !short.has(work.dimension), special: specialOn(person, project, work.dimension) }));
    // With every assigned item finished the person is idle; the card says so instead of pointing at
    // six completed boxes. Nothing here asks the player to "hand back" hours — the day does that.
    const idle = !!assigned.length && works.every((work: any) => work.done);
    blocks.push({
      type: 'person-assign',
      art: core.artOf(person),
      title: person.name + ' · ' + core.ROLES[person.role].name,
      detail: core.personActivity(state, project, person),
      personId: person.id,
      projectId: project.id,
      index,
      assigned,
      status: elsewhere ? '在《' + elsewhere.name + '》' + (core.personWorks(state, elsewhere, person).length ? '' : ' · 空闲') : idle ? '空闲' : '',
      // Anyone running at reduced output is flagged here, so a slow-down is never a mystery later.
      stress: person.stressTags.map((key: string) => core.STRESS_TAGS[key].name),
      fame: !!person.fame && state.day - (person.joined || 0) < 30,
      works
    });
  });
  return { title: '分工', blocks };
}

// A work box gets a star when the person's module specialty lifts it on this title.
const specialOn = (person: any, project: any, dim: string) => { const bonus = core.specialtyBonus(person, project, dim); return bonus.ability > 0 || bonus.speed > 0; };

// The crew for a title that is not started yet. Same cards as the assign page; the choice is kept with the
// plan and takes effect the moment the title starts.
export function draftAssignMenu(state: any, draft: any) {
  const crew = draft.crew || {};
  const forecast = core.planForecast(state, draft, crew);
  const slots = Array.from({ length: core.TEMPLATE_SLOTS }, (_v, slot) => ({ slot, template: core.assignTemplate(state, slot) }));
  const blocks: any[] = [
    ...(forecast ? [{ type: 'dimensions', items: forecast.rows, bottlenecks: forecast.bottlenecks || [], draft: true }] : [{ type: 'text', text: '先把立项选完整，才能估算工期。', muted: true }]),
    { type: 'section', title: '分工模板' },
    { type: 'buttons', columns: core.TEMPLATE_SLOTS, items: slots.map(({ slot, template }: any) => ({ text: template ? '导入模板' + (slot + 1) + ' · ' + template.people.length + '人' : '模板' + (slot + 1) + '（空）', action: 'draft-template', data: { slot }, disabled: !template })) },
    { type: 'buttons', columns: core.TEMPLATE_SLOTS, items: slots.map(({ slot }: any) => ({ text: '存为模板' + (slot + 1), action: 'draft-template-save', data: { slot } })) },
    { type: 'section', title: '每个人做什么' }
  ];
  state.staff.forEach((person: any, index: number) => {
    const assigned: string[] = Array.isArray(crew[person.id]) ? crew[person.id] : [];
    const home = core.projectOf(state, person);
    blocks.push({
      type: 'person-assign', draft: true, art: core.artOf(person),
      title: person.name + ' · ' + core.ROLES[person.role].name,
      detail: assigned.length ? '本作：' + assigned.map((key: string) => core.WORKS.find((work: any) => work.key === key)?.name).join('、') : '不参加本作',
      personId: person.id, index, assigned,
      status: !assigned.length && home ? '在《' + home.name + '》' : '',
      stress: person.stressTags.map((key: string) => core.STRESS_TAGS[key].name),
      fame: !!person.fame && state.day - (person.joined || 0) < 30,
      works: core.WORKS.map((work: any) => ({ key: work.key, name: work.name, ability: person.abilities[work.ability], on: assigned.includes(work.key), done: false, special: specialOn(person, draft, work.dimension) }))
    });
  });
  return { title: '本作分工', blocks };
}

// The playtest report: what the last round found, how the players took it, and every round so far.
// Shared by the 试玩 page and the feedback popup so the two never drift apart.
const wantsOf = (entry: any) => entry.wants ?? (entry.buy && entry.gain !== undefined ? Math.round(entry.gain * entry.buy / 100) : undefined);
function testReport(state: any, project: any) {
  const test = project.test;
  if (!test) return [{ type: 'text', text: '还没有试玩过。', muted: true }];
  const value = (amount: any, unit = '') => amount === undefined || amount === null ? '—' : amount + unit;
  const blocks: any[] = [
    { type: 'text', text: core.dateText(test.day) + ' · ' + test.count + ' 位玩家', muted: true },
    { type: 'stats', tone: 'plain', items: [['新发现缺陷', value(test.found, ' 项')], ['新增关注', value(test.gain, ' 人')], ['明确想买', wantsOf(test) === undefined ? '—' : '约 ' + wantsOf(test) + ' 人']] },
    ...((test.demandDetail || []).length
      ? [{ type: 'lines', title: '本作当下需求', items: [
          ...test.demandDetail.map((item: any) => [item.name + ' · ' + (item.tags || []).join(' / '), item.label, item.tone === 'up' ? 'green' : item.tone === 'down' ? 'red' : 'muted']),
          ...(test.demandFactor !== undefined ? [['综合需求', (test.demandFactor >= 1 ? '+' : '') + Math.round((test.demandFactor - 1) * 100) + '%', test.demandFactor >= 1.02 ? 'green' : test.demandFactor <= 0.98 ? 'red' : 'muted']] : [])
        ] }]
      : [{ type: 'lines', items: [['本作当下需求', test.demand || '—']] }])
  ];
  const history = project.testLog || [];
  if (history.length > 1) {
    const previous = history[history.length - 2];
    if (previous.found !== undefined && test.found !== undefined) {
      const delta = test.found - previous.found;
      blocks.push({ type: 'text', text: delta === 0 ? '新发现的缺陷和上一轮一样多。' : '新发现的缺陷比上一轮' + (delta > 0 ? '多 ' : '少 ') + Math.abs(delta) + ' 项。' });
    }
    blocks.push({ type: 'section', title: '试玩历史' });
    blocks.push({ type: 'lines', items: [...history].reverse().map((entry: any) => [core.dateText(entry.day) + ' · ' + entry.count + ' 人', '缺陷 ' + value(entry.found) + ' · 关注 +' + value(entry.gain) + ' · 想买 +' + value(wantsOf(entry))]) });
  }
  return blocks;
}

// What one outing did, person by person. The same page pops up on return and stays in the outing log.
function outingReport(state: any, record: any) {
  if (!record) return [{ type: 'text', text: '还没有团建记录。', muted: true }];
  const cleared = record.results.reduce((sum: number, item: any) => sum + item.cleared.length, 0);
  const gained = record.results.filter((item: any) => item.gain).length;
  const gainText = (gain: any) => gain.kind === 'trait' ? '觉醒「' + core.PERSONALITY_TAGS[gain.key].name + '」' : (gain.level > 1 ? '「' + core.BOOST_TAGS[gain.key].name + '」升到' + core.BOOST_GRADES[gain.level - 1] : '获得团队增益「' + core.BOOST_TAGS[gain.key].name + '」');
  const gainTone = (gain: any) => core.RARITY_TONES[gain.kind === 'trait' ? core.PERSONALITY_TAGS[gain.key].rarity : gain.level];
  const rows = [...record.results].sort((left: any, right: any) => (right.cleared.length + (right.gain ? 1 : 0)) - (left.cleared.length + (left.gain ? 1 : 0)));
  return [
    { type: 'stats', tone: 'plain', items: [['团建', record.days + ' 天 · ' + money(record.cost)], ['清掉标签', cleared + ' 个'], ['有收获', gained + ' 人']] },
    { type: 'text', text: core.dateText(record.day) + '出发，' + core.dateText(record.back) + '回来。', muted: true },
    { type: 'lines', items: rows.map((item: any) => {
      const parts = [...item.cleared.map((key: string) => '清掉「' + core.STRESS_TAGS[key].name + '」'), ...(item.gain ? [gainText(item.gain)] : [])];
      return [item.name, parts.length ? parts.join(' · ') : '没有变化', item.gain ? gainTone(item.gain) : parts.length ? 'green' : 'muted'];
    }) }
  ];
}

function outingsMenu(state: any) {
  const history = state.outing.history || [];
  if (!history.length) return { title: '团建记录', blocks: [{ type: 'text', text: '还没有团建过。', muted: true }] };
  return { title: '团建记录', blocks: [{ type: 'choices', items: history.map((record: any, index: number) => {
    const cleared = record.results.reduce((sum: number, item: any) => sum + item.cleared.length, 0);
    const gained = record.results.filter((item: any) => item.gain).length;
    return { text: core.dateText(record.day) + ' · 团建 ' + record.days + ' 天', detail: '花费 ' + money(record.cost) + ' · 清掉 ' + cleared + ' 个标签 · ' + gained + ' 人有收获', action: 'menu', data: { menu: 'outing', id: String(index) } };
  }) }] };
}

// The founder's own words at turning points. The opening depends on where the founder came from; the
// rest are the same for everyone. The first release is not one of them: its review page carries the
// lesson instead of a monologue.
const STORY: any = {
  opening: {
    code: '辞职那天，我只带走了一台旧笔记本。第一单是替别人写个 2D 引擎——先把它跑顺，再做我自己的游戏。',
    design: '本子里攒了一百多个点子，一个都没做出来过。先替别人把分支剧情的结构搭好，攒点钱，也攒点手感。',
    art: '画了这么多年别人的角色，这回想画自己的。第一单是一套像素画风素材——画完它，我的游戏就有自己的样子了。'
  },
  breakEven: '账本第一次翻成了正数。不是赚了多少，而是——这条路走得通。',
  moved: '搬家那天，大家把旧桌子也搬来了。地方大了，可我还是习惯坐在靠窗那个位置。',
  departure: '今天有人收拾东西走了。一起熬过的夜不会白熬，但我得想想，是哪里没做好。'
};
function storyLine(state: any, key: string) {
  const line = STORY[key];
  return typeof line === 'string' ? line : line?.[state.founder] || line?.code || '';
}

// The founder's dream speaks to the person holding the phone, using the real clock and real play time.
function dreamLines(state: any) {
  const now = new Date();
  const hour = now.getHours();
  const clock = hour + ' 点 ' + ('0' + now.getMinutes()).slice(-2) + ' 分';
  const played = Math.max(1, Math.round((state.playSeconds || 0) / 60));
  const span = played >= 120 ? Math.floor(played / 60) + ' 个多小时' : played + ' 分钟';
  const late = hour >= 23 || hour < 5;
  return [
    '创始人在工位上写好了解散公告：「' + state.company + '到此为止。」',
    core.pronoun(state.staff.find((person: any) => person.founder)) + '趴在键盘上睡着了，梦见一块发光的屏幕。屏幕那头，有一个看不见的人。',
    '「是你吧？一直替我按着加班键的那个人。」',
    '「我们一起熬了 ' + state.day + ' 天。你那边，大概陪了我 ' + span + '。」',
    late ? '「你那边现在是 ' + clock + '，这么晚了，你也该睡了。」' : '「你那边现在是 ' + clock + '。记得起来走走，喝口水。」',
    '「答应我一件事，好吗？」'
  ];
}

function testingMenu(state: any, id?: string) {
  const project = core.activeProject(state, id) || core.projectOpen(state)[0];
  if (!project || project.released) return { title: '试玩', blocks: [{ type: 'text', text: '先立项，并把体验版做出来。' }] };
  const offer = core.playtestOffer(state, project);
  const [low, high] = core.playtestGain(offer.players, project.tests || 0);
  const blocks: any[] = [
    { type: 'section', title: '招募试玩' },
    { type: 'lines', items: [['费用', money(offer.cost)], ['人数', offer.players + ' 人'], ['预计新增关注', '约 ' + low + '–' + high + ' 人'], ['玩家最看重', core.audienceFocus(project.type)]] },
    { type: 'buttons', anchor: 'tests', items: [
      { text: '试玩一轮 · ' + money(offer.cost), action: 'test', data: { id: project.id }, disabled: !offer.available, anchor: 'test-30' }
    ] },
    ...(offer.available ? [] : [{ type: 'text', text: offer.reason || '先处理当前决策。', muted: true }]),
    { type: 'section', title: '最近一轮' },
    ...testReport(state, project)
  ];
  return { title: '试玩', blocks };
}

function marketMenu(state: any, id?: string) {
  // Follow the project the player is actually looking at, not whichever one sorts first.
  const picked = core.activeProject(state, id);
  const project = picked && !picked.released ? picked : core.projectOpen(state)[0];
  const blocks: any[] = [];
  const offers = core.exhibitionOffers(state);
  const currentNotReady = !!project && project.progress < 55;
  const expoReady = core.expoOpen(state);
  const expo: any[] = [{ type: 'section', title: expoReady ? '展会' : '行业' }];
  expo.push({ type: 'lines', items: [...offers.map((offer: any) => {
    const left = offer.deadline - state.day;
    const cutoff = left > 0 ? '报名截止还有 ' + left + ' 天' : left === 0 ? '今天报名截止' : '报名已截止';
    return [offer.name + ' · 报名 ' + money(offer.fee), cutoff];
  }), ['评选', core.dueText(state, Math.ceil(state.day / 180) * 180)]] });
  if (expoReady) expo.push({ type: 'buttons', anchor: 'exhibitions', columns: 3, items: offers.map((offer: any) => ({ text: offer.entry ? core.TIERS[offer.tier].name + '展已报名' : '报名' + core.TIERS[offer.tier].name + '展', action: 'menu', data: { menu: 'exhibition-confirm', id: project?.id, dim: String(offer.tier) }, disabled: !offer.available || currentNotReady })) });
  expo.push({ type: 'actions', items: [
    { text: '日历', detail: (expoReady ? '展会、' : '') + '评选、媒体评级与对手发售日。', icon: 'CalendarDays', action: 'menu', data: { menu: 'industry' } },
    { text: '行业', detail: '榜单、对手、新闻与评选。', icon: 'Newspaper', action: 'menu', data: { menu: 'industry' } },
    ...(expoReady ? [{ text: '展会与媒体', detail: '历届参展名次与报道。', icon: 'Award', action: 'menu', data: { menu: 'exhibitions' } }] : [])
  ] });
  if (expoReady && currentNotReady) expo.push({ type: 'text', text: '当前项目完成体验版后才能报名展会。', muted: true });
  if (project && !project.released) {
    blocks.push({ type: 'section', title: '推广《' + project.name + '》' });
    const status = core.promoStatus(state, project);
    blocks.push({ type: 'lines', items: [['共投入', money(status.spent)], ['已获得关注', status.gain ? '约 ' + number(status.gain) + ' 人' : '—'], ...(status.wait ? [['下次追加', status.wait + ' 天后']] : [])] });
    const ready = project.progress >= 55;
    blocks.push({ type: 'choices', anchor: 'promotions', items: core.promoteSteps(state, project).map((step: any) => ({
      text: step.name,
      detail: step.reached ? '' : !ready ? '体验版完成后才能推广' : '追加到这一档 ' + money(step.cost) + ' · 关注约 +' + number(step.estimate[0]) + '–' + number(step.estimate[1]) + (state.cash < step.cost ? '，资金不足' : status.wait ? '，' + status.wait + ' 天后可追加' : ''),
      tag: step.current ? '当前' : step.reached ? '已达' : '',
      action: 'promote', data: { id: project.id, step: step.index },
      disabled: step.reached || !ready || state.cash < step.cost || status.wait > 0,
      anchor: 'promote-' + step.index
    })) });
  }
  blocks.push(...expo);
  return { title: '市场', blocks };
}

// Entering an expo spends money at once, so the button opens this page with the fee before paying.
function exhibitionConfirmMenu(state: any, id: string, tierKey?: string) {
  const tier = Number(tierKey) || 0;
  const offer = core.exhibitionOffers(state)[tier];
  const project = core.activeProject(state, id) || offer?.project;
  if (!offer || !project || project.released) return { title: '报名展会', blocks: [{ type: 'text', text: '现在不能报名这个展会。' }] };
  return { title: '确认报名？', blocks: [
    { type: 'note', icon: 'Award', text: '《' + project.name + '》参加' + core.dateText(offer.day) + '的' + offer.name + '，报名费立即付清，不退。' },
    { type: 'lines', items: [['报名费', money(offer.fee), 'red'], ['付款后现金', money(state.cash - offer.fee)]] },
    { type: 'buttons', items: [
      { text: '再想想', action: 'launch-cancel' },
      { text: '确认报名 · 支付 ' + money(offer.fee), action: 'exhibition', data: { id: project.id, tier }, icon: 'Award', disabled: !offer.available }
    ] },
    ...(offer.available ? [] : [{ type: 'text', text: offer.reason, muted: true }])
  ] };
}

function bookMenu(state: any, id: string) {
  const book = state.catalog.find((item: any) => item.id === id);
  if (!book) return { title: '作品档案', blocks: [{ type: 'text', text: '没有找到该作品。' }] };
  const balance = book.received - book.invested;
  const projecting = balance < 0 && book.expectedTotal > 0 && state.day - book.released < 180;
  const thirdStat: [string, string] = projecting
    ? ['预计总回款', '约 ' + money(book.expectedTotal)]
    : [balance >= 0 ? '已盈利' : '尚差回本', money(Math.abs(balance))];
  const thirdTone = projecting ? (book.expectedTotal >= book.invested ? 'up' : 'down') : (balance >= 0 ? 'up' : 'down');
  const project = state.projects.find((item: any) => item.id === id);
  const dims = project ? core.visibleMetrics(project).dimensions : book.metrics.dimensions;
  const dlcs = state.projects.filter((item: any) => item.parentId === id);
  const contributions = core.companyArchive(state).books.find((item: any) => item.id === id)?.contributions || [];
  const diagnosis = book.review?.diagnosis || [];
  return {
    title: '《' + book.name + '》',
    blocks: [
      { type: 'stats', items: [['累计回款', money(book.received)], ['项目投入', money(book.invested)], thirdStat], tone: thirdTone, anchor: 'book-stats' },
      ...(diagnosis.length ? [{ type: 'diagnosis', items: diagnosis, anchor: 'book-diagnosis' }] : []),
      ...(book.review?.reasons?.length ? [{ type: 'section', title: '下作最值钱的改法', help: '在同一净增量预算上限内估算：按实际工期算薪资（补空缺岗位扣去缩工期省下的工资与房租，已有专职则按人数平均）、两段估算稳定度（修缺陷/试玩后再提测试覆盖，封顶 95 分）、扩大体量（含研发与推广增量）、调推广档位或避开冷门行情，只列纯利润最高的三条。' }, { type: 'reasons', items: book.review.reasons, anchor: 'book-reasons' }] : []),
      { type: 'cover', book },
      { type: 'chart', book },
      ...(book.parentId ? [{ type: 'text', text: '原作：《' + (state.catalog.find((item: any) => item.id === book.parentId)?.name || '原作') + '》；本资料片独立核算。', muted: true }] : []),
      ...dlcs.map((item: any) => ({ type: 'buttons', items: [{ text: item.name + (item.released ? ' · 已发售' : ' · 开发中'), action: 'menu', data: { menu: item.released ? 'book' : 'project', id: item.id } }] })),
      { type: 'lines', items: [
        ['玩家评价', book.reviewScore.toFixed(1) + ' · ' + number(book.reviewCount) + ' 人'],
        ['首发', number(book.openingUnits) + ' 份 · ' + money(book.openingReceipt)],
        ['累计销量', number(book.units) + ' 份'],
        ['最近一日', number(book.lastDayUnits) + ' 份'],
        ['发售时知道它的人', number(book.openingFollowers) + ' 人'],
        ['发售售价', price(book.price)],
        ['发售时市场', book.trend],
        ...((book.tags || []).length ? [['标签', book.tags.join('、')]] : []),
        ...(book.lean && !(book.leanDetail || []).length ? [['赶上的行情', core.heatGrade(book.lean).label + ' · 需求 ' + (book.lean >= 1 ? '+' : '') + Math.round((book.lean - 1) * 100) + '%']] : []),
        ...(book.royalty ? [['租用分成', Math.round(book.royalty * 100) + '%']] : []),
        ...(book.rent || []).map((line: string) => { const record = core.rentRecord(state, line); return ['租用' + core.MODULES[line].name, '累计 ' + record.count + ' 次 · 已付约 ' + money(record.paid) + ' · 自己做约需 ' + money(core.rentPrice(line, book.scale).build)]; })
      ] },
      ...((book.leanDetail || []).length ? [{ type: 'lines', title: '赶上的行情', anchor: 'book-market', items: [
        ...book.leanDetail.map((item: any) => [item.name + ' · ' + (item.tags || []).join(' / '), item.label, item.tone === 'up' ? 'green' : item.tone === 'down' ? 'red' : 'muted']),
        ['综合需求', (book.lean >= 1 ? '+' : '') + Math.round((book.lean - 1) * 100) + '%', book.lean >= 1.02 ? 'green' : book.lean <= 0.98 ? 'red' : 'muted']
      ] }] : []),
      { type: 'lines', items: core.DIMENSIONS.map(dimension => [dimension.name, String(Math.round(dims[dimension.key] || 0))]) },
      { type: 'lines', items: [['首周销量', book.firstRanks ? number(book.firstWeek) + ' 份' : '首周统计中'], ['首周名次', rankText(book.firstRanks)], ['累计名次', rankText(book.totalRanks)], ['玩家期待', book.expectation ? '评分 −' + book.expectation : '无']] },
      ...(book.weekOne?.lost.length ? [{ type: 'lines', title: '首周撞档', items: [...book.weekOne.lost.map((item: any) => ['被《' + item.name + '》分流', '约 ' + number(item.units) + ' 份']), ['不撞档大约能卖', number(book.weekOne.without) + ' 份']] }] : []),
      ...(book.promo ? [{ type: 'lines', title: '推广复盘', anchor: 'book-promo', items: [['共投入', money(book.promo.cost)], ['比不投多卖', number(book.promo.extraUnits || 0) + ' 份 · 约 ' + money(book.promo.receipt)]] }] : []),
      ...(book.reviewScore >= 70 ? [
        { type: 'section', title: '续作' },
        { type: 'actions', anchor: 'book-sequel', items: [
          { text: '开发续作', detail: '沿用玩法类型、继承部分关注，可升级模块与换方向，玩家期待更高。', icon: 'Sparkles', action: 'sequel', data: { id } }
        ] }
      ] : []),
      ...(contributions.length ? [{ type: 'lines', title: '参与的人', items: contributions.map((item: any) => [item.name, core.ROLES[item.role].name + ' · 贡献约 ' + Math.round(item.share * 100) + '%']) }] : [])
    ]
  };
}

// Value tones follow the shared rarity ramp: green → blue → purple → gold.
export function valueTone(value: number) {
  const rank = core.valueRank(value);
  return rank < 0 ? 'muted' : core.RARITY_TONES[rank];
}
const potentialTone = (band: string) => band === '高' ? 'gold' : band === '中' ? 'blue' : 'muted';
// The radar already shows all six abilities; a second list of the same six numbers was noise.

// Milestones first (they unlock things), then the rest; hidden ones stay "???" until earned.
function achievementsMenu(state: any) {
  const view = core.achievementsOf(state);
  const blocks: any[] = [
    { type: 'stats', tone: 'plain', items: [['已解锁', view.count + ' / ' + view.total], ['当前办公室', core.OFFICES[state.office].name], ['已发售作品', state.catalog.length + ' 部']] }
  ];
  for (const [group, title] of core.ACHIEVEMENT_GROUPS) {
    blocks.push({ type: 'section', title });
    blocks.push({ type: 'achievements', items: view.items.filter((item: any) => item.group === group) });
  }
  return { title: '成就', blocks };
}

// The media rating behind the star plaque: score, the lines that matter, what each recent title adds.
function ratingMenu(state: any) {
  const rating = core.ratingOf(state);
  const star = (tier: number) => core.STAR_MARKS[tier] + ' ' + core.STAR_NAMES[tier];
  const blocks: any[] = [
    { type: 'stats', tone: 'plain', items: [['星级', star(rating.tier)], ['最近一期评级', Math.round(rating.published) + ' 分'], ['按现在估算', Math.round(rating.score) + ' 分']] },
    { type: 'lines', items: [
      ['升星线', rating.up === null ? '已是最高星级' : star(rating.tier + 1) + ' ' + rating.up + ' 分'],
      ['保星线', rating.keep === null ? '一星不会再降' : star(rating.tier) + ' ' + rating.keep + ' 分'],
      ['状态', rating.watch ? '观察名单：下一期低于保星线就降级' : rating.safe ? '刚升星，本期不评降级' : '正常'],
      ['下次评级', core.dueText(state, rating.next)]
    ] },
    ...(rating.watch ? [{ type: 'note', icon: 'Target', text: core.RATING_MEDIA + '把公司列入了观察名单。下一期评级前发售一部成绩好的作品，可以把分数拉回保星线以上。' }] : []),
    { type: 'section', title: '近三部作品的贡献' }
  ];
  if (!rating.books.length) blocks.push({ type: 'text', text: '还没有首周名次已定的作品。作品发售满一周后计入评级。', muted: true });
  else blocks.push({ type: 'lines', items: rating.books.map((book: any) => ['《' + book.name + '》 · 权重 ' + Math.round(book.weight * 100) + '%', '名次 ' + Math.round(book.rank) + ' · 口碑 ' + Math.round(book.review) + ' → ' + Math.round(book.score) + ' 分']) });
  if (rating.decay) blocks.push({ type: 'text', text: '已经两年多没有新作，评级下滑 ' + rating.decay + ' 分。', muted: true });
  blocks.push({ type: 'section', title: '星级的作用' });
  const fameText = (index: number) => {
    const odds = (channel: string) => Math.round(core.fameChance({ stars: index }, channel) * 1000) / 10;
    return odds('headhunt') ? ` · 单人概率 熟人${odds('friends')}%/网站${odds('web')}%/推荐${odds('headhunt')}%` : '';
  };
  blocks.push({ type: 'lines', items: core.STAR_NAMES.map((_name: string, index: number) => [star(index) + (index === rating.tier ? ' · 当前' : ''), (index ? '升星线 ' + core.RATING_UP[index] + ' 分 · ' : '') + '关注' + core.TIERS[core.STAR_RANGE[index]].name + '范围' + (core.MEDIA_BONUS[index] ? ' · 媒体曝光 +' + Math.round(core.MEDIA_BONUS[index] * 100) + '%' : '') + fameText(index)]) });
  if (rating.history.length) {
    blocks.push({ type: 'section', title: '历次评级' });
    blocks.push({ type: 'lines', items: [...rating.history].reverse().map((entry: any) => [core.dateText(entry.day), Math.round(entry.score) + ' 分 · ' + star(entry.tier)]) });
  }
  return { title: '媒体评级', blocks };
}

// The team list can be read by seniority, strength, pay, trouble or any one ability (highest first).
const STAFF_SORTS = [['joined', '入职先后'], ['best', '最强能力'], ['wage', '月薪'], ['stress', '状态']];
const sortOptions = () => [
  ...STAFF_SORTS.map(([key, text]) => ({ value: key, text })),
  ...core.ABILITIES.map((ability: any) => ({ value: ability.key, text: ability.name }))
];
const sortLabel = (key: string) => sortOptions().find(item => item.value === key)?.text || '入职先后';
function staffOrder(state: any, sort: string) {
  const best = (person: any) => Math.max(...core.ABILITY_KEYS.map((key: string) => person.abilities[key]));
  const trouble = (person: any) => (person.stressTags.includes('leaving') ? 2 : 0) + (person.stressTags.includes('tired') ? 1 : 0);
  const rank: any = {
    joined: (person: any) => -(person.joined || 0),
    best,
    wage: (person: any) => person.wage,
    stress: trouble
  };
  const score = rank[sort] || ((person: any) => person.abilities[sort] ?? -(person.joined || 0));
  return [...state.staff].sort((left: any, right: any) => score(right) - score(left) || (left.joined || 0) - (right.joined || 0)).map((person: any) => person.id);
}

function teamMenu(state: any, sort = 'joined') {
  const channel = bestChannel(state);
  const openRoles = Object.keys(core.ROLES).filter((role: string) => core.roleOpen(state, role));
  const sample = state.staff.find((person: any) => !person.tags.some((tag: any) => tag.key === 'social')) || state.staff[0];
  const offers = core.OUTING_DAYS.map((days: number) => ({ days, offer: core.outingOffer(state, days), chance: sample ? core.outingChances(sample, days) : { clear: 0, awaken: 0 } }));
  const outing = state.outing;
  const stressed = state.staff.filter((person: any) => person.stressTags.length).length;
  const overtimeCrew = state.staff.filter((person: any) => !person.noOvertime);
  const allOvertime = overtimeCrew.length > 0 && overtimeCrew.every((person: any) => !!state.overtime[person.id]);
  return {
    title: '团队',
    blocks: [
      { type: 'lines', items: [['工位', state.staff.length + ' / ' + core.seats(state) + '（' + core.OFFICES[state.office].name + '）'], ['月开支（整月 · 含房租）', money(core.monthlyCost(state))]] },
      ...(state.office < 1 ? [{ type: 'text', text: '自家只有一个工位。交付委托、租下' + core.OFFICES[1].name + '后才能招人。', muted: true }] : [{ type: 'buttons', items: [{ text: '招聘', action: 'menu', icon: 'UserPlus', data: { menu: 'recruit', id: weakestRole(state) + ':' + channel }, anchor: 'recruit' }] }]),
      ...(state.office >= 2 ? [{ type: 'actions', items: [{ text: '猎头', detail: '向对手的名人开高薪挖人。', icon: 'Briefcase', action: 'menu', data: { menu: 'talents' } }] }] : []),
      ...(state.staff.length > 1 ? [
        { type: 'dropdown', key: 'team-sort', label: '成员排序', text: sortLabel(sort), value: sort, items: sortOptions(), anchor: 'team-sort' }
      ] : []),
      { type: 'buttons', anchor: 'overtime-all', items: [
        { text: allOvertime ? '取消全部加班' : '全部加班', action: 'overtime-all', icon: 'Moon', data: { enabled: !allOvertime } }
      ] },
      { type: 'staff', order: staffOrder(state, sort) },
      { type: 'section', title: '团建', help: '团建能清掉「疲惫」「想走」（「想走」也可以靠涨薪清掉）：全队停工、工资照付，另付费用。天数越长，每个标签越可能被清掉（先清「想走」），但不保证；每人还可能觉醒正面性格或团队增益。团建期间暂停加班，回来后恢复。次数要攒，两次之间有间隔；「合群」的人更容易出效果。加班在员工页按人设置：产出更高，但缺陷更多，也会累积负面标签。' },
      { type: 'lines', items: [
        ['可用次数', outing.charges + ' 次' + (outing.next !== null ? ' · ' + Math.max(0, outing.next - state.day) + ' 天后恢复 1 次' : '')],
        ['最早可去', offers[0].offer.earliest > state.day ? '还要 ' + (offers[0].offer.earliest - state.day) + ' 天' : '现在'],
        ['有负面标签的人', stressed + ' 人']
      ] },
      // Three cards instead of a table plus three bars: the days, the price and both odds belong to the
      // one press that spends them, so they sit on the button itself.
      { type: 'actions', anchor: 'outing-group', items: offers.map((item: any) => ({
        text: '团建 ' + item.days + ' 天',
        detail: '费用 ' + money(item.offer.cost) + ' · 清掉负面标签约 ' + Math.round(item.chance.clear * 100) + '% · 觉醒约 ' + Math.round(item.chance.awaken * 100) + '%',
        icon: 'Plane', action: 'outing', data: { days: item.days }, disabled: !item.offer.available
      })) },
      ...(outing.pending ? [{ type: 'note', icon: 'Plane', text: '团队正在团建，' + core.dueText(state, outing.resume) + '回来。' }] : []),
      ...((outing.history || []).length ? [{ type: 'actions', items: [{ text: '团建记录', detail: '历次团建每个人清掉了什么、有什么收获。', icon: 'ScrollText', action: 'menu', data: { menu: 'outings' } }] }] : []),
      ...(offers[0].offer.available ? [] : [{ type: 'note', icon: 'Lock', text: offers[0].offer.reason }])
    ]
  };
}

function personMenu(state: any, id: string) {
  const person = state.staff.find((item: any) => item.id === id);
  if (!person) return { title: '员工已离职', blocks: [{ type: 'text', text: '可以返回团队查看其他同事。' }] };
  const market = core.marketWage(person);
  const pair = core.mentorActive(state, person);
  const pupils = state.staff.filter((other: any) => other.mentor?.by === person.id);
  const project = core.projectOf(state, person);
  const boost = person.boost ? core.tagInfo(person.boost, person) : null;
  const boostLive = boost && project && core.projectBoosts(state, project).includes(person.boost);
  const crew = project ? state.staff.filter((other: any) => core.projectOf(state, other)?.id === project.id).length : 0;
  const books = state.catalog.filter((book: any) => (book.team || []).some((member: any) => member.id === person.id));
  return {
    title: person.name,
    blocks: [
      { type: 'avatar', art: core.artOf(person), text: core.ROLES[person.role].name },
      { type: 'ability-radar', abilities: person.abilities },
      { type: 'lines', items: [
        ['岗位', core.ROLES[person.role].name],
        ['所在项目', project ? '《' + project.name + '》' + (project.released ? '补丁' : '') : '没有', project ? '' : 'muted'],
        ...(project ? [['分工', core.personActivity(state, project, person)]] : []),
        ['潜力', core.potentialBand(person) + '（练到接近上限后成长变慢）', potentialTone(core.potentialBand(person))],
        ['月薪', money(person.wage)],
        ['市场身价', '约 ' + money(market) + (market > person.wage ? '，比' + core.pronoun(person) + '的工资高 ' + money(market - person.wage) : ''), core.underpaid(person) ? 'red' : market > person.wage ? 'green' : 'muted'],
        ['入职', core.dateText(person.joined || 1) + ' · 在职 ' + Math.max(0, state.day - (person.joined || 1)) + ' 天'],
        ['工作速度', String(person.speed)],
        ['在岗', person.leaveUntil > state.day ? '外出中，' + core.dueText(state, person.leaveUntil) + '回来' : '正常在岗']
      ] },
      ...(project ? [{ type: 'buttons', items: [{ text: '调整分工', icon: 'Users', action: 'menu', data: { menu: 'assign', id: project.id, dim: person.id } }] }] : []),
      ...(core.personTags(person).length ? [{ type: 'tags', items: core.personTags(person) }] : []),
      ...(boost ? [{ type: 'note', icon: 'Users', text: '团队增益「' + boost.name + '」' + core.BOOST_GRADES[(person.boostLevel || 1) - 1] + '：' + boost.text + (boostLive ? '当前项目 ' + crew + ' 人受益。' : person.stressTags.length ? core.pronoun(person) + '现在状态不好，增益暂时失效。' : '同一项目已有更高档的同类增益或不在项目中，暂未生效。') + (person.boostLevel < 3 ? '在职越久或团建，可能升档。' : '') }] : []),
      ...(person.fame ? [{ type: 'note', icon: 'Star', text: '行业名人。' + (state.day - (person.joined || 0) < 30 ? '仍在磨合期，产出打八折。' : '已融入团队。') + (core.conditionText(person) ? ' 附带条件：' + core.conditionText(person) : '') + (person.story ? ' ' + person.story : '') }] : []),
      ...(person.noOvertime ? [{ type: 'note', icon: 'Star', text: core.pronoun(person) + '答应过屏幕外的你：再也不加班。' }] : []),
      { type: 'section', title: '带教' },
      { type: 'text', text: pair ? '正在由' + pair.mentor.name + '带' + core.ABILITIES.find(item => item.key === pair.ability)?.name + '。' : person.mentor ? '带教暂停：两人不在同一个项目。' : pupils.length ? '正在带' + pupils.map((other: any) => other.name).join('、') + '。' : '可以找能力更强的同事带' + core.pronoun(person) + '。', muted: !pair },
      { type: 'buttons', anchor: 'mentor', columns: person.mentor ? 2 : 1, items: [{ text: person.mentor ? '换一位带教' : '找人带' + core.pronoun(person), action: 'menu', icon: 'GraduationCap', data: { menu: 'mentor', id: person.id } }, ...(person.mentor ? [{ text: '结束带教', action: 'mentor', icon: 'X', data: { id: person.id, mentor: null } }] : [])] },
      ...(person.stressTags.includes('leaving') && !person.founder ? [{ type: 'lines', title: '离职风险', items: [['每天提出离职的概率', Math.round(core.resignChance(state, person) * 100) + '%' + (state.overtime[person.id] ? '（加班中翻倍）' : ''), 'red'], ['说明', '停止加班可降到 ' + Math.round(core.RESIGN_CHANCE * 100) + '%。']] }] : []),
      ...(state.overtime[person.id] ? [{ type: 'lines', title: '当前加班状态', items: [['负面标签概率', '每天 ' + ((person.stressChance || 0) * 100).toFixed(1) + '%'], ['说明', '继续加班会累积「疲惫」「想走」标签，拉低产出。']] }] : []),
      { type: 'toggle', anchor: 'overtime', text: '让 ' + person.name + ' 加班', value: !!state.overtime[id], action: 'overtime', data: { id } },
      ...(person.founder ? [] : (() => {
        const raise = core.raiseOffer(state, id);
        const leaving = person.stressTags.includes('leaving');
        const odds = (value: number) => value >= 0.6 ? '较大' : value >= 0.4 ? '一半' : '较小';
        return [
          { type: 'section', title: '涨薪', help: '月薪永久上调到所选档位。档位越高，越可能清掉「想走」、觉醒新的正面性格。涨过之后要隔一段时间才能再涨；月薪比市场身价低太多时，人会想走。' },
          ...(raise.available ? [{ type: 'actions', items: raise.tiers.map((tier: any) => ({ text: tier.name + ' · 月薪 ' + money(tier.wage), detail: '每月多付 ' + money(tier.extra) + (leaving ? ' · 清掉「想走」的可能' + odds(tier.clear) : ''), icon: 'Coins', action: 'raise', data: { id, tier: tier.index } })) }] : [{ type: 'text', text: raise.reason, muted: true }])
        ];
      })()),
      ...(person.founder ? [] : [{ type: 'buttons', items: [{ text: '裁员（N+1）', action: 'menu', icon: 'UserMinus', data: { menu: 'dismiss', id: person.id } }] }]),
      { type: 'section', title: '员工档案' },
      ...((person.trace || []).length > 1 ? [{ type: 'trace', trace: person.trace, history: person.history || [] }] : [{ type: 'text', text: '每月记录一次六项能力，满两个月后在这里画出成长曲线。', muted: true }]),
      ...(books.length ? [{ type: 'lines', title: '参与的作品', items: books.map((book: any) => ['《' + book.name + '》', core.dateText(book.released) + '发售 · 口碑 ' + book.reviewScore.toFixed(0)]) }] : []),
      ...((person.history || []).length ? [{ type: 'lines', title: '经历', items: [...person.history].reverse().slice(0, 12).map((item: any) => [core.dateText(item.day), item.text]) }] : []),
    ]
  };
}

// Pick an ability, then a stronger colleague on the same project to bring it up.
function mentorMenu(state: any, id: string) {
  const person = state.staff.find((item: any) => item.id === id);
  if (!person) return { title: '带教', blocks: [{ type: 'text', text: '员工不存在。' }] };
  // Every ability is listed, strongest first, so the player sees why an ability has nobody to learn from.
  const options = core.mentorOptions(state, person).sort((left: any, right: any) => person.abilities[right.ability] - person.abilities[left.ability]);
  const blocks: any[] = [];
  const missing: string[] = [];
  for (const option of options) {
    const name = core.ABILITIES.find(item => item.key === option.ability)?.name;
    if (!option.mentors.length) { missing.push(name + ' ' + Math.round(person.abilities[option.ability])); continue; }
    blocks.push({ type: 'section', title: name + ' · 现在 ' + Math.round(person.abilities[option.ability]) });
    blocks.push({ type: 'choices', items: option.mentors.slice(0, 3).map((mentor: any) => {
      const gap = mentor.abilities[option.ability] - person.abilities[option.ability];
      const monthly = Math.min(gap, 30 * core.mentorDaily(gap));
      return { text: mentor.name + ' · ' + name + ' ' + Math.round(mentor.abilities[option.ability]), detail: '第一个月约 +' + monthly.toFixed(1), action: 'mentor', data: { id: person.id, mentor: mentor.id, ability: option.ability } };
    }) });
  }
  if (missing.length) blocks.push({ type: 'text', text: '同一项目里没人比' + person.name + '强：' + missing.join('、') + '。', muted: true });
  return { title: '找人带' + person.name, blocks };
}

// Named leads at rival studios, and what it would take to bring one over.
function talentsMenu(state: any) {
  const list = (state.talents || []).filter((talent: any) => talent.status === 'employed' || talent.status === 'free');
  return {
    title: '猎头',
    blocks: [
      { type: 'choices', items: list.map((talent: any) => {
        const offer = core.poachOffer(state, talent.id, 1);
        const ability = core.ABILITIES.find(item => item.key === talent.primary)?.name;
        const work = core.talentWork(state, talent);
        const free = talent.status === 'free';
        return {
          text: talent.name + ' · ' + core.ROLES[talent.role].name + (free ? ' · 自由身' : ''),
          detail: (free ? '正在找新东家 · 离职 ' + (state.day - talent.since) + ' 天' : talent.studioName) + (work ? ' · 代表作《' + work + '》' : '') + '\n' + ability + ' ' + talent.abilities[talent.primary] + ' · 中档出价成功率 ' + Math.round(offer.chance * 100) + '%',
          action: 'menu', data: { menu: 'talent', id: talent.id }, tag: offer.available ? '' : '暂不可谈'
        };
      }) }
    ]
  };
}

function talentMenu(state: any, id: string) {
  const talent = (state.talents || []).find((item: any) => item.id === id);
  if (!talent) return { title: '名人', blocks: [{ type: 'text', text: '没有找到这个人。' }] };
  const offers = core.POACH_BIDS.map((_: number, index: number) => core.poachOffer(state, id, index));
  const work = core.talentWork(state, talent);
  return {
    title: talent.name,
    blocks: [
      { type: 'ability-radar', abilities: talent.abilities },
      { type: 'lines', items: [['岗位', core.ROLES[talent.role].name], ['现在', talent.status === 'employed' ? talent.studioName : talent.status === 'free' ? '正在找新东家' : '已加入本社'], ['代表作', work ? '《' + work + '》' : '—']] },
      ...(offers[0].reason ? [{ type: 'note', icon: 'Lock', text: offers[0].reason + '。' }] : []),
      { type: 'choices', items: offers.map((offer: any, index: number) => ({ text: '出价 ' + core.POACH_BIDS[index] + ' 倍 · 月薪 ' + money(offer.wage), detail: '成功率 ' + Math.round(offer.chance * 100) + '% · 猎头费 ' + money(offer.fee) + '（失败不退）', action: 'poach', data: { id, bid: index }, disabled: !offer.available })) },
      { type: 'text', text: '月薪一旦谈定就不会再变，是长期成本。入职 30 天内需要磨合。', muted: true }
    ]
  };
}

function candidateMenu(state: any, id: string) {
  const person: any = Object.values(state.candidates).flatMap((pool: any) => pool.people).find((item: any) => item.id === id);
  if (!person) return { title: '候选人', blocks: [{ type: 'text', text: '这份简历已经过期。' }] };
  const reasons = core.hireReasons(state, id);
  return {
    title: person.name,
    blocks: [
      { type: 'avatar', art: core.artOf(person), text: core.ROLES[person.role].name + '候选人' + (person.fame ? ' · 名人' : '') },
      { type: 'ability-radar', abilities: person.abilities },
      { type: 'lines', items: [['岗位', core.ROLES[person.role].name], ['潜力', core.potentialBand(person), potentialTone(core.potentialBand(person))], ['月薪', money(person.wage)], ['工作速度', String(person.speed)]] },
      ...(person.fame ? [{ type: 'note', icon: 'Star', text: '行业名人，入职前 30 天需要磨合。' + (core.conditionText(person) ? ' 附带条件：' + core.conditionText(person) : '') + (person.story ? ' 还记得吗？' + person.story : '') }] : []),
      ...(core.personTags(person).length ? [{ type: 'tags', items: core.personTags(person) }] : []),
      { type: 'buttons', anchor: 'hire', items: [{ text: person.hired ? '已录用' : '录用 · 月薪 ' + money(person.wage), action: 'hire', icon: 'UserPlus', data: { id: person.id }, disabled: reasons.length > 0, help: reasons.join('\n'), helpTitle: '暂时不能录用', helpKey: 'hire:' + person.id }] }
    ]
  };
}

function dismissMenu(state: any, id: string) {
  const person = state.staff.find((item: any) => item.id === id);
  if (!person) return { title: '裁员', blocks: [{ type: 'text', text: '员工不存在。' }] };
  const years = Math.max(0, Math.floor((state.day - person.joined) / 360));
  return {
    title: '裁掉 ' + person.name,
    blocks: [
      { type: 'lines', items: [['月薪', money(person.wage)], ['服务年数', String(years)], ['遣散费（N+1）', money(person.wage * (years + 1))]] },
      { type: 'text', text: '被裁的人不会回来，在职同事也会受到影响。' },
      { type: 'buttons', items: [{ text: '确认裁员 · ' + money(person.wage * (years + 1)), action: 'dismiss', data: { id }, disabled: state.cash < person.wage * (years + 1) }] }
    ]
  };
}

// The library shows the highest completed tier and the progress of the next tier.
function brickOf(state: any, line: string, extra: any = {}) {
  const module = core.MODULES[line];
  const info = core.lineInfo(state, line);
  const locked = !core.moduleOpen(state, line);
  const tiers = info.top > 1;
  const detail = locked ? '还没学会，做游戏的过程中会解锁'
    : info.level ? (tiers ? info.level + ' 级 · ' : '') + '用过 ' + info.uses + ' 次 · 质量 ' + Math.round(info.quality) + (info.next > 0 ? ' · 下一级做了 ' + Math.round(info.next * 100) + '%' : '')
    : info.next > 0 ? '做了 ' + Math.round(info.next * 100) + '%' : '还没有';
  const tier = Math.max(1, info.level + (info.next > 0 ? 1 : 0));
  const metrics = (info.level || info.next > 0) ? core.moduleMetrics(state, core.partId(line, Math.min(core.lineTiers(line), tier))) : null;
  return {
    module: line, name: module.name, field: module.field,
    level: Math.max(1, info.level), status: info.level ? 'have' : info.next > 0.001 ? 'partial' : 'missing',
    progress: info.next, metrics,
    detail, note: module.desc, route: { menu: 'module', id: line }, actions: [], ...extra
  };
}

// What the player can do with a line from its card: build the next tier ahead of any title, rebuild the
// top tier to replace weak work, or license it to other studios. A line never built yet only offers its
// first tier — there is nothing to rebuild or to license.
function lineActions(state: any, line: string, info: any) {
  if (!core.moduleOpen(state, line)) return [];
  const out: any[] = [];
  const next = info.level + 1;
  if (next <= info.top) {
    if (core.scaleOpen(state, next - 1)) out.push({ text: '研发' + (info.top > 1 ? ' ' + next + ' 级' : ''), action: 'module-build', data: { line, level: next } });
    else out.push({ text: '研发 ' + next + ' 级', disabled: true, reason: core.SCALE_LOCKS[next - 1] });
  }
  if (info.level && (state.office >= core.LICENSE_OFFICE || info.licensed)) out.push({ text: info.licensed ? '收回授权' : '授权', action: 'license', data: { line, on: !info.licensed } });
  return out;
}

// Only the library lets a module be changed from its brick; every other brick is read-only.
const editableBrick = (state: any, line: string, extra: any = {}) => brickOf(state, line, { actions: lineActions(state, line, core.lineInfo(state, line)), ...extra });

// The module library, one page per axis, one brick per learned line. Grouping shelves into a second
// menu only produced a card named "人物素材库 · 像素" that opened a single almost identically named
// brick, so every line is shown directly: the name already says the style, and each card keeps its
// own colour instead of mixing two styles on one card.
function libraryMenu(state: any, id?: string) {
  // Tabs are the same axes the plan form lists, so a genre and a theme never share a page.
  const axes = core.AXES.filter((item: any) => core.axisOpen(state, item));
  const [tab] = String(id || '').split(':');
  const axis = axes.find((item: any) => item.key === tab) || axes.find((item: any) => item.field === tab) || axes[0];
  const tabs = { type: 'tabs', items: axes.map((item: any) => ({ text: item.name, route: { menu: 'library', id: item.key }, active: item === axis })) };
  // Only learned lines appear here: a locked line is not a choice yet, so showing it as a grey brick
  // would be indistinguishable from a learned line that simply has not been built.
  const lines = Object.keys(core.MODULES).filter(line => core.MODULES[line].axis === axis.key && core.moduleOpen(state, line));
  const score = (line: string) => { const info = core.lineInfo(state, line); return info.level + info.next; };
  const byLevel = (left: string, right: string) => score(right) - score(left);
  const blocks: any[] = [tabs, { type: 'bricks', items: [...lines].sort(byLevel).map(line => editableBrick(state, line)) }];
  return { title: '模块库', blocks };
}

// One module line: what it is, the scores it has reached, and what can be done with it.
function moduleMenu(state: any, line = '') {
  const module = core.MODULES[line];
  if (!module) return { title: '模块', blocks: [{ type: 'text', text: '没有找到这个模块。' }] };
  const info = core.lineInfo(state, line);
  const brick = brickOf(state, line);
  const blocks: any[] = [{ type: 'module-head', module: line, level: brick.level, status: brick.status, progress: brick.progress, text: module.desc }];
  if (!core.moduleOpen(state, line)) blocks.push({ type: 'text', text: '还没学会，做游戏的过程中会解锁。' });
  // A half-built module shows both the quality already reached and where the current crew would take it.
  const tier = Math.max(1, info.level + (info.next > 0 ? 1 : 0));
  const metrics = core.moduleMetrics(state, core.partId(line, Math.min(core.lineTiers(line), tier)));
  if (info.level || info.next > 0) blocks.push({ type: 'module-bars', metrics });
  if (info.level || info.next > 0) blocks.push({ type: 'lines', items: [['等级', info.level + ' / ' + info.top + ' 级' + (info.next > 0 ? '（下一级 ' + Math.round(info.next * 100) + '%）' : '')], ['质量', String(Math.round(info.quality))], ['首次来自', info.first ? '《' + info.first + '》' : '—'], ['用过', info.uses + ' 次'], ['未修缺陷', info.defects + ' 项'], ['标签', (module.tags || []).join('、') || '—']] });
  const actions = lineActions(state, line, info);
  if (actions.length) blocks.push({ type: 'buttons', columns: 2, items: actions });
  return { title: module.name, blocks };
}

function financeMenu(state: any, onlineRankings: boolean, canClub = false) {
  const ledger = state.ledger;
  const rating = core.ratingOf(state);
  const wins = state.awards.filter((award: any) => award.own).length;
  const nextOffice = core.OFFICES[state.office + 1];
  const moveCost = core.moveCost(state);
  return {
    title: '公司',
    blocks: [
      { type: 'lines', items: [['现金', money(state.cash)], ['本月收入', money(ledger.income)], ['本月已开支', money(monthSpent(state))], ['月开支（整月 · 工资 + 房租）', money(core.monthlyCost(state))], ['其中已累计应付', money(state.accrued)]] },
      // Wages and rent accrue one day at a time, so a month with a mid-month hire, dismissal, raise or
      // move settles short of the full-month figure — that is the bill, not a calculation error.
      { type: 'section', title: '办公室' },
      { type: 'lines', items: [['现在', core.OFFICES[state.office].name + ' · ' + core.seats(state) + ' 个工位 · 月租 ' + money(core.OFFICES[state.office].rent)], ...(nextOffice ? [['下一档', nextOffice.name + ' · ' + nextOffice.seats + ' 个工位 · 月租 ' + money(nextOffice.rent)]] : [])] },
      ...(nextOffice && moveCost !== null ? [{ type: 'buttons', anchor: 'move', items: [{ text: (state.office <= 1 ? '搬进' : '扩建为') + nextOffice.name + (moveCost ? ' · ' + money(moveCost) : ''), action: 'move', icon: 'Building2', disabled: state.cash < moveCost }] }, { type: 'text', text: '搬家费 ' + money(moveCost) + '，之后月开支约 ' + money(core.monthlyCost(state) - core.OFFICES[state.office].rent + nextOffice.rent) + '。', muted: true }] : nextOffice ? [{ type: 'text', text: '交付委托后会租下' + nextOffice.name + '。', muted: true }] : [{ type: 'text', text: '已经是最大的办公室了。', muted: true }]),
      { type: 'actions', items: [
        { text: core.STAR_MARKS[rating.tier] + ' ' + core.STAR_NAMES[rating.tier] + '工作室 · 评级 ' + Math.round(rating.published) + ' 分', detail: core.RATING_MEDIA + (rating.watch ? '已列入观察名单' : '每季度评级') + ' · ' + core.dueText(state, rating.next), icon: 'Award', action: 'menu', data: { menu: 'rating' }, tag: rating.watch ? '观察' : '' },
        { text: '模块库', detail: Object.keys(core.MODULES).filter(line => core.lineInfo(state, line).level).length + ' 个已有模块 · 玩法、技术、美术、音乐' + (Object.keys(state.licenses || {}).length ? ' · 授权中 ' + Object.keys(state.licenses).length + ' 个' : ''), icon: 'Wrench', action: 'menu', data: { menu: 'library' }, anchor: 'library' },
        { text: '成就', detail: core.achievementsOf(state).count + ' / ' + core.ACHIEVEMENTS.length + ' · 里程碑与荣誉', icon: 'Trophy', action: 'menu', data: { menu: 'achievements' } },
        ...(onlineRankings ? [{ text: '排行榜', detail: '', icon: 'ChartNoAxesCombined', action: 'menu', data: { menu: 'player-rankings' } }] : []),
        { text: '行业与日历', detail: '榜单、对手、日历、新闻与评选。', icon: 'Newspaper', action: 'menu', data: { menu: 'industry' } },
        { text: '经营记录', detail: '月度账单与大事记。', icon: 'ScrollText', action: 'menu', data: { menu: 'history' } }
      ] },
      { type: 'section', title: '作品履历', help: '粉丝随作品销售、入榜和获奖增加；每次立项，新作会从粉丝里带来一部分初始关注。' },
      { type: 'lines', items: [['公司粉丝', number(Math.round(state.fans || 0)) + ' 人'], ['已发售作品', state.catalog.length + ' 部'], ['年度获奖', wins + ' 次']] },
      ...(state.catalog.length ? [{ type: 'catalog' }] : []),
      ...(canClub ? [{ type: 'buttons', items: [{ text: '玩家社区', action: 'game-club', icon: 'Users', anchor: 'game-club' }] }] : []),
      { type: 'section', title: '存档与设置' },
      { type: 'buttons', columns: 3, items: [
        { text: '存档管理', action: 'menu', data: { menu: 'slots' } },
        { text: '新游戏', action: 'menu', data: { menu: 'new-slot-confirm' } },
        { text: '重新创业', action: 'menu', data: { menu: 'restart' } }
      ] },
      { type: 'toggle', text: '音效', value: state.sound, action: 'sound' },
      // The build number lives here instead of on the studio header: it is a "which build am I on"
      // question you ask once, not something worth a line of the main screen every session.
      { type: 'foot', text: '版本 v' + core.VERSION }
    ]
  };
}

const rankNames: Record<core.StudioRecord, string> = { funds: '总资金', bestTitle: '单作最大盈利', days: '创业天数', achievements: '成就数' };
const periodNames: Record<string, string> = { week: '周榜', month: '月榜', all: '总榜' };

function rankValue(record: core.StudioRecord, score: number) {
  return record === 'days' ? number(score) + ' 天' : record === 'achievements' ? number(score) + ' 个' : money(score);
}

export function playerRankingMenu(record: core.StudioRecord, period: string, scores: Record<core.StudioRecord, number | null>,
    snapshot: { rows: { rank: number; nickname: string | null; score: number }[]; mine: { status: string; rank: number | null; score: number | null } } | null,
    failed: boolean) {
  const score = scores[record];
  const mine = snapshot?.mine;
  const rank = mine?.status === 'EXACT' && mine.score !== null ? '第 ' + mine.rank + ' 名'
    : mine?.status === 'OVER_LIMIT' ? '500+' : snapshot ? '未上榜' : '—';
  return { title: '排行榜', blocks: [
    { type: 'help', title: '榜单规则', text: '总资金取每天现金的最高值；单作最大盈利取已发售作品里回款减投入最高的一部；创业天数只计已走完的游戏日；成就数是本局已解锁的成就。周榜每周一、月榜每月 1 日重新开始。' },
    { type: 'segments', items: Object.entries(periodNames).map(([key, text]) => ({
      text, active: key === period, action: 'rank-period', data: { period: key }
    })) },
    { type: 'segments', items: Object.entries(rankNames).map(([key, text]) => ({
      text, active: key === record, action: 'rank-tab', data: { record: key }
    })) },
    { type: 'stats', tone: 'plain', items: [['我的名次', rank], ['本局最佳', score === null ? '—' : rankValue(record, score)]] },
    { type: 'section', title: periodNames[period] || '总榜' },
    ...(failed ? [
      { type: 'text', text: '暂时无法读取排行榜。', muted: true },
      { type: 'buttons', items: [{ text: '重试', icon: 'RotateCcw', action: 'rank-retry' }] }
    ] : !snapshot ? [{ type: 'text', text: '排行榜加载中…', muted: true }]
      : snapshot.rows.length ? [{ type: 'lines', lazy: true, items: snapshot.rows.map(row => [
        row.rank + '  ' + Array.from(row.nickname?.trim() || '小红书玩家').slice(0, 12).join(''), rankValue(record, row.score)
      ]) }] : [{ type: 'text', text: '本榜暂无成绩。', muted: true }])
  ] };
}

function historyMenu(state: any) {
  return { title: '经营记录', blocks: [] };
}

// Save slots are read by the UI layer (they live in device storage), so the menu only receives their
// summaries. Keeping the page here means it renders exactly like every other menu.
function slotOf(slots: any[], id: any) {
  return slots.find((slot: any) => String(slot.id) === String(id)) || null;
}

function slotsMenu(slots: any[]) {
  const full = slots.length >= core.SAVE_SLOT_LIMIT;
  return {
    title: '存档',
    blocks: [
      { type: 'text', text: '最多保留 ' + core.SAVE_SLOT_LIMIT + ' 个存档；切换、删除或新建前会先保存当前进度。', muted: true },
      { type: 'actions', items: slots.map(slot => ({
        text: '存档 ' + slot.index + ' · ' + (slot.error ? '读取失败' : slot.empty ? '空白存档' : slot.company),
        detail: slot.error ? '这份存档读不出来，可以删掉腾出位置' : slot.empty ? '还没有成立工作室' : core.dateText(slot.day) + ' · ' + money(slot.cash) + ' · 发售 ' + slot.works + ' 部 · ' + slot.staff + ' 名员工',
        icon: slot.active ? 'Play' : 'ScrollText',
        tag: slot.active ? '当前' : '',
        action: 'menu', data: { menu: 'slot', id: String(slot.id) }
      })) },
      { type: 'buttons', columns: 2, items: [
        { text: '新游戏', action: 'menu', data: { menu: 'new-slot-confirm' }, disabled: full },
        { text: '返回公司', action: 'menu', data: { menu: 'finance' } }
      ] },
      { type: 'text', text: full ? '存档已满，先删除一个才能开新游戏。' : '还能新建 ' + (core.SAVE_SLOT_LIMIT - slots.length) + ' 个存档。', muted: true }
    ]
  };
}

function newSlotConfirmMenu(slots: any[]) {
  const full = slots.length >= core.SAVE_SLOT_LIMIT;
  return {
    title: '开一局新游戏？',
    blocks: [
      { type: 'note', icon: 'Sparkles', text: full ? '存档已满，先到「存档管理」删除一个存档，才能开新游戏。' : '会新建一个存档，当前进度先自动保存、不会被覆盖。新游戏从给工作室起名字开始。' },
      { type: 'buttons', items: [
        { text: '开始新游戏', action: 'new-slot', disabled: full },
        { text: '取消，返回公司', action: 'menu', data: { menu: 'finance' } },
        { text: '看看所有存档', action: 'menu', data: { menu: 'slots' } }
      ] }
    ]
  };
}

function slotMenu(slots: any[], id: any) {
  const slot = slotOf(slots, id);
  if (!slot) return { title: '存档不存在', blocks: [
    { type: 'text', text: '这份存档已经不在列表里了。', muted: true },
    { type: 'buttons', items: [{ text: '返回存档列表', action: 'menu', data: { menu: 'slots' } }] }
  ] };
  return {
    title: '存档 ' + slot.index,
    blocks: [
      ...(slot.empty || slot.error ? [] : [{ type: 'lines', title: slot.company, items: [
        ['游戏内日期', core.dateText(slot.day)],
        ['现金', money(slot.cash)],
        ['已发售作品', slot.works + ' 部'],
        ['团队', slot.staff + ' 人']
      ] }]),
      { type: 'note', icon: 'Star', text: slot.error ? '这份存档无法读取，删除后可以腾出位置。' : slot.empty ? '这份存档还没成立工作室，加载后从起名开始。' : '加载前会先保存当前进度，然后切到这份存档，时间保持暂停。' },
      { type: 'buttons', items: [
        { text: slot.active ? '正在游玩' : '加载此存档', action: 'load-slot', data: { id: String(slot.id) }, disabled: slot.active || slot.error },
        { text: slot.active ? '当前存档不能删除' : '删除此存档', action: 'menu', data: { menu: 'slot-delete', id: String(slot.id) }, disabled: slot.active },
        { text: '返回存档列表', action: 'menu', data: { menu: 'slots' } }
      ] }
    ]
  };
}

function slotDeleteMenu(slots: any[], id: any) {
  const slot = slotOf(slots, id);
  return { title: '删除存档？', blocks: [
    { type: 'note', icon: 'Lock', text: '存档 ' + (slot ? slot.index : '?') + '（' + (slot && slot.company ? slot.company : '空白存档') + '）的公司、员工、作品和经营记录都会清空，无法撤销。' },
    { type: 'buttons', items: [
      { text: '确认删除', action: 'delete-slot', data: { id: String(id) } },
      { text: '取消，返回', action: 'menu', data: { menu: 'slot', id: String(id) } }
    ] }
  ] };
}

function rankText(ranks: any) {
  if (!ranks) return '首周结束后公布';
  return core.TIERS.map((tier: any, level: number) => tier.name + ' ' + ranks[level]).join(' · ');
}

function exhibitionsMenu(state: any) {
  const blocks: any[] = [];
  for (const entry of [...state.exhibitions].reverse()) {
    blocks.push({ type: 'section', title: core.dateText(entry.day) + ' · ' + core.TIERS[entry.tier ?? 0].expo + ' · 《' + entry.name + '》' });
    if (!entry.result) blocks.push({ type: 'text', text: '已报名，等待展会。期间继续完善会影响名次。' });
    else {
      blocks.push({ type: 'note', icon: 'Megaphone', text: entry.result.media + '：第 ' + entry.result.rank + ' 名，获得 ' + number(entry.result.followers) + ' 人关注。' });
      blocks.push({ type: 'text', text: entry.result.gap });
      blocks.push({ type: 'lines', items: entry.result.ranking.map((item: any, index: number) => [(index + 1) + '. ' + item.name, item.score.toFixed(1)]) });
    }
  }
  if (!state.exhibitions.length) blocks.push({ type: 'text', text: '尚未参加展会。' });
  return { title: '展会与媒体', blocks };
}

// The industry page: charts, rival studios, announced release dates, news and awards. It opens on the
// level the company currently pays attention to; every level stays one tap away.
function industryMenu(state: any, id?: string) {
  const focus = state.focus || 0;
  // An empty id means "the page as the player left it": it opens on 行情, the tab that answers "what is
  // hot right now". Every other tab is still one tap away.
  const [tabText = '', kind = 'first', levelText] = String(id || '').split(':');
  const tab = tabText || 'market';
  const level = levelText === undefined || levelText === '' ? focus : Number(levelText) || 0;
  // 行情 has no tier or list mode of its own, so it gets a bare id: the tier/list segments that every
  // other tab carries used to land where 行情 expects an option name and hid every line of the chart.
  const route = (nextTab: string, nextKind = kind, nextLevel = level) => nextTab === 'market'
    ? { menu: 'industry', id: 'market' }
    : { menu: 'industry', id: nextTab + ':' + nextKind + ':' + nextLevel };
  const blocks: any[] = [
    { type: 'tabs', items: [['board', '榜单'], ['market', '行情'], ['rivals', '对手'], ['schedule', '日历'], ['news', '新闻'], ['awards', '评选']].map(([key, text]) => ({ text, route: route(key), active: key === tab })) }
  ];
  if (tab === 'market') return { title: '行业', blocks: [...blocks, ...marketBlocks(state, id)] };
  const levelTabs = { type: 'tabs', items: core.TIERS.map((tier: any, index: number) => ({ text: tier.name + (index === focus ? ' · 关注' : ''), route: route(tab, kind, index), active: index === level })) };
  const rivalChoice = (name: string, detail: string, studioId: string | null, own = false) => ({ text: name, detail, action: studioId ? 'menu' : 'none', data: studioId ? { menu: 'rival', id: studioId } : {}, tag: own ? '本社' : '' });
  if (tab === 'board') {
    blocks.push({ type: 'tabs', items: [['first', '首周榜'], ['total', '累计榜']].map(([key, text]) => ({ text, route: route('board', key), active: key === kind })) }, levelTabs);
    blocks.push({ type: 'text', text: kind === 'first' ? '近一年发售作品的首周销量，名次在首周结束时定下。' : '历年作品的累计销量，每月结算。', muted: true });
    const chart = core.chartOf(state, kind, level);
    if (!chart.length) blocks.push({ type: 'text', text: '暂无作品。' });
    else blocks.push({ type: 'choices', items: chart.map((entry: any) => rivalChoice(entry.rank + '. ' + entry.name, entry.studio + ' · ' + number(entry.units) + ' 份' + ((entry.tags || []).length ? '\n' + entry.tags.join(' · ') : ''), entry.studioId, entry.own)) });
  } else if (tab === 'rivals') {
    const live = state.rivals.filter((studio: any) => studio.closed === null);
    const order = [...live.filter((studio: any) => studio.tier === focus), ...live.filter((studio: any) => studio.tier !== focus)];
    blocks.push({ type: 'text', text: '有档案的对手工作室，当前关注的范围在前。点开查看历年作品与交锋记录。', muted: true });
    blocks.push({ type: 'choices', items: order.map((studio: any) => {
      const profile = core.rivalProfile(state, studio.id);
      const latest = profile?.works.find((work: any) => work.released <= state.day);
      return rivalChoice(studio.name, core.TIERS[studio.tier].name + ' · 擅长' + core.typeWord(studio.type) + '类 · 势头' + profile?.trend + (latest ? '\n近作《' + latest.name + '》' : ''), studio.id);
    }) });
    const closed = state.rivals.filter((studio: any) => studio.closed !== null);
    if (closed.length) blocks.push({ type: 'text', text: '已解散：' + closed.map((studio: any) => studio.name).join('、'), muted: true });
  } else if (tab === 'schedule') {
    const calendar = core.calendarOf(state);
    blocks.push({ type: 'text', text: '同一周发售的作品会分流首发关注。', muted: true });
    if (!calendar.length) blocks.push({ type: 'text', text: '近期没有安排。' });
    else blocks.push({ type: 'choices', items: calendar.map((item: any) => ({
      text: (item.day === state.day ? '今天' : '还有 ' + (item.day - state.day) + ' 天') + ' · ' + item.title,
      detail: item.detail,
      action: item.route ? 'menu' : 'none', data: item.route || {},
      tag: item.own ? '本社' : { expo: '展会', awards: '评选', rating: '', release: '' }[item.kind as string] || ''
    })) });
  } else if (tab === 'news') {
    const list = core.newsFor(state).slice(0, 30);
    blocks.push({ type: 'text', text: '主要报道' + core.TIERS[focus].name + '范围的动态（由公司星级决定），更高范围只报头条。', muted: true });
    if (!list.length) blocks.push({ type: 'text', text: '暂时没有新闻。' });
    else blocks.push({ type: 'choices', items: list.map((item: any) => rivalChoice(item.title, core.dateText(item.day) + (item.text ? ' · ' + item.text : ''), item.studio, item.own)) });
  } else {
    blocks.push(levelTabs);
    const awards = [...state.awards].reverse().filter((award: any) => (award.tier ?? 1) === level).slice(0, 9);
    if (!awards.length) blocks.push({ type: 'text', text: '这一届还没有评选结果。', muted: true });
    for (const award of awards) {
      blocks.push({ type: 'section', title: '第 ' + award.year + ' 年 · ' + award.category });
      blocks.push({ type: 'note', icon: 'Trophy', text: award.winner + (award.own ? ' · 本社获奖，粉丝增加' : ' 获奖') });
      blocks.push({ type: 'lines', items: award.ranking.slice(0, 5).map((entry: any, index: number) => [(index + 1) + '. ' + entry.name, Number(entry.score).toFixed(1)]) });
    }
  }
  return { title: '行业', blocks };
}

// The chart shows recent market demand for each option. The legend filters to one line.
const HEAT_CHART_DAYS = 90;
const OPTION_COLORS = ['#c8574f', '#4a6d8c', '#d39a1e', '#2f9a8a', '#8a5bb0', '#6b8e3d', '#b5547f', '#3f7f9e', '#a8742f', '#5b6770'];
export function marketChartData(state: any, groupKey = '', rawTag = '', draft?: any) {
  const groups = core.heatGroups(state, draft);
  const group = groups.find(item => item.key === groupKey) || groups.find(item => item.key === state.marketCycle?.focus) || groups[0];
  if (!group) return null;
  const tag = group.options.some(option => option.tag === rawTag) ? rawTag : '';
  const end = state.day;
  const firstDay = state.heatLog?.[0]?.day ?? end;
  const start = Math.max(end - HEAT_CHART_DAYS, Math.min(firstDay, end - 14));
  const fromLabel = end - start === HEAT_CHART_DAYS ? '三个月前' : start <= 1 ? '开业' : (end - start) + '天前';
  const lines = group.options.map((option, index) => ({
    ...option, color: OPTION_COLORS[index % OPTION_COLORS.length], series: core.heatSeries(state, option.tag, start), shown: !tag || tag === option.tag
  }));
  return { groups, group, tag, lines, start, end, fromLabel };
}
function marketBlocks(state: any, id?: string) {
  const [, groupText = '', rawTag = ''] = String(id || '').split(':');
  const data = marketChartData(state, groupText, rawTag);
  if (!data) return [{ type: 'text', text: '解锁模块后可查看行情。', muted: true }];
  const route = (key: string, nextTag: string) => ({ menu: 'industry', id: ['market', key, nextTag].join(':') });
  return [
    ...(data.groups.length > 1 ? [{ type: 'tabs', items: data.groups.map((item: any) => ({ text: item.name, route: route(item.key, ''), active: item.key === data.group.key })) }] : []),
    { type: 'heat', lines: data.lines, start: data.start, end: data.end, fromLabel: data.fromLabel, legend: data.lines.map(line => ({ text: line.name, color: line.color, active: line.tag === data.tag, route: route(data.group.key, line.tag === data.tag ? '' : line.tag) })) }
  ];
}

function rivalMenu(state: any, id: string) {
  const profile = core.rivalProfile(state, id);
  if (!profile) return { title: '对手', blocks: [{ type: 'text', text: '没有找到这家工作室。' }] };
  const { studio, works, ranks, clashes, trend } = profile;
  const rankOf = (work: any) => ranks.find((item: any) => item.work.id === work.id)?.rank;
  return {
    title: studio.name,
    blocks: [
      { type: 'lines', items: [['层级', core.TIERS[studio.tier].name], ['擅长', core.typeWord(studio.type) + '类'], ['势头', trend], ['状态', studio.closed !== null ? core.dateText(studio.closed) + '解散' : '经营中'], ['作品数', String(works.filter((work: any) => work.released <= state.day).length)]] },
      { type: 'section', title: '作品' },
      ...(works.length ? [{ type: 'lines', items: works.slice(0, 12).map((work: any) => ['《' + work.name + '》', work.released > state.day ? '定档 · ' + core.dueText(state, work.released) : core.dateText(work.released) + ' · 首周 ' + number(work.firstWeek) + ' 份' + (rankOf(work) ? ' · ' + core.TIERS[work.tier].name + '第 ' + rankOf(work) + ' 名' : '')]) }] : [{ type: 'text', text: '还没有作品。' }]),
      { type: 'section', title: '和本社的交锋' },
      ...(clashes.length ? [{ type: 'lines', items: clashes.map((item: any) => ['《' + item.work.name + '》 vs 《' + item.book.name + '》', '首周 ' + number(item.work.firstWeek) + ' : ' + number(item.book.firstWeek || 0)]) }] : [{ type: 'text', text: '还没有同周发售过。', muted: true }])
    ]
  };
}

// Tutorial step for the current screen. `ack` explains an area and waits for "知道了"; `tap` introduces a
// control and counts as seen once the player presses it; neither means "press the highlighted control".
export type GuideStep = { anchor: string; text: string; ack?: string; tap?: string; tapGroup?: string };

// One founder covers one trade and leaves the other blind. A programmer and a designer both ship
// games nobody wants to look at, so both pair with an artist; an artist pairs with a programmer.
// Reading the raw ability numbers instead kept answering "design" for a programmer, because design
// is the stat they score lowest on — but design is work they can still carry, visuals are not.
const PARTNER: any = { code: 'art', design: 'art', art: 'code' };

export function weakestRole(state: any) {
  const founder = state.staff[0];
  const open = Object.keys(core.ROLES).filter((role: string) => core.roleOpen(state, role));
  if (!founder) return open[0] || 'code';
  const partner = PARTNER[founder.role];
  if (partner && open.includes(partner)) return partner;
  let worst = open[0] || 'code';
  let low = 999;
  for (const role of open) {
    const keys = (core.ROLES[role].home || []).filter((key: string) => typeof founder.abilities?.[key] === 'number');
    if (!keys.length) continue;
    const value = Math.min(...keys.map((key: string) => founder.abilities[key]));
    if (value < low) { low = value; worst = role; }
  }
  return worst;
}

export function guide(state: any, route: any, playing: boolean, ui?: any): GuideStep | null {
  if (!state.company || state.tutorial.skipped) return null;
  return (guideOn(state) ? tutorialStep(state, route, playing, ui) : null) || unlockStep(state, route);
}

// Once-only notes for features the tutorial does not reach or that open later. Overtime is taught in
// order: the all-hands switch (including its cost), a forced tap into one person's card, that person's
// own switch, then the outing that clears the labels overtime caused. Later steps wait for earlier ones.
function unlockStep(state: any, route: any): GuideStep | null {
  const seen = state.tutorial.seen;
  const once = (key: string, anchor: string, text: string): GuideStep | null => seen[key] ? null : { anchor, text, ack: key };
  // Explain the project actually on screen. Sorting-first made a tip point at a button that belongs
  // to another project (or one that is not on this page at all) once several games run at once.
  const project = core.activeProject(state, route?.id) || core.projectOpen(state)[0];
  const demo = !!project?.checkpoints?.demo;
  if (!route) {
    if (state.event) return null;
    const steps: Array<() => GuideStep | null> = [
      () => state.staff.some((person: any) => person.stressTags.length) ? once('stressIntro', 'nav-team', '有人挂上了负面标签：「疲惫」拉低产出，「想走」每天可能提离职。先停掉加班，团队页还有别的办法。') : null,
      // Each part of the office is explained when it first has something to show.
      () => core.achievementsOf(state).count > 0 ? once('goal', 'shelf', '拿到第一个成就了：办公室里的奖杯架就是成就墙，点开看看公司要走的里程碑。') : null,
      () => state.reports.length ? once('money', 'finance', '第一次月结：月开支 = 工资 + 房租，按天累计、月底统一扣除。') : null,
      () => (state.rating?.history || []).length && !seen.scene ? once('sceneTier', 'tier', '媒体第一次给工作室评级了：星级铭牌显示这个评级，点开看分数怎么算。') : null,
      () => (state.awards.length || core.expoOpen(state)) && !seen.scene ? once('sceneBoard', 'board', '日历：' + (core.expoOpen(state) ? '展会、' : '') + '评选、评级和对手的发售日都在上面。') : null,
      () => core.expoOpen(state) ? once('expoOpen', 'nav-market', '团队满 ' + core.EXPO_STAFF + ' 人，展会开放了：在「市场」里报名，需要体验版，名次靠前能换来关注。') : null,
      () => state.catalog.length ? once('unlockWeb', 'nav-team', '已解锁：招聘网站、音频与测试岗位，以及中型作品。') : null,
      () => state.office >= 2 ? once('unlockOffice', 'nav-team', '搬进正式办公室了：多了「行业推荐」和「猎头」，立项也能选大型作品，做好的模块还能授权给同行。') : null,
      () => state.office >= 4 ? once('unlockHuge', 'nav-team', '搬进写字楼整层了：立项可以选超大型作品，做好回报最大，做砸也亏得最多。') : null
    ];
    for (const step of steps) { const result = step(); if (result) return result; }
    return null;
  }
  switch (route.menu) {
    case 'team': {
      if (!state.staff.some((person: any) => !person.founder)) return null;
      if (!seen.overtimeAllIntro) return once('overtimeAllIntro', 'overtime-all', '全员加班：一键让所有人加班，' + core.OVERTIME_TEXT + '。还会累积「疲惫」「想走」负面标签，加班越久越容易。');
      // Saves that already learned the personal switch skip the new forced tap, so the next thing
      // they see is still the outing note rather than a lesson they have clearly outgrown.
      if (!seen.overtimePersonTap && !seen.overtimeIntro) return { anchor: 'staff-0', text: '点一位成员看看：每个人也能单独设置加班。', tap: 'overtimePersonTap', tapGroup: 'staff' };
      if (seen.overtimeIntro) return once('outingIntro', 'outing-group', '负面标签只能靠团建清掉：1 / 3 / 5 天三档，天数越长越可能清掉；全队停工，次数要攒。');
      return null;
    }
    case 'person': {
      const person = state.staff.find((item: any) => item.id === route.id);
      if (!person || !seen.overtimeAllIntro) return null;
      return once('overtimeIntro', 'overtime', '这里可以只让这个人加班，开关就在下面，随时能关掉。')
        || (state.staff.length > 1 ? once('mentorIntro', 'mentor', '带教：能力强的同事能带他提高某一项，两人在同一项目才生效，产出都会变慢。') : null);
    }
    case 'market': return demo && core.expoOpen(state) ? once('expoIntro', 'exhibitions', '展会按日历举办，报名需要体验版：级别越高报名费越贵、对手越强，名次靠前能换来关注。') : null;
    case 'recruit': return core.channelOpen(state, 'web') ? once('recruitChannels', 'recruit-channels', '招聘网站开放了：不同渠道对应不同候选人，越往后能力越强、招聘费也越高。') : null;
    case 'book': {
      const book = state.catalog.find((item: any) => item.id === route.id);
      return book && book.reviewScore >= 70 ? once('sequelIntro', 'book-sequel', '口碑达到 70 分，解锁了「开发续作」：续作沿用原作玩法类型并继承部分关注，其余方向与模块等级可自由调整，但玩家期待更高。') : null;
    }
    case 'rating': return once('ratingIntro', 'rating', '媒体每季度评一次星级（最高五星），主要看最近三部作品的首周名次，其次是口碑；成绩下滑也会降星。');
    default: return null;
  }
}

function tutorialStep(state: any, route: any, playing: boolean, ui?: any): GuideStep | null {
  const seen = state.tutorial.seen;
  const project = core.activeProject(state, route?.id) || core.projectOpen(state)[0];
  const hasTeammate = state.staff.some((person: any) => !person.founder);
  const mateHe = core.pronoun(state.staff.find((person: any) => !person.founder));
  const complete = !!project && project.progress >= 100;
  const explain = (key: string, anchor: string, text: string): GuideStep | null => seen[key] ? null : { anchor, text, ack: key };
  const introduce = (key: string, anchor: string, text: string): GuideStep | null => seen[key] ? null : { anchor, text, tap: key };
  if (!route) {
    if (state.event) return { anchor: 'next', text: '有一个决定在等你，点这里查看。' };
    const steps: Array<() => GuideStep | null> = [
      () => project?.job && !seen.jobIntro ? explain('jobIntro', 'track', '你一个人在家里接了第一份委托：' + core.MODULES[project.job.module].name + '。做完有一笔报酬，这块模块也会留在你手里，之后做自己的游戏时直接用上。') : null,
      () => project?.job && !playing && !seen.clock ? { anchor: 'clock', text: '点这里开始时间，把委托做完。右边可以切换速度。', tap: 'clock' } : null,
      // After the opening job pays out, guide the player to the company page to rent their first office.
      () => project?.job ? null : !project && state.office === 0 && !state.catalog.length && !seen.moveHut ? { anchor: 'nav-finance', text: '委托做完了，拿到了启动资金！点「公司」，自己租下第一间工作室。', tap: 'moveHut' } : null,
      // The finished commission becomes a library entry: go and see it before starting a title.
      () => project?.job ? null : !project && state.office >= 1 && !state.catalog.length && !seen.moduleTour ? { anchor: 'nav-finance', text: '第一块模块做好了，收进公司的模块库：点「公司」看看它。', tap: 'moduleTour' } : null,
      // One tip for the first title, not an explanation followed by a second tap to the same place.
      () => project?.job ? null : !project && state.office >= 1 && !state.catalog.length && !seen.firstGame ? { anchor: 'nav-project', text: '工作室搬好了。点「项目」→「新项目」，做自己的第一款游戏；手里的模块会自动用上，缺的部分要自己做，也可以招人帮忙。', tap: 'firstGame' } : null,
      () => project?.job ? null : project && !seen.trackIntro ? explain('trackIntro', 'track', '进度条显示作品做了多少：原型能看雏形，体验版能试玩和发售，做满就能正式发售。') : null,
      () => project && !playing && !seen.clock ? { anchor: 'clock', text: '点这里开始时间，团队每天推进开发。右边可以切换速度。', tap: 'clock' } : null,
      () => project && !project.job && !seen.assign ? { anchor: 'nav-project', text: '作品需要有人去做：点「项目」，找到「调整分工」，把人分到各项工作上。', tap: 'navProject' } : null,
      // A hire is only useful against a short board, so the tip names the trade that covers the
      // founder's weakest ability instead of always saying "programmer". Tapping the tab is enough:
      // the condition must be satisfied by the very tap it asks for, or the tip can never be cleared.
      () => project && !project.job && project.progress >= 10 && !hasTeammate && !seen.navTeam ? { anchor: 'nav-team', text: '一个人也能做完首作，但一个人只能顾一头。点「团队」招一位' + core.ROLES[weakestRole(state)].name + '，' + core.ROLES[weakestRole(state)].task + '，进度会快很多。', tap: 'navTeam' } : null,
      // A new hire only covers their own trade by default. Teaching the habit of re-splitting the
      // work right after the first hire is the difference between a second pair of hands and a salary.
      () => project && seen.assign && hasTeammate && !seen.reassign && !project.released ? { anchor: 'nav-project', text: '新同事到岗了。' + mateHe + '默认只做自己最擅长的一项，点「项目」→「调整分工」，可以让' + mateHe + '多担几项。', tap: 'navReassign' } : null,
      // The radar only appears once a prototype exists, so its explanation has to wait for that moment
      // too — teaching six axes before they are on screen is a wall of words with nothing to point at.
      () => project?.checkpoints.prototype && !seen.dimensions ? { anchor: 'radar', text: '实线是现在的分数，虚线是按当前团队做完能到哪。', ack: 'dimensions' } : null,
      // "知道了" notes are optional everywhere, the main screen included: the highlighted control stays
      // live, so acting on it and dismissing the tip are both valid. Only the steps below are forced taps —
      // there, opening the page is the lesson itself.
      // The office is several entrances, not one: each is explained when it first has something to show.
      () => project?.checkpoints.demo && !seen.scene && state.office > 0 && !seen.sceneWork ? explain('sceneWork', 'work', '体验版做出来了：大屏幕上已经能看到上色的作品画面，点开是项目页。') : null,
      () => project?.checkpoints.demo && !seen.testing && !seen.navTesting ? { anchor: 'nav-project', text: '体验版完成：点「项目」，在里面打开「试玩」，先招一批玩家来找缺陷。', tap: 'navTesting' } : null,
      // Optional tip: 市场 stays live under the highlight, 知道了 dismisses it. Keep this an ack step —
      // a forced tap removes the 知道了 button and makes promoting feel compulsory.
      () => project?.test && !seen.promote && !project.promoted ? explain('promote', 'nav-market', '试玩之后可以去「市场」投推广：共五档，可以分几次追加到更高一档，投入后马上看到带来了多少关注。') : null,
      () => project?.test && !seen.defects ? explain('defects', 'stat-defects', '待修缺陷是测试和玩家发现、还没修的问题。员工负责的工作做满后自动消耗工时修复；没测到的缺陷会在发售后被玩家发现。') : null,
      () => complete && !project.released ? explain('launchBook', 'nav-project', '各评分项都做满了。想发售时在「项目」里正式发售，也可以继续返工提高评分。') : null,
      () => !project && state.catalog.length === 1 && !seen.bookDiagnosis && !seen.navReview ? { anchor: 'nav-finance', text: '首作已发售。点「公司」，在作品履历里打开它看看复盘：赢在哪、下一作怎么改。', tap: 'navReview' } : null
    ];
    for (const step of steps) { const result = step(); if (result) return result; }
    return null;
  }
  switch (route.menu) {
    case 'event': {
      const released = state.event?.id === 'release' ? state.catalog.find((book: any) => book.id === state.lastRelease) : null;
      if (released?.tutorial && !seen.firstReleasePayout) return explain('firstReleasePayout', 'payout', '这里是首日到账与预计总回款。');
      if (released?.tutorial && !seen.firstReviewTap) return { anchor: 'review', text: '点「查看首作复盘」，看看本作复盘。', tap: 'firstReviewTap' };
      return null;
    }
    case 'book': {
      const book = state.catalog.find((item: any) => item.id === route.id);
      if (book?.tutorial) {
        if (!seen.bookStats) return explain('bookStats', 'book-stats', '这里是累计回款、投入与预计总回款。');
        if ((book.review?.diagnosis || []).length && !seen.bookDiagnosis) return explain('bookDiagnosis', 'book-diagnosis', '这四格一眼看清本作赢在哪、输在哪：质量、体量、宣发和行情。');
        if ((book.review?.reasons || []).length && !seen.bookReasons) return explain('bookReasons', 'book-reasons', '这里按同等投入排出了最划算的改法，下一作照着补短板或调策略，赚得会明显更多。');
        if ((book.leanDetail || []).length && !seen.bookMarket) return explain('bookMarket', 'book-market', '这里记着发售时各方向赶上的行情冷热和综合需求，下一作立项前先看历史行情，尽量避开冷门。');
        if (book.promo && !seen.bookPromo) return explain('bookPromo', 'book-promo', '这里核对推广划不划算：对比共投入和比不投多卖的回款，决定下一作加档还是少投。');
      }
      return null;
    }
    case 'team': return hasTeammate ? null : { anchor: 'recruit', text: '招一位' + core.ROLES[weakestRole(state)].name + '，' + core.ROLES[weakestRole(state)].task + '。' };
    case 'finance':
      if (state.office === 0 && !project && !state.catalog.length && core.moveCost(state) !== null && !seen.moveHutTap) {
        return { anchor: 'move', text: '点「搬进' + core.OFFICES[1].name + '」租下你的第一间办公室：' + core.OFFICES[1].seats + ' 个工位，月租 ' + money(core.OFFICES[1].rent) + '，月底和工资一起结算。以后坐满了也在这里搬家。', tap: 'moveHutTap' };
      }
      if (!project && state.office >= 1 && !state.catalog.length && !seen.moduleLibrary) return { anchor: 'library', text: '这就是模块库：做好的模块会一直留在这里，以后立项直接复用。', tap: 'moduleLibrary' };
      return !project && state.catalog.length === 1 ? { anchor: 'book-0', text: '打开首作，看看复盘。', tap: 'reviewBook' } : null;
    case 'recruit': {
      if (hasTeammate) return null;
      const hasPosted = Object.keys(state.candidates || {}).length > 0;
      if (!seen.recruitCode) return explain('recruitCode', 'recruit-role-code', '程序：擅长流畅和深度，负责把游戏做顺手、系统做扎实。');
      if (!seen.recruitDesign) return explain('recruitDesign', 'recruit-role-design', '策划：擅长创意和深度，负责玩法点子与核心设计。');
      if (!seen.recruitArt) return explain('recruitArt', 'recruit-role-art', '美术：擅长画面，负责场景、角色与整体视觉表现。');
      if (!seen.recruitPost && !hasPosted) return explain('recruitPost', 'recruit', '选好岗位后点「发布招聘」花一点钱看一批候选人，也可以先切换别的岗位看看。');
      if (state.candidates[route.id] && !seen.recruitCandidates) return explain('recruitCandidates', 'candidates', '六项能力决定作品各项能做多好，速度决定开发进度，月薪越高开支越大。');
      return null;
    }
    case 'new-project': {
      if (state.catalog.length || project) return null;
      if (ui?.marketModal) {
        if (!seen.planMarketTheme && ui.marketModal.group !== 'theme') return { anchor: 'modal-group-theme', text: '点「题材」，对比不同题材最近的冷热走势。', tap: 'planMarketTheme' };
        if (!seen.planMarketCurve && ui.marketModal.group === 'theme') return explain('planMarketCurve', 'modal-heat', '这里展示各题材最近的冷热走势：线上行代表升温、下行代表退潮，可以结合工期判断发售时可能落在哪。');
        if (!seen.planMarketTag && ui.marketModal.group === 'theme') return { anchor: 'modal-legend-0', text: '点任意一个类别标签，可以单独看它的走势，再点一次恢复全部。看完关闭行情回到立项。', tap: 'planMarketTag', tapGroup: 'modal-legend' };
        return null;
      }
      if (!seen.planName) return explain('planName', 'plan-name', '这里是作品名字：从几个推荐名里选一个，点「换一批」可以换一组。');
      if (!seen.planTheme && !ui?.draft?.open?.theme) return { anchor: 'axis-theme', text: '点题材的「调整」，可以切换不同题材、或者调整模块等级。', tap: 'planTheme' };
      if (!seen.planLevel) return ui?.draft?.open?.theme
        ? explain('planLevel', 'plan-level', '每个模块都可以选等级：等级越高内容越丰富、市场越大，工作量也越多；2～4 级会在后续逐步开放。')
        : { anchor: 'axis-theme', text: '点题材的「调整」，展开看看模块等级。' };
      if (!seen.planMarketBtn) return { anchor: 'plan-market-btn', text: '点「查看历史行情」，看看最近市场上哪些方向更热门。', tap: 'planMarketBtn' };
      if (!seen.planRadar) return explain('planRadar', 'workload', '六项工作量显示每项各自要花多少单人时间，能看出这部作品最吃哪个岗位。');
      if (!seen.planEstimate) return explain('planEstimate', 'plan-preview', '这里按当前团队预估完成天数、成本和体量，帮你判断现金和工期扛不扛得住。');
      if (!seen.planSubmit) return explain('planSubmit', 'plan-submit', '都选好后点「确认立项」，项目就会开工。');
      return null;
    }
    case 'candidate': return hasTeammate ? null : { anchor: 'hire', text: '工资按在职天数累计，月底结算。满意就录用。' };
    case 'project':
      // With no running title the page is a choice. Force the tap onto 新项目 so the tutorial leads
      // into the setup form instead of stopping at the page it just opened.
      if (!project) return !state.catalog.length && !seen.newGame ? { anchor: 'new-game-0', text: '点「新项目」，选玩法和题材，开始第一款游戏。', tap: 'newGame', tapGroup: 'new-game' } : null;
      if (project.kind !== 'game') return null;
      // Before sending the player to the assignment page, show what the six rows are for. Stay with
      // what is on screen — work left and the estimated day — instead of systems taught later.
      if (!seen.dimensionsEta && !core.activeProject(state, route.id)?.released) return { anchor: 'project-dimensions', text: '这里是作品的六项：每格写着这一项预期还要几天做完，最慢的标成瓶颈。点开某一格能直接调整谁来做。', ack: 'dimensionsEta' };
      if (!seen.assign) return { anchor: 'assign', text: '点「调整分工」，把人分到各项工作上；没有人做的工作会一直停在原地。', tap: 'assignPage' };
      if (hasTeammate && !seen.reassign && !project.released) return { anchor: 'assign', text: '新同事还没安排上：点「调整分工」，看看' + mateHe + '现在做什么。', tap: 'assignPage' };
      if (project.checkpoints.demo && !seen.testing && !seen.testingEntry) return { anchor: 'testing', text: '点「试玩」，招一批玩家来找缺陷、听评价。', tap: 'testingEntry' };
      // Several buttons live on this page; once the trial build exists the useful one is the release.
      if (project.checkpoints.demo && !project.released && !seen.launchBook) return { anchor: 'launch', text: '体验版已经能卖了：做好准备后点这里发售，也可以继续制作、返工提高评分。', ack: 'launchBook' };
      return null;
    case 'assign': {
      if (!seen.assign) return { anchor: 'person-assign-0', text: '给每人挑工作，可以多选。一个人同时做几项，每天的时间会分摊到各项上，每项都慢一些；做不擅长的工作，评分也会低一些。', ack: 'assign' };
      if (hasTeammate && !seen.reassign) {
        const mate = state.staff.findIndex((person: any) => !person.founder);
        return { anchor: 'person-assign-' + Math.max(0, mate), text: '新同事默认只做' + mateHe + '最擅长的一项。也可以点其它工作让' + mateHe + '多担几项，做完会自动空出手。', ack: 'reassign' };
      }
      return null;
    }
    case 'testing': return seen.testing ? null : { anchor: 'tests', text: '花一点钱招玩家试玩：会碰到一些测试漏掉的缺陷，带来一些关注，还能看出关注的人里大约多少会买。可以试多轮，覆盖越高碰到的越少。', ack: 'testing' };
    case 'market':
      if (project && !project.promoted && !seen.promotions) return { anchor: 'promotions', text: '先投试水一档，看实际带来多少关注，再决定要不要追加到更高一档。不投也可以。', ack: 'promotions' };
      return null;
    default: return null;
  }
}
