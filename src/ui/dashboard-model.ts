import type { Filters, Reel } from '../types';
import { filterReels, outlierBaselines, rankFilteredReels, reelOutlierScore, summarize } from '../data/engine';
import { filterByUsage, usedVideoCount, type UsageFilter } from '../data/usage';

/** Data for one dashboard render. Keep ranking and statistics on the same filtered set. */
export function dashboardModel(reels: Reel[], usedIds: Set<string>, usage: UsageFilter, filters: Filters) {
  const rankingReels = filterByUsage(reels, usedIds, usage);
  const allFiltered = filterReels(rankingReels, filters);
  const visibleReels = rankFilteredReels(allFiltered, filters);
  const baselines = outlierBaselines(reels, filters);
  const visibleScores = visibleReels.map(reel => reelOutlierScore(reel, baselines));
  const stats = summarize(allFiltered);
  const dated = allFiltered.filter(reel => reel.published_at !== null).length;
  const maxReel = stats.max === null ? null : allFiltered.find(reel => reel.views === stats.max) || null;
  return { allFiltered, visibleReels, visibleScores, stats, dated, maxReel, usedCount: usedVideoCount(reels, usedIds) };
}
