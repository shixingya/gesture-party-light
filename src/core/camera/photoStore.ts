/**
 * 本地照片存储：拍下的照片保存在浏览器本地（IndexedDB），
 * 刷新页面、关闭浏览器都不会丢失。
 *
 * 浏览器不允许网页静默写入系统相册，因此「保存到本地照片」由两部分组成：
 * 应用内的本地相册（永久保存）+ 自动下载一份到本机下载目录。
 */

/** 一张照片 */
export interface PhotoRecord {
  id: string;
  /** 图片数据 URL */
  dataUrl: string;
  /** 拍摄时间戳（毫秒） */
  createdAt: number;
  width: number;
  height: number;
}

/** 照片存储接口 */
export interface PhotoStore {
  /** 按拍摄时间从早到晚列出全部照片 */
  list(): Promise<PhotoRecord[]>;
  add(photo: PhotoRecord): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** 默认最多保留的照片张数，避免占满本地存储 */
export const DEFAULT_PHOTO_LIMIT = 30;

function sortByTime(photos: PhotoRecord[]): PhotoRecord[] {
  return [...photos].sort((a, b) => a.createdAt - b.createdAt);
}

/** 内存实现：浏览器不支持 IndexedDB 时的降级方案 */
export function createMemoryPhotoStore(
  limit: number = DEFAULT_PHOTO_LIMIT
): PhotoStore {
  let photos: PhotoRecord[] = [];

  return {
    async list(): Promise<PhotoRecord[]> {
      return sortByTime(photos);
    },
    async add(photo: PhotoRecord): Promise<void> {
      photos = photos.filter((item) => item.id !== photo.id);
      photos.push(photo);
      if (photos.length > limit) {
        photos = photos.slice(photos.length - limit);
      }
    },
    async remove(id: string): Promise<void> {
      photos = photos.filter((item) => item.id !== id);
    },
    async clear(): Promise<void> {
      photos = [];
    },
  };
}

const DEFAULT_DB_NAME = 'gpl.photos';
const STORE_NAME = 'photos';

function openPhotoDatabase(dbName: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      resolve(null);
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(dbName, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

export interface IndexedDbPhotoStoreOptions {
  /** 数据库名，测试时用独立名字避免互相干扰 */
  dbName?: string;
  /** 最多保留的照片张数 */
  limit?: number;
}

/**
 * IndexedDB 实现：照片真正持久化在浏览器本地。
 *
 * 数据库打不开（隐私模式、配额受限）时自动降级为内存存储，功能不受影响。
 */
export function createIndexedDbPhotoStore(
  options: IndexedDbPhotoStoreOptions = {}
): PhotoStore {
  const dbName = options.dbName ?? DEFAULT_DB_NAME;
  const limit = options.limit ?? DEFAULT_PHOTO_LIMIT;
  const fallback = createMemoryPhotoStore(limit);
  let dbPromise: Promise<IDBDatabase | null> | null = null;

  const database = (): Promise<IDBDatabase | null> => {
    if (!dbPromise) dbPromise = openPhotoDatabase(dbName);
    return dbPromise;
  };

  const run = <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T | null> =>
    database().then(
      (db) =>
        new Promise<T | null>((resolve) => {
          if (!db) {
            resolve(null);
            return;
          }
          try {
            const transaction = db.transaction(STORE_NAME, mode);
            const request = action(transaction.objectStore(STORE_NAME));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => resolve(null);
          } catch {
            resolve(null);
          }
        })
    );

  const trim = async (): Promise<void> => {
    const all = await run<PhotoRecord[]>('readonly', (store) => store.getAll());
    if (!all || all.length <= limit) return;
    const excess = sortByTime(all).slice(0, all.length - limit);
    for (const item of excess) {
      await run('readwrite', (store) => store.delete(item.id));
    }
  };

  return {
    async list(): Promise<PhotoRecord[]> {
      const items = await run<PhotoRecord[]>('readonly', (store) => store.getAll());
      // 写库失败时照片会降级存进内存，两边合并才能看到全部照片
      const memory = await fallback.list();
      if (!items) return memory;
      const byId = new Map<string, PhotoRecord>();
      for (const item of memory) byId.set(item.id, item);
      for (const item of items) byId.set(item.id, item);
      return sortByTime([...byId.values()]);
    },
    async add(photo: PhotoRecord): Promise<void> {
      const key = await run<IDBValidKey>('readwrite', (store) => store.put(photo));
      if (key === null) {
        await fallback.add(photo);
        return;
      }
      await trim();
    },
    async remove(id: string): Promise<void> {
      await run<undefined>('readwrite', (store) => store.delete(id));
      // 内存副本也要清掉，否则删除后照片又冒出来
      await fallback.remove(id);
    },
    async clear(): Promise<void> {
      await run<undefined>('readwrite', (store) => store.clear());
      await fallback.clear();
    },
  };
}

/**
 * 默认存储：优先用 IndexedDB 持久化，
 * 环境不支持时（测试环境、老旧浏览器）退回内存实现。
 */
export function createDefaultPhotoStore(
  limit: number = DEFAULT_PHOTO_LIMIT
): PhotoStore {
  if (typeof indexedDB === 'undefined' || indexedDB === null) {
    return createMemoryPhotoStore(limit);
  }
  return createIndexedDbPhotoStore({ limit });
}