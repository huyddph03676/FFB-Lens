type JsonObject = Record<string, unknown>;

export interface ReelsPageInfo { cursor: string | null; hasNext: boolean; }

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : null;
}

function findReelsConnection(value: unknown, depth = 0): JsonObject | null {
  if (depth > 14) return null;
  const record = object(value);
  if (record) {
    const connection = object(record.aggregated_fb_shorts);
    if (connection && Array.isArray(connection.edges)) return connection;
    for (const child of Object.values(record)) {
      const found = findReelsConnection(child, depth + 1);
      if (found) return found;
    }
  } else if (Array.isArray(value)) {
    for (const child of value) {
      const found = findReelsConnection(child, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function reelsPageInfo(body: string): ReelsPageInfo | null {
  let found: ReelsPageInfo | null = null;
  for (const line of body.replace(/^for\s*\(;;\);\s*/, '').split(/\r?\n/)) {
    let payload: unknown;
    try { payload = JSON.parse(line); } catch { continue; }
    const connection = findReelsConnection(payload);
    const record = object(payload);
    const path = record?.path;
    const patch = Array.isArray(path) && path.includes('aggregated_fb_shorts') && path.includes('page_info')
      ? object(record?.data) : null;
    const info = object(connection?.page_info) || patch;
    if (!info || typeof info.has_next_page !== 'boolean') continue;
    const cursor = typeof info.end_cursor === 'string' && info.end_cursor.length < 4000 ? info.end_cursor : null;
    // A missing cursor does not mean the list ended. The scanner can still scroll.
    const result = { cursor, hasNext: info.has_next_page };
    found = result;
  }
  return found;
}

function updateCursor(value: unknown, cursor: string, depth = 0): boolean {
  const record = object(value);
  if (!record || depth > 8) return false;
  for (const key of ['cursor', 'after']) {
    if (key in record && (record[key] === null || typeof record[key] === 'string')) {
      record[key] = cursor;
      return true;
    }
  }
  for (const child of Object.values(record)) {
    if (updateCursor(child, cursor, depth + 1)) return true;
  }
  return false;
}

/** A list response may control pagination only when its request has a cursor field. */
export function hasReelsCursorVariable(body: string): boolean {
  if (body.length > 100_000) return false;
  const raw = new URLSearchParams(body).get('variables');
  if (!raw) return false;
  try { return updateCursor(JSON.parse(raw), '__ffb_lens_cursor_probe__'); }
  catch { return false; }
}

/** Reuse only a request that already declares a pagination variable. */
export function nextReelsRequestBody(body: string, cursor: string): string | null {
  if (!cursor || cursor.length >= 4000 || body.length > 100_000) return null;
  const params = new URLSearchParams(body);
  const raw = params.get('variables');
  if (!raw) return null;
  try {
    const variables: unknown = JSON.parse(raw);
    if (!updateCursor(variables, cursor)) return null;
    params.set('variables', JSON.stringify(variables));
    return params.toString();
  } catch { return null; }
}
