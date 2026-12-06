import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  createDefaultPhotoStore,
  createIndexedDbPhotoStore,
  createMemoryPhotoStore,
  type PhotoRecord,
} from '../src/core/camera/photoStore';

function photo(id: string, createdAt: number): PhotoRecord {
  return {
    id,
    dataUrl: `data:image/png;base64,${id}`,
    createdAt,
    width: 480,
    height: 640,
  };
}

describe('内存照片存储', () => {
  it('添加后能列出全部照片，按拍摄时间从早到晚', async () => {
    const store = createMemoryPhotoStore();
    await store.add(photo('b', 200));
    await store.add(photo('a', 100));

    const list = await store.list();
    expect(list.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('删除后照片从列表中消失', async () => {
    const store = createMemoryPhotoStore();
    await store.add(photo('a', 100));

    await store.remove('a');
    expect(await store.list()).toEqual([]);
  });

  it('超过容量上限时丢弃最旧的照片', async () => {
    const store = createMemoryPhotoStore(2);
    await store.add(photo('a', 100));
    await store.add(photo('b', 200));
    await store.add(photo('c', 300));

    const list = await store.list();
    expect(list.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('清空后列表为空', async () => {
    const store = createMemoryPhotoStore();
    await store.add(photo('a', 100));

    await store.clear();
    expect(await store.list()).toEqual([]);
  });
});

describe('IndexedDB 照片存储', () => {
  const uniqueDbName = (): string =>
    `gpl-test-photos-${Math.random().toString(36).slice(2)}`;

  it('照片被持久化，重新打开数据库仍能读回', async () => {
    const dbName = uniqueDbName();
    const store = createIndexedDbPhotoStore({ dbName });
    await store.add(photo('a', 100));

    const reopened = createIndexedDbPhotoStore({ dbName });
    const list = await reopened.list();

    expect(list.map((item) => item.id)).toEqual(['a']);
    expect(list[0].dataUrl).toBe('data:image/png;base64,a');
  });

  it('删除与清空在数据库中生效', async () => {
    const store = createIndexedDbPhotoStore({ dbName: uniqueDbName() });
    await store.add(photo('b', 200));

    await store.remove('b');
    expect(await store.list()).toEqual([]);

    await store.add(photo('c', 300));
    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it('超过容量上限时丢弃最旧的照片', async () => {
    const store = createIndexedDbPhotoStore({ dbName: uniqueDbName(), limit: 2 });
    await store.add(photo('a', 100));
    await store.add(photo('b', 200));
    await store.add(photo('c', 300));

    const list = await store.list();
    expect(list.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('写入失败时照片仍能在相册里看到（降级到内存）', async () => {
    const dbName = uniqueDbName();
    // 预建一个 keyPath 不匹配的库：写入会失败，读取正常
    await new Promise<void>((resolve) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('photos', { keyPath: 'nope' });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });

    const store = createIndexedDbPhotoStore({ dbName });
    await store.add(photo('a', 100));

    const list = await store.list();
    expect(list.map((item) => item.id)).toEqual(['a']);
  });
});

describe('默认照片存储', () => {
  it('浏览器不支持 IndexedDB 时降级为内存存储，仍可存取', async () => {
    const original = globalThis.indexedDB;
    Reflect.deleteProperty(globalThis, 'indexedDB');
    try {
      const store = createDefaultPhotoStore();
      await store.add(photo('a', 100));

      const list = await store.list();
      expect(list).toHaveLength(1);
      expect(list[0].dataUrl).toBe('data:image/png;base64,a');
    } finally {
      globalThis.indexedDB = original;
    }
  });

  it('浏览器支持 IndexedDB 时照片写进本地数据库', async () => {
    const store = createDefaultPhotoStore();
    await store.add(photo('x', 100));

    const list = await store.list();
    expect(list.some((item) => item.id === 'x')).toBe(true);
  });
});