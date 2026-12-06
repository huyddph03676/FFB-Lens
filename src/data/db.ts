import type { Reel } from '../types';
import type { AccountGroup } from './groups';
import { dedupe } from './engine';

const DB_NAME = 'ffb-lens';
const STORE = 'reels';
const GROUP_STORE = 'account_groups';
const BACKUP_STORE = 'video_deletion_backup';
interface DeletionBackup { id: 'latest'; reels: Reel[]; createdAt: string }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'reel_url' });
      if (!db.objectStoreNames.contains(GROUP_STORE)) db.createObjectStore(GROUP_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(BACKUP_STORE)) db.createObjectStore(BACKUP_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other FFB Lens panels before opening local storage.'));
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
          restored = dedupe([...backup.reels, ...(currentRequest.result as Reel[])]);
          reelStore.clear();
          restored.forEach(reel => reelStore.put(reel));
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
        store.clear();
        next.forEach(reel => store.put(reel));
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => { db.close(); resolve(next); };
    tx.onabort = () => { db.close(); reject(failure || tx.error || new Error('Could not update saved videos.')); };
  });
}
