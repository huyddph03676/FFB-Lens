import type { VisibleReel } from '../facebook/extract';

/** Combine partial observations of the same video without dropping metrics. */
export function mergeVisibleReel(previous: VisibleReel, incoming: VisibleReel): VisibleReel {
  return {
    ...previous,
    ...incoming,
    account_name: incoming.account_name || previous.account_name,
    caption: incoming.caption || previous.caption,
    views: incoming.views ?? previous.views,
    likes: incoming.likes ?? previous.likes,
    comments: incoming.comments ?? previous.comments,
    shares: incoming.shares ?? previous.shares,
    published_at: incoming.published_at || previous.published_at
  };
}

export function sameVisibleReel(a: VisibleReel, b: VisibleReel): boolean {
  return a.reel_id === b.reel_id && a.reel_url === b.reel_url &&
    a.account_name === b.account_name && a.caption === b.caption &&
    a.views === b.views && a.likes === b.likes && a.comments === b.comments &&
    a.shares === b.shares && a.published_at === b.published_at;
}
