import { normalizeDate, parseCount } from '../data/normalize';
import { reelIdFromUrl, type VisibleReel } from './extract';
import { cleanAccountName } from './name';

type RecordValue = Record<string, unknown>;

function object(value: unknown): RecordValue | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null;
}

function findKey(value: unknown, key: string, depth = 0): unknown {
  if (depth > 14) return null;
  const record = object(value);
  if (record) {
    if (key in record) return record[key];
    for (const child of Object.values(record)) {
      const found = findKey(child, key, depth + 1);
      if (found !== null && found !== undefined) return found;
    }
  } else if (Array.isArray(value)) {
    for (const child of value) {
      const found = findKey(child, key, depth + 1);
      if (found !== null && found !== undefined) return found;
    }
  }
  return null;
}

function count(value: unknown): number | null {
  if (typeof value === 'string' || typeof value === 'number') return parseCount(value);
  const record = object(value);
  return record ? count(record.count) : null;
}

function shareCount(value: unknown): number | null {
  let reduced: number | null = null;
  function visit(item: unknown, depth: number): number | null {
    if (depth > 18) return null;
    const record = object(item);
    if (record) {
      for (const key of ['total_share_count', 'share_count', 'reshares']) {
        const exact = count(record[key]);
        if (exact !== null) return exact;
      }
      if (reduced === null) {
        for (const key of ['share_count_reduced', 'i18n_share_count']) {
          reduced = count(record[key]);
          if (reduced !== null) break;
        }
      }
      for (const child of Object.values(record)) {
        const exact = visit(child, depth + 1);
        if (exact !== null) return exact;
      }
    } else if (Array.isArray(item)) {
      for (const child of item) {
        const exact = visit(child, depth + 1);
        if (exact !== null) return exact;
      }
    }
    return null;
  }
  return visit(value, 0) ?? reduced;
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  const record = object(value);
  return record && typeof record.text === 'string' ? record.text : '';
}

function reelFromNode(value: unknown, fallbackId: string | null = null): VisibleReel | null {
  const node = object(value);
  if (!node) return null;
  const permalink = findKey(node, 'permalink_url');
  const rawId = node.id;
  const id = (typeof rawId === 'string' || typeof rawId === 'number') && /^\d+$/.test(String(rawId)) ? String(rawId) :
    typeof permalink === 'string' ? reelIdFromUrl(permalink) : null;
  const reelId = id || fallbackId;
  if (!reelId) return null;
  const created = findKey(node, 'creation_time');
  const seconds = typeof created === 'number' || typeof created === 'string' ? Number(created) : NaN;
  const publishedAt = Number.isFinite(seconds) && seconds > 0 ? normalizeDate(new Date(seconds * 1000).toISOString()) : null;
  const owner = object(findKey(node, 'owner'));
  const accountName = cleanAccountName(owner?.name);
  return {
    reel_id: reelId,
    reel_url: `https://facebook.com/reel/${reelId}`,
    ...(accountName ? { account_name: accountName } : {}),
    caption: text(findKey(node, 'message')).slice(0, 2000),
    views: count(findKey(node, 'play_count_reduced')),
    likes: count(findKey(node, 'unified_reactors')),
    comments: count(findKey(node, 'total_comment_count')),
    shares: shareCount(node),
    published_at: publishedAt
  };
}

function merge(a: VisibleReel, b: VisibleReel): VisibleReel {
  return {
    ...a,
    ...(b.account_name || a.account_name ? { account_name: b.account_name || a.account_name } : {}),
    caption: b.caption || a.caption,
    views: b.views ?? a.views,
    likes: b.likes ?? a.likes,
    comments: b.comments ?? a.comments,
    shares: b.shares ?? a.shares,
    published_at: b.published_at || a.published_at
  };
}

function reelConnections(value: unknown): unknown[] {
  const connections: unknown[] = [];
  const visited = new Set<object>();
  let decodedStrings = 0;
  function visit(item: unknown, depth: number) {
    if (depth > 24) return;
    if (typeof item === 'string') {
      if (decodedStrings >= 40 || !item.includes('aggregated_fb_shorts') || !/^[\s]*[\[{]/.test(item)) return;
      decodedStrings++;
      try { visit(JSON.parse(item), depth + 1); } catch { /* Ignore non-JSON text. */ }
      return;
    }
    if (!item || typeof item !== 'object' || visited.has(item)) return;
    visited.add(item);
    const record = object(item);
    if (record) {
      const connection = object(record.aggregated_fb_shorts);
      if (connection && Array.isArray(connection.edges)) connections.push(...connection.edges);
      for (const child of Object.values(record)) visit(child, depth + 1);
    } else if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
    }
  }
  visit(value, 0);
  return connections;
}

export function parsePageReelsResponse(body: string): VisibleReel[] {
  const cleaned = body.replace(/^for\s*\(;;\);\s*/, '').trim();
  let payloads: unknown[] = [];
  try { payloads = [JSON.parse(cleaned)]; }
  catch {
    for (const line of cleaned.split(/\r?\n/)) {
      try { payloads.push(JSON.parse(line)); } catch { /* Ignore malformed streaming chunks. */ }
    }
  }
  const edges: unknown[] = [];
  const patches: { index: number; data: unknown }[] = [];
  for (const payload of payloads) {
    const record = object(payload);
    edges.push(...reelConnections(payload));
    if (record && Array.isArray(record.path)) {
      const edgeIndex = record.path.indexOf('edges');
      const index = edgeIndex >= 0 ? record.path[edgeIndex + 1] : null;
      if (typeof index === 'number' && index >= 0 && index < 5000) patches.push({ index, data: record.data });
    }
  }
  const reels = new Map<string, VisibleReel>();
  for (const edge of edges) {
    const record = object(edge);
    const node = record?.profile_reel_node && object(record.profile_reel_node)?.node || record?.node || edge;
    const reel = reelFromNode(node);
    if (reel) reels.set(reel.reel_id, reels.has(reel.reel_id) ? merge(reels.get(reel.reel_id)!, reel) : reel);
  }
  for (const patch of patches) {
    const base = object(edges[patch.index]);
    const baseNode = base?.profile_reel_node && object(base.profile_reel_node)?.node || base?.node || edges[patch.index];
    const baseReel = reelFromNode(baseNode);
    const patchReel = reelFromNode(patch.data, baseReel?.reel_id || null);
    if (patchReel) reels.set(patchReel.reel_id, reels.has(patchReel.reel_id) ? merge(reels.get(patchReel.reel_id)!, patchReel) : patchReel);
  }
  return [...reels.values()];
}
