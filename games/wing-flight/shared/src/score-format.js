// 跨平台通用的榜单分数编解码

export function encodeMainBoardScore({ distance }) {
  return Math.max(0, Math.min(999999, Math.floor(distance)));
}

export function formatMainBoardScore(score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  return '🪽 ' + Math.floor(score) + 'm';
}

// 每关预留四位环数，同一关按环数排序，跨关优先比较关号。
export function encodeProgress(stage, rings) {
  return Math.min(99, stage) * 10000 + Math.min(9999, Math.max(0, rings));
}

export function formatBoardScore(board, score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  const val = Math.max(0, Math.floor(score));
  if (board === 4) return val >= 10000 ? Math.floor(val / 10000) + '-' + (val % 10000) : '—';
  if (board === 2) return '🛫 ' + val + ' 次';
  if (board === 3) {
    const m = Math.floor(val / 60);
    const s = val % 60;
    return m > 0 ? '⏱️ ' + m + '分' + s + '秒' : '⏱️ ' + s + '秒';
  }
  return '🪽 ' + val + 'm';
}
