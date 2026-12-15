import type { Reel } from '../types';
import type { AccountGroup } from './groups';
import { dedupe } from './engine';
import { reelIdentity } from './normalize';
import { planReelWrites } from './reel-writes';

const DB_NAME = 'ffb-lens';
const STORE = 'reels';
const GROUP_STORE = 'account_groups';
const BACKUP_STORE = 'video_deletion_backup';
const USAGE_STORE = 'video_usage';
interface DeletionBackup { id: 'latest'; reels: Reel[]; createdAt: string }
interface UsageRecord { id: string; usedAt: string }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 5);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'reel_url' });
      if (!db.objectStoreNames.contains(GROUP_STORE)) db.createObjectStore(GROUP_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(BACKUP_STORE)) db.createObjectStore(BACKUP_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(USAGE_STORE)) db.createObjectStore(USAGE_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Hãy đóng các bảng FFB Lens khác rồi mở lại addon để hoàn tất cập nhật lưu trữ.'));
    };
  });
}

export async function readGroups(): Promise<AccountGroup[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GROUP_STORE, 'readonly');
    const request = tx.objectStore(GROUP_STORE).getAll();
    request.onsuccess = () => resolve(request.result as AccountGroup[]);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export async function writeGroups(groups: AccountGroup[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GROUP_STORE, 'readwrite');
    const store = tx.objectStore(GROUP_STORE);
    store.clear();
    groups.forEach(group => store.put(group));
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function readReels(): Promise<Reel[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as Reel[]);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export async function readUsedVideoIds(): Promise<Set<string>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(USAGE_STORE, 'readonly');
    const request = tx.objectStore(USAGE_STORE).getAll();
    request.onsuccess = () => resolve(new Set((request.result as UsageRecord[]).map(record => record.id)));
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export async function toggleVideoUsed(reel: Reel): Promise<boolean> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(USAGE_STORE, 'readwrite');
    const store = tx.objectStore(USAGE_STORE);
    const id = reelIdentity(reel);
    let used = false;
    const request = store.get(id);
    request.onsuccess = () => {
      used = !request.result;
      if (used) store.put({ id, usedAt: new Date().toISOString() } satisfies UsageRecord);
      else store.delete(id);
    };
    tx.oncomplete = () => { db.close(); resolve(used); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Could not update video usage.')); };
  });
}

export async function markVideoIdsUsed(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(USAGE_STORE, 'readwrite');
    const store = tx.objectStore(USAGE_STORE);
    const usedAt = new Date().toISOString();
    for (const id of new Set(ids)) store.put({ id, usedAt } satisfies UsageRecord);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Could not import video usage.')); };
  });
}

export async function readDeletionBackup(): Promise<DeletionBackup | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BACKUP_STORE, 'readonly');
    const request = tx.objectStore(BACKUP_STORE).get('latest');
    request.onsuccess = () => resolve((request.result as DeletionBackup | undefined) || null);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export async function restoreDeletionBackup(): Promise<Reel[] | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, BACKUP_STORE], 'readwrite');
    const backupStore = tx.objectStore(BACKUP_STORE);
    const reelStore = tx.objectStore(STORE);
    let restored: Reel[] | null = null;
    let failure: unknown;
    const request = backupStore.get('latest');
    request.onsuccess = () => {
      const backup = request.result as DeletionBackup | undefined;
      if (!backup?.reels.length) return;
      const currentRequest = reelStore.getAll();
      currentRequest.onsuccess = () => {
        try {
          const current = currentRequest.result as Reel[];
          restored = dedupe([...backup.reels, ...current]);
          const changes = planReelWrites(current, restored);
          changes.remove.forEach(url => reelStore.delete(url));
          changes.put.forEach(reel => reelStore.put(reel));
          backupStore.delete('latest');
        } catch (error) { failure = error; tx.abort(); }
      };
    };
    tx.oncomplete = () => { db.close(); resolve(restored); };
    tx.onabort = () => { db.close(); reject(failure || tx.error || new Error('Could not restore deleted videos.')); };
  });
}

export async function updateReels(
  update: (current: Reel[]) => Reel[],
  options: { allowEmpty?: boolean; backupBefore?: boolean } = {}
): Promise<Reel[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(options.backupBefore ? [STORE, BACKUP_STORE] : [STORE], 'readwrite');
    const store = tx.objectStore(STORE);
    const read = store.getAll();
    let next: Reel[] = [];
    let failure: unknown;
    read.onsuccess = () => {
      try {
        const current = read.result as Reel[];
        next = update(current);
        if (!options.allowEmpty && current.length && !next.length) throw new Error('Refusing to replace saved videos with an empty scan result.');
        if (options.backupBefore) {
          const kept = new Set(next.map(reel => reel.reel_url));
          const deleted = current.filter(reel => !kept.has(reel.reel_url));
          if (deleted.length) tx.objectStore(BACKUP_STORE).put({ id: 'latest', reels: deleted, createdAt: new Date().toISOString() } satisfies DeletionBackup);
        }
        const changes = planReelWrites(current, next);
        changes.remove.forEach(url => store.delete(url));
        changes.put.forEach(reel => store.put(reel));
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => { db.close(); resolve(next); };
    tx.onabort = () => { db.close(); reject(failure || tx.error || new Error('Could not update saved videos.')); };
  });
}
