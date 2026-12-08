import { describe, expect, it } from 'vitest';
import { parseScanLimit, scanStepLimit } from './scan-limit';

describe('scan limits', () => {
  it('keeps the until-end mode distinct from numeric limits', () => {
    expect(parseScanLimit('all')).toBe('all');
    expect(scanStepLimit(parseScanLimit('all'))).toBeGreaterThan(100);
    expect(parseScanLimit('30')).toBe(30);
  });

  it('bounds malformed or outdated scan messages', () => {
    expect(parseScanLimit(500)).toBe(100);
    expect(parseScanLimit(-5)).toBe(1);
    expect(parseScanLimit('unknown')).toBe(30);
  });
});
