const periods = ['all', 'week', 'month'];
const keys = ['progress', 'achievements', 'challenge', 'duration', 'stars'];
const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';
const notAvailable = { status:'unavailable', message:'这个榜单暂未开放' };

function request(manager, method, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(reject, 8000);
    const done = callback => value => { clearTimeout(timer); callback(value); };
    const onFailure = done(reject);
    try {
      manager[method]({ ...params, callback:{ onSuccess:done(resolve), onFailure } });
    } catch {
      onFailure();
    }
  });
}

function scoreValue(entry) {
  return Number.isSafeInteger(entry?.score) && entry.score >= 0 ? entry.score : null;
}

function rankLabel(entry) {
  // Only carry the platform's actual numeric rank or explicit lower-bound label.
  const display = idString(entry?.rankDisplay);
  if (/^\d+\+$/.test(display)) return display;
  return Number.isSafeInteger(entry?.rank) && entry.rank > 0 ? String(entry.rank) : '';
}

function decodeList(entries) {
  const rows = [];
  for (const entry of entries) {
    const rankDisplay = rankLabel(entry);
    const score = scoreValue(entry);
    if (rankDisplay && score !== null) {
      rows.push({ rankDisplay, score, nickname:typeof entry.user?.name === 'string' ? entry.user.name : '' });
    }
  }
  return rows;
}

function decodeMine(result) {
  const entry = result?.currentUserScore;
  const label = rankLabel(entry);
  if (label.endsWith('+')) return { status:'OVER_LIMIT', rankDisplay:label, score:scoreValue(entry) };
  if (label) return { status:'EXACT', rank:Number(label), score:scoreValue(entry) };
  return { status:'NOT_PARTICIPATING' };
}

// TapTap resets each configured leaderboard on the server. Never reuse an ID across filters.
export function createTapTapLeaderboards(sdk, config) {
  if (typeof sdk?.getLeaderboardManager !== 'function') return null;
  const entries = [];
  const counts = new Map();
  for (const key of keys) for (const period of periods) {
    const id = idString(config?.[key]?.[period]);
    if (!id) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
    entries.push([key + ':' + period, id]);
  }
  const ids = new Map(entries.filter(([, id]) => counts.get(id) === 1));
  if (!ids.size) return null;

  let manager;
  function getManager() {
    if (!manager) {
      try { manager = sdk.getLeaderboardManager(); } catch {}
    }
    return manager;
  }
  function getId(board, period) { return ids.get(keys[board - 1] + ':' + period); }

  return {
    periodsForBoard(board) {
      return periods.filter(period => getId(board, period));
    },
    async fetchBoard(board, period) {
      const leaderboardId = getId(board, period);
      const api = getManager();
      if (!leaderboardId || typeof api?.loadLeaderboardScores !== 'function') return notAvailable;
      const params = { leaderboardId, collection:'public' };
      try {
        const first = await request(api, 'loadLeaderboardScores', { ...params, maxSize:50 });
        if (!Array.isArray(first?.scores)) throw new Error('Invalid score list');
        const periodToken = idString(first.leaderboard?.period?.periodToken);
        // Only show a rotating board if the response identifies its period. Pin both reads to it.
        if (period === 'all' ? periodToken : !periodToken) return notAvailable;
        const withinPeriod = periodToken ? { ...params, periodToken } : params;
        const mine = typeof api.loadCurrentPlayerLeaderboardScore === 'function'
          ? request(api, 'loadCurrentPlayerLeaderboardScore', withinPeriod)
            .then(result => idString(result?.leaderboard?.period?.periodToken) === periodToken
              || !result?.leaderboard?.period ? decodeMine(result) : { status:'UNAVAILABLE' },
            () => ({ status:'UNAVAILABLE' }))
          : { status:'UNAVAILABLE' };

        const list = decodeList(first.scores.slice(0, 50));
        const continuationToken = idString(first.nextContinuationToken);
        if (first.isTruncated && continuationToken) {
          try {
            const next = await request(api, 'loadLeaderboardScores',
              { ...withinPeriod, continuationToken, maxSize:50 });
            if (Array.isArray(next?.scores) &&
                idString(next.leaderboard?.period?.periodToken) === periodToken) {
              list.push(...decodeList(next.scores.slice(0, 50)));
            }
          } catch { /* Keep the real first page if the second isn't available. */ }
        }
        return { status:'ok', list, mine:await mine };
      } catch (code) {
        return { status:'error', message:Number(code) === 500000
          ? '榜单已换期，请重新打开' : '榜单暂时无法读取，请稍后重试' };
      }
    },
    submitScores(values, selectedPeriods = periods) {
      const scores = [];
      for (const key of keys) {
        const score = values[key];
        if (!Number.isSafeInteger(score) || score <= 0) continue;
        for (const period of selectedPeriods) {
          const leaderboardId = ids.get(key + ':' + period);
          if (leaderboardId) scores.push({ leaderboardId, score });
        }
      }
      if (!scores.length) return;
      const api = getManager();
      if (typeof api?.submitScores !== 'function') return;
      for (let i = 0; i < scores.length; i += 5) {
        try {
          api.submitScores({ scores:scores.slice(i, i + 5), callback:{ onSuccess:ignore, onFailure:ignore } });
        } catch { /* Scores never block the game or get replayed into a later period. */ }
      }
    },
  };
}
