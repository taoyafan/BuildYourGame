import { ITEM_NAMES } from './expedition.js';
import { OUTPOSTS } from './campaign.js';

function story(art, badge, headline, detail, noteTitle, commentText, question) {
  return {
    art, badge, headline, detail, noteTitle, commentText,
    noteContent: `${commentText}\n${question}\n\n#微光守望`,
  };
}

export function battleStory({ daily, won, withdrawn, place, cleared, total, kills, earnedStars, firstIslandLight }) {
  const tally = `击退 ${kills} 只影狼`;
  const stage = Math.min(total, cleared + 1);
  if (daily) {
    const headline = firstIslandLight ? '星辉岛亮了' : won ? '挑战全通' :
      withdrawn ? `守住 ${cleared} 关` : `止步第 ${stage} 关`;
    const recap = won ? `守住了全部 ${total} 关` : withdrawn ? `守住了 ${cleared} 关` : `打到了第 ${stage} 关`;
    return story('wolf', '星辉岛  ·  挑战模式', headline, `守住 ${cleared} / ${total} 关   ·   ${tally}`,
      firstIslandLight ? '星辉岛的烽火，终于点亮了' : `星辉岛挑战，我${recap}！`,
      `这次挑战${recap}，击退了 ${kills} 只影狼。${firstIslandLight ? '以后每次回沙盘，都能看到岛上的灯了。' : ''}`,
      won ? '你们最后一关用的什么阵容？' : '想再试一次，有推荐的首发搭配吗？');
  }
  if (won) {
    const headline = earnedStars === 3 ? '满星通关' : earnedStars === 1 ? '一颗心，守到天亮' : '烽火点亮了';
    const title = earnedStars === 1 ? `只剩一颗心，守住了${place}` :
      earnedStars === 3 ? `${place}，这次拿了满星！` : `${place}的烽火亮了`;
    return { ...story('wolf', place, headline, `守住 ${total} 夜   ·   ${tally}`, title,
      `${place}守住了！${total} 夜里击退了 ${kills} 只影狼，${earnedStars === 1 ? '最后只剩一颗心。' : `拿到 ${earnedStars} 颗星。`}`,
      earnedStars === 3 ? '你在哪个据点第一次拿满了三颗星？' : '下次想拿满星，你们是先攒晶石还是先买防线？'),
      stars: earnedStars };
  }
  if (withdrawn) {
    return story('camp', place, '先回营地整备', `守住 ${cleared} 夜   ·   ${tally}`,
      `${place}，下次换个阵容`, `在${place}守了 ${cleared} 夜，击退了 ${kills} 只影狼，先收队了。`,
      '想换个打法，你们会带谁首发？');
  }
  return story('wolf', place, `第 ${stage} 夜失守`, cleared ? `守住 ${cleared} 夜   ·   ${tally}` : tally,
    `${place}第${stage}夜，怎么过？`, `${place}第 ${stage} 夜没守住。${kills ? `这局一共击退了 ${kills} 只影狼。` : ''}`,
    '大家是等影狼跑近了再出手，还是远远就开始蓄力？');
}

export function progressStory(profile, rank) {
  const { cleared, stars } = profile;
  const total = stars.reduce((sum, n) => sum + n, 0);
  if (rank) {
    const { board, period, position, score } = rank;
    const label = board + ({ week: '周榜', month: '月榜', all: '总榜' })[period];
    return story('camp', label, `第 ${position} 名`, `上榜成绩   ·   ${score}`,
      `我在${label}排第${position}名`, `刚看了眼${label}，我排第 ${position} 名，成绩是 ${score}。`,
      '你最想冲哪张榜？');
  }
  const next = OUTPOSTS[cleared];
  const title = next ? `雪原上亮起了第${cleared}盏灯` : '雪原上的十座烽火台，全亮了';
  return story('camp', '雪原守夜记', cleared ? `点亮 ${cleared} 座据点` : '第一夜，出发',
    `主线 ${cleared} / ${OUTPOSTS.length}   ·   收集 ${total} 颗星`, cleared ? title : '今晚，去雪原守夜',
    cleared ? `一路守过 ${cleared} 座据点，攒下了 ${total} 颗星。` : '刚到雪原哨站，今晚第一次守夜。',
    next ? `下一站是${next.name}，有什么要提前准备的吗？` : '十座据点里，你觉得哪座最难守？');
}

export function achievementStory({ unlockedCount, totalCount, visibleAchievements, unlocked }) {
  const earned = visibleAchievements.filter(a => unlocked[a.id]);
  const highlight = earned.find(a => a.id === 'boss_kill') || earned[earned.length - 1];
  const title = highlight ? `我的守夜勋章「${highlight.name}」` : '第一枚守夜勋章会是什么？';
  return story('camp', '守夜人成就', highlight?.name || '初到雪原',
    `收集进度   ${unlockedCount} / ${totalCount}`, title,
    highlight ? `我的勋章里有一枚「${highlight.name}」！目前解锁了 ${unlockedCount} 项成就。` : '刚开始收集守夜勋章。',
    '哪一枚勋章最难拿？');
}

export function recruitStory({ count, newItems }) {
  const names = newItems.map(id => ITEM_NAMES[id]).join('、');
  const draw = count === 10 ? '十连' : '单抽';
  const title = newItems.length > 1 ? '一次十连，两件传说！' : `${draw}出了${names}！`;
  const question = newItems.includes('crow_scout') ? '拾晶鸦放首发还是留在后援好？' : '三连齐射配哪把标枪最好用？';
  const headline = newItems.length > 1 ? names.replace('蓝图', '').replace('、', ' × ') : names;
  return { ...story('camp', `${draw}招募  ·  传说`, headline, '', title, `这次${draw}抽到了${names}！`, question),
    items: newItems };
}
