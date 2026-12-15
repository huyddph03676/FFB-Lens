import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigateAndWait, reloadAndWait, type NavigableTabs } from './tab-navigation';

afterEach(() => vi.useRealTimers());

function tabs() {
  const listeners = new Set<(tabId: number, change: { status?: string }) => void>();
  const api: NavigableTabs = {
    reload: async () => {}, update: async () => {},
    onUpdated: { addListener: listener => { listeners.add(listener); }, removeListener: listener => { listeners.delete(listener); } }
  };
  const emit = (id: number, status: string) => {
    for (const listener of listeners) listener(id, { status });
  };
  return { api, emit, listeners };
}

describe('tab navigation', () => {
  it('waits for the matching tab to finish loading and removes its listener', async () => {
    const { api, emit, listeners } = tabs();
    const reload = vi.spyOn(api, 'reload');
    const pending = reloadAndWait(api, 7);
    emit(8, 'complete');
    emit(7, 'loading');
    expect(listeners.size).toBe(1);
    emit(7, 'complete');
    await pending;
    expect(reload).toHaveBeenCalledWith(7);
    expect(listeners.size).toBe(0);
  });

  it('cancels a batch navigation and removes its listener', async () => {
    const { api, listeners } = tabs();
    const controller = new AbortController();
    const pending = navigateAndWait(api, 7, 'https://facebook.com/page/reels', controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('Đã dừng quét hàng loạt.');
    expect(listeners.size).toBe(0);
  });

  it('times out a tab that never finishes loading', async () => {
    vi.useFakeTimers();
    const { api, listeners } = tabs();
    const pending = reloadAndWait(api, 7);
    const rejected = expect(pending).rejects.toThrow('Tab tải quá lâu.');
    await vi.advanceTimersByTimeAsync(30_000);
    await rejected;
    expect(listeners.size).toBe(0);
  });
});
