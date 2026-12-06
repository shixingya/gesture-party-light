import { describe, expect, it } from 'vitest';
import {
  PHOTO_AUTO_DOWNLOAD_KEY,
  loadPhotoAutoDownload,
  savePhotoAutoDownload,
} from '../src/core/camera/photoPrefs';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: () => null,
    length: map.size,
  } as unknown as Storage;
}

describe('loadPhotoAutoDownload', () => {
  it('没有保存过时默认开启', () => {
    expect(loadPhotoAutoDownload(fakeStorage())).toBe(true);
  });

  it('读回已保存的关闭状态', () => {
    const storage = fakeStorage({ [PHOTO_AUTO_DOWNLOAD_KEY]: 'false' });

    expect(loadPhotoAutoDownload(storage)).toBe(false);
  });

  it('存储不可用时返回默认值', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
    } as unknown as Storage;

    expect(loadPhotoAutoDownload(broken)).toBe(true);
  });
});

describe('savePhotoAutoDownload', () => {
  it('保存后能读回', () => {
    const storage = fakeStorage();

    savePhotoAutoDownload(false, storage);

    expect(loadPhotoAutoDownload(storage)).toBe(false);
  });
});
