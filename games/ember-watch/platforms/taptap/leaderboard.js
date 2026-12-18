import { diagnosticErrorCode, noteDiagnostic } from '../../src/diagnostics.js';
const periods = ['all', 'week', 'month'];
const keys = ['progress', 'achievements', 'challenge', 'duration', 'stars'];
const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';
const unavailable = { status:'unavailable', message:'游戏内暂时无法读取该榜单' };
const readError = { status:'error', message:'榜单暂时无法读取，请稍后重试' };
const rollover = { status:'error', message:'榜单正在换期，请稍后重试' };
const STALE_PERIOD=500000;
const PAGE_SIZE=100;
const codeOf=error=>Number(error?.errno ?? error?.errCode ?? error?.code ?? error);
const tokenOf=result=>idString(result?.leaderboard?.period?.periodToken);
const belongsTo=(result,id)=>!result?.leaderboard?.id || result.leaderboard.id===id;
function successShape(result) {
  if (typeof result==='string') return '文本';
  if (Array.isArray(result)) return '数组';
  if (!result || typeof result!=='object') return '空值';
  if (Array.isArray(result.data?.scores)) return '数据在 data';
  if (Array.isArray(result.result?.scores)) return '数据在 result';
  return '对象无列表';
}
function periodEnded(token) {
  const match=/^(\d{10})-(\d{10})$/.exec(token);
  return Boolean(match && Number(match[1])<Number(match[2]) && Date.now()>=1000*(Number(match[2])+1));
}

function request(manager, method, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(()=>reject({rankFailure:'无回调'}),8000);
    const done = callback => value => { clearTimeout(timer); callback(value); };
    const onFailure = done(reject);
    try {
      manager[method]({ ...params, callback:{ onSuccess:done(resolve), onFailure } });
    } catch(error) {
      onFailure({rankFailure:'调用异常', errno:codeOf(error)});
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

function decodeList(entries,seenPlayers=new Set()) {
  const rows = [];
  for (const entry of entries) {
    const rankDisplay = rankLabel(entry);
    const score = scoreValue(entry);
    const playerId=idString(entry?.user?.openid);
    if (rankDisplay && score !== null && (!playerId || !seenPlayers.has(playerId))) {
      if (playerId) seenPlayers.add(playerId);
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
      if (!leaderboardId || typeof api?.loadLeaderboardScores !== 'function') {
        noteDiagnostic('排行榜','缺少读取接口');
        return unavailable;
      }
      const params = { leaderboardId, collection:'public' };
      const rotating = period !== 'all';
      const report = (fault,fallback=readError)=>{
        noteDiagnostic('排行榜',fault);
        return fallback;
      };
      for (let attempt=0;attempt<2;attempt++) {
        try {
          // No historical token: ask TapTap for the selected board's current page.
          const first=await request(api,'loadLeaderboardScores',{...params,maxSize:PAGE_SIZE});
          if (!Array.isArray(first?.scores)) return report('回包不符（'+successShape(first)+'）');
          if (!belongsTo(first,leaderboardId)) return report('回包榜单不符');
          const periodToken=tokenOf(first);
          // TapTap's real H5 host supplies a period object for permanent boards too.
          // The selected permanent board is determined by its verified ID, not absence of this optional field.
          if (rotating && periodEnded(periodToken)) throw STALE_PERIOD;
          const seenPlayers=new Set();
          const list=decodeList(first.scores.slice(0,PAGE_SIZE),seenPlayers);
          // A valid first response to the current-board request does not require metadata.
          // Without a token, don't mix it with my score or a subsequent page from another request.
          if (rotating && !periodToken) return {status:'ok',list,mine:{status:'UNAVAILABLE'}};
          // The official API uses no historical token when asking a permanent board.
          const pinned=rotating && periodToken ? {...params,periodToken} : params;
          const readPinned=async (method,extra={})=>{
            const res=await request(api,method,{...pinned,...extra});
            if (!belongsTo(res,leaderboardId)) return null;
            const echo=tokenOf(res);
            if (rotating && echo && echo!==periodToken) throw STALE_PERIOD;
            if (!rotating && echo && periodToken && echo!==periodToken) return null;
            return res;
          };
          const optional=(promise, kind)=>promise.catch(error=>{
            if (codeOf(error)===STALE_PERIOD) throw error;
            noteDiagnostic('排行榜',kind+' '+diagnosticErrorCode(error));
            return null;
          });
          const cursor=idString(first.nextContinuationToken);
          const canPage=first.isTruncated && cursor && list.length<PAGE_SIZE;
          const [mine,next]=await Promise.all([
            typeof api.loadCurrentPlayerLeaderboardScore==='function'
              ? optional(readPinned('loadCurrentPlayerLeaderboardScore'),'个人排名失败') : null,
            canPage ? optional(readPinned('loadLeaderboardScores',{
              continuationToken:cursor,maxSize:PAGE_SIZE-list.length,
            }),'分页失败') : null,
          ]);
          if (rotating && periodEnded(periodToken)) throw STALE_PERIOD;
          if (Array.isArray(next?.scores)) {
            list.push(...decodeList(next.scores,seenPlayers).slice(0,PAGE_SIZE-list.length));
          }
          return {status:'ok', list, mine:mine ? decodeMine(mine) : {status:'UNAVAILABLE'}};
        } catch(error) {
          if (codeOf(error)!==STALE_PERIOD) return report(error?.rankFailure || ('接口拒绝 '+diagnosticErrorCode(error)));
          if (attempt) return report('反复换期 500000',rollover);
        }
      }
      return rollover;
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
          api.submitScores({ scores:scores.slice(i, i + 5), callback:{ onSuccess:ignore, onFailure:error=>noteDiagnostic('排行榜','上报失败 '+diagnosticErrorCode(error)) } });
        } catch(error) { noteDiagnostic('排行榜','上报失败 '+diagnosticErrorCode(error)); }
      }
    },
  };
}
