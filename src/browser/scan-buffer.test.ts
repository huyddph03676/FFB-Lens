import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScanBuffer } from './scan-buffer';

afterEach(() => vi.useRealTimers());

describe('scan progress buffer', () => {
  it('coalesces rapid updates and flushes the last values at completion', async () => {
    vi.useFakeTimers();
    const saved: Array<Array<{ id: string; views: number }>> = [];
    const errors: unknown[] = [];
    const buffer = createScanBuffer<{ id: string; views: number }>(item => item.id, async items => { saved.push(items); }, error => errors.push(error));
    buffer.add([{ id: '1', views: 10 }]);
    buffer.add([{ id: '1', views: 20 }, { id: '2', views: 30 }]);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(saved).toEqual([[{ id: '1', views: 20 }, { id: '2', views: 30 }]]);
    buffer.add([{ id: '3', views: 40 }]);
    await buffer.flush();
    expect(saved[1]).toEqual([{ id: '3', views: 40 }]);
    expect(errors).toEqual([]);
  });

  it('keeps a metric already read when a later partial update omits it', async () => {
    const saved: Array<Array<{ id: string; views: number | null }>> = [];
    const buffer = createScanBuffer<{ id: string; views: number | null }>(
      item => item.id, async items => { saved.push(items); }, () => {}, 2_000,
      (previous, incoming) => ({ ...incoming, views: incoming.views ?? previous.views })
    );
    buffer.add([{ id: '1', views: 100 }]);
    buffer.add([{ id: '1', views: null }]);
    await buffer.flush();
    expect(saved).toEqual([[{ id: '1', views: 100 }]]);
  });

  it('waits for an in-flight write before saving the final batch', async () => {
    let release!: () => void;
    const firstWrite = new Promise<void>(resolve => { release = resolve; });
    const saved: string[][] = [];
    const buffer = createScanBuffer<string>(item => item, async items => {
      saved.push(items);
      if (saved.length === 1) await firstWrite;
    }, () => {});
    buffer.add(['first']);
    const first = buffer.flush();
    buffer.add(['last']);
    const final = buffer.flush();
    await vi.waitFor(() => expect(saved).toEqual([['first']]));
    release();
    await Promise.all([first, final]);
    expect(saved).toEqual([['first'], ['last']]);
  });

  it('does not queue repeated checkpoints while storage is still busy', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    const firstWrite = new Promise<void>(resolve => { release = resolve; });
    const saved: Array<Array<{ id: string; views: number }>> = [];
    const buffer = createScanBuffer<{ id: string; views: number }>(item => item.id, async items => {
      saved.push(items);
      if (saved.length === 1) await firstWrite;
    }, () => {});
    buffer.add([{ id: '1', views: 10 }]);
    await vi.advanceTimersByTimeAsync(2_000);
    buffer.add([{ id: '2', views: 20 }]);
    await vi.advanceTimersByTimeAsync(10_000);
    buffer.add([{ id: '2', views: 30 }]);
    expect(saved).toEqual([[{ id: '1', views: 10 }]]);
    const final = buffer.flush();
    release();
    await final;
    expect(saved).toEqual([[{ id: '1', views: 10 }], [{ id: '2', views: 30 }]]);
  });

  it('allows a final full snapshot to recover after a checkpoint write fails', async () => {
    const errors: unknown[] = [];
    const saved: string[][] = [];
    let attempts = 0;
    const buffer = createScanBuffer<string>(item => item, async items => {
      if (++attempts === 1) throw new Error('temporary storage failure');
      saved.push(items);
    }, error => errors.push(error));
    buffer.add(['first']);
    await expect(buffer.flush()).rejects.toThrow('temporary storage failure');
    buffer.add(['first', 'last']);
    await buffer.flush();
    expect(saved).toEqual([['first', 'last']]);
    expect(errors).toHaveLength(1);
  });
});
