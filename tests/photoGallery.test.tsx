import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PhotoGallery } from '../src/ui/PhotoGallery';
import type { PhotoRecord } from '../src/core/camera/photoStore';

const sample: PhotoRecord = {
  id: 'p1',
  dataUrl: 'data:image/png;base64,AAA',
  createdAt: 1000,
  width: 480,
  height: 640,
};

describe('PhotoGallery', () => {
  it('展示已拍照片的缩略图', () => {
    render(
      <PhotoGallery photos={[sample]} onDownload={vi.fn()} onDelete={vi.fn()} />
    );

    const image = screen.getByRole('img', { name: '本地照片 1' });
    expect(image).toHaveAttribute('src', sample.dataUrl);
  });

  it('没有照片时给出空状态提示', () => {
    render(<PhotoGallery photos={[]} onDownload={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByText('还没有照片，做一个 OK 手势即可拍照')).toBeInTheDocument();
  });

  it('点击下载按钮把照片交给下载回调', () => {
    const onDownload = vi.fn();
    render(
      <PhotoGallery photos={[sample]} onDownload={onDownload} onDelete={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: '下载 本地照片 1' }));
    expect(onDownload).toHaveBeenCalledWith(sample);
  });

  it('点击删除按钮把照片 id 交给删除回调', () => {
    const onDelete = vi.fn();
    render(
      <PhotoGallery photos={[sample]} onDownload={vi.fn()} onDelete={onDelete} />
    );

    fireEvent.click(screen.getByRole('button', { name: '删除 本地照片 1' }));
    expect(onDelete).toHaveBeenCalledWith('p1');
  });
});