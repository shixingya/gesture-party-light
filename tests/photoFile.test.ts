import { describe, expect, it } from 'vitest';
import {
  createPhotoId,
  createPhotoRecord,
  downloadPhoto,
  photoFileName,
} from '../src/core/camera/photoFile';
import type { PhotoRecord } from '../src/core/camera/photoStore';

function record(createdAt: number): PhotoRecord {
  return {
    id: 'p1',
    dataUrl: 'data:image/png;base64,AAA',
    createdAt,
    width: 480,
    height: 640,
  };
}

describe('createPhotoId', () => {
  it('同一毫秒内也不产生重复 id', () => {
    expect(createPhotoId(1000)).not.toBe(createPhotoId(1000));
  });
});

describe('createPhotoRecord', () => {
  it('按拍摄时间与画面尺寸生成记录', () => {
    const photo = createPhotoRecord(
      { dataUrl: 'data:image/png;base64,AAA', width: 480, height: 640 },
      1000
    );

    expect(photo.createdAt).toBe(1000);
    expect(photo.width).toBe(480);
    expect(photo.height).toBe(640);
    expect(photo.dataUrl).toBe('data:image/png;base64,AAA');
    expect(photo.id.length).toBeGreaterThan(0);
  });
});

describe('photoFileName', () => {
  it('文件名带上本地日期与时间', () => {
    const createdAt = new Date(2026, 11, 6, 20, 15, 30).getTime();

    expect(photoFileName(record(createdAt))).toBe('星愿灯牌-20261206-201530.png');
  });

  it('后缀与图片格式一致', () => {
    const createdAt = new Date(2026, 11, 6, 20, 15, 30).getTime();

    expect(
      photoFileName({
        ...record(createdAt),
        dataUrl: 'data:image/jpeg;base64,AAA',
      })
    ).toBe('星愿灯牌-20261206-201530.jpg');
  });
});

describe('downloadPhoto', () => {
  it('触发一次带下载文件名的链接点击', () => {
    const clicks: string[] = [];
    const anchor = {
      href: '',
      download: '',
      click(): void {
        clicks.push(this.download);
      },
    };
    const doc = {
      createElement: () => anchor,
      body: {
        appendChild: () => undefined,
        removeChild: () => undefined,
      },
    };

    const ok = downloadPhoto(
      record(new Date(2026, 11, 6, 20, 15, 30).getTime()),
      doc as unknown as Document
    );

    expect(ok).toBe(true);
    expect(clicks).toEqual(['星愿灯牌-20261206-201530.png']);
    expect(anchor.href).toBe('data:image/png;base64,AAA');
  });

  it('下载失败时返回 false 而不是抛异常', () => {
    const doc = {
      createElement: () => {
        throw new Error('no anchor');
      },
    };

    expect(downloadPhoto(record(0), doc as unknown as Document)).toBe(false);
  });
});
