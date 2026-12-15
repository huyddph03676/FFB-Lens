export interface NavigableTabs {
  reload(tabId: number): Promise<void>;
  update(tabId: number, options: { url: string }): Promise<unknown>;
  onUpdated: {
    addListener(listener: (tabId: number, changeInfo: { status?: string }) => void): void;
    removeListener(listener: (tabId: number, changeInfo: { status?: string }) => void): void;
  };
}

export async function reloadAndWait(tabs: NavigableTabs, tabId: number): Promise<void> {
  let resolveReady!: () => void;
  let rejectReady!: (reason: Error) => void;
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const listener = (updatedId: number, change: { status?: string }) => {
    if (updatedId === tabId && change.status === 'complete') resolveReady();
  };
  tabs.onUpdated.addListener(listener);
  const timeout = setTimeout(() => rejectReady(new Error('Tab tải quá lâu. Hãy đợi nội dung hiện lên rồi quét lại.')), 30_000);
  try {
    await tabs.reload(tabId);
    await ready;
  } finally {
    clearTimeout(timeout);
    tabs.onUpdated.removeListener(listener);
  }
}

export async function navigateAndWait(tabs: NavigableTabs, tabId: number, url: string, signal: AbortSignal): Promise<void> {
  let resolveReady!: () => void;
  let rejectReady!: (reason: Error) => void;
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const listener = (updatedId: number, change: { status?: string }) => {
    if (updatedId === tabId && change.status === 'complete') resolveReady();
  };
  const abort = () => rejectReady(new Error('Đã dừng quét hàng loạt.'));
  tabs.onUpdated.addListener(listener);
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => rejectReady(new Error('Tab tải quá lâu.')), 30_000);
  try {
    if (signal.aborted) throw new Error('Đã dừng quét hàng loạt.');
    await tabs.update(tabId, { url });
    await ready;
  } finally {
    clearTimeout(timeout);
    tabs.onUpdated.removeListener(listener);
    signal.removeEventListener('abort', abort);
  }
}
