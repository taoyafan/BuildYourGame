// 跨平台通用的榜单分数编解码

export function encodeMainBoardScore({ distance }) {
  return Math.max(0, Math.min(999999, Math.floor(distance)));
}

export function formatMainBoardScore(score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  return '🪽 ' + Math.floor(score) + 'm';
}

export function formatBoardScore(board, score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  const val = Math.max(0, Math.floor(score));
  if (board === 2) return '🛫 ' + val + ' 次';
  if (board === 3) {
    const m = Math.floor(val / 60);
    const s = val % 60;
    return m > 0 ? '⏱️ ' + m + '分' + s + '秒' : '⏱️ ' + s + '秒';
  }
  return '🪽 ' + val + 'm';
}
