import type { StudioRecord } from './core/Studio';
import type { RankingPeriod, RankingSnapshot, StudioAchievements, StudioRankings, StudioServices, StudioShare } from './Platform';
import { drawShareCard } from './ShareCard';

const boards: Record<StudioRecord, number> = { funds: 1, days: 3, achievements: 4, bestTitle: 5 };
const RANK_CLIENT = 9510;
const NOTE_CLIENT = 9430;
const cacheMs = 45000;
const maxScore = 1000000;

function readBuild(options: any): number | null {
  const value = options?.miniToolEnv?.buildVersion;
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^[1-9]\d{6,}$/.test(String(value))) return null;
  const build = Number(value);
  return Number.isSafeInteger(build) ? build : null;
}

async function clientVersion(xhs: any): Promise<number | null> {
  let build = readBuild(xhs.launchOptions);
  if (build === null && typeof xhs.miniTool?.getLaunchOptions === 'function') {
    try { build = readBuild(await xhs.miniTool.getLaunchOptions()); }
    catch { return null; }
  }
  return build === null ? null : Math.floor(build / 1000);
}

async function readWhenReady<T>(read: () => Promise<T>): Promise<T> {
  for (const delay of [500, 1000, 2000, 4000]) {
    try { return await read(); }
    catch (error) {
      if (error?.errCode !== 2002) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  return read();
}

function rankings(sdk: any): StudioRankings {
  const cache = new Map<string, { expires: number; result: Promise<RankingSnapshot> }>();
  return {
    read(record, period: RankingPeriod) {
      const key = record + ':' + period;
      const cached = cache.get(key);
      if (cached && Date.now() < cached.expires) return cached.result;
      const options = { board: boards[record], period };
      const result = Promise.all([
        readWhenReady<{ data: RankingSnapshot['rows'] }>(() => sdk.getRankList(options)),
        readWhenReady<RankingSnapshot['mine']>(() => sdk.getMyRank(options))
      ]).then(([list, mine]) => ({ rows: list.data, mine })).catch(error => {
        if (cache.get(key)?.result === result) cache.delete(key);
        throw error;
      });
      cache.set(key, { expires: Date.now() + cacheMs, result });
      return result;
    },
    async submit(record, score) {
      if (!Number.isFinite(score) || Math.abs(score) > maxScore) throw new RangeError('成绩超出排行榜范围');
      await sdk.submitScore({ board: boards[record], score });
      for (const key of Array.from(cache.keys())) if (key.startsWith(record + ':')) cache.delete(key);
    }
  };
}

// The share image goes into a new note; the player can still edit or cancel it there.
function share(sdk: any): StudioShare {
  return {
    async share(card, title, text) {
      const image = drawShareCard(card);
      if (!image) throw new Error('分享图生成失败');
      let url = image;
      if (typeof sdk.writeTempFile === 'function') {
        try { url = (await sdk.writeTempFile({ data: image })).filePath || image; } catch { url = image; }
      }
      await sdk.postNote({ title: Array.from(title).slice(0, 20).join(''), content: Array.from(text).slice(0, 1000).join(''), pageType: 'photo_publish', mediaInfo: { image_resources: [{ url }] } });
    }
  };
}

// The platform has no achievement API of its own; the unlocked count is posted to its own board.
function achievements(board: StudioRankings): StudioAchievements {
  return { report: count => board.submit('achievements', count) };
}

export async function createXiaohongshuServices(xhs: any): Promise<StudioServices> {
  const sdk = xhs?.miniTool;
  const none: StudioServices = { rankings: null, share: null, achievements: null, club: null };
  if (!sdk) return none;
  const client = await clientVersion(xhs);
  if (client === null) return none;
  const board = client >= RANK_CLIENT && ['submitScore', 'getRankList', 'getMyRank'].every(method => typeof sdk[method] === 'function') ? rankings(sdk) : null;
  return {
    rankings: board,
    share: client >= NOTE_CLIENT && typeof sdk.postNote === 'function' ? share(sdk) : null,
    achievements: board ? achievements(board) : null,
    club: null
  };
}
