export type ScanLimit = number | 'all';

export const MAX_SCAN_DURATION_MS = 30 * 60 * 1000;
export const MAX_SCANNED_VIDEOS = 1500;

export function parseScanLimit(value: unknown): ScanLimit {
  if (value === 'all') return 'all';
  const numeric = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(numeric) ? Math.max(1, Math.min(100, Math.floor(numeric))) : 30;
}

export function scanStepLimit(limit: ScanLimit): number {
  return limit === 'all' ? Number.MAX_SAFE_INTEGER : limit;
}
