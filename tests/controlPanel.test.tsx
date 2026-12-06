import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ControlPanel } from '../src/ui/ControlPanel';
import { DEFAULT_CONFIG } from '../src/core/config';
import type { SavedPreset } from '../src/core/presets';
import type { PhotoRecord } from '../src/core/camera/photoStore';

const samplePreset: SavedPreset = {
  id: 'p1',
  name: '婚礼现场',
  config: { ...DEFAULT_CONFIG, sceneId: 'wedding' },
  createdAt: 0,
};

const samplePhoto: PhotoRecord = {
  id: 'photo-1',
  dataUrl: 'data:image/png;base64,AAA',
  createdAt: 1000,
  width: 480,
  height: 640,
};

function renderPanel(overrides: Partial<Parameters<typeof ControlPanel>[0]> = {}) {
  const props = {
    config: DEFAULT_CONFIG,
    onChange: vi.fn(),
    onSceneChange: vi.fn(),
    onSavePreset: vi.fn(),
    onFullscreen: vi.fn(),
    variantIndex: 0,
    onVariantChange: vi.fn(),
    presets: [] as SavedPreset[],
    onApplyPreset: vi.fn(),
    onDeletePreset: vi.fn(),
    photos: [] as PhotoRecord[],
    onDownloadPhoto: vi.fn(),
    onDeletePhoto: vi.fn(),
    photoAutoDownload: true,
    onPhotoAutoDownloadChange: vi.fn(),
    ...overrides,
  };
  const view = render(<ControlPanel {...props} />);
  return { props, ...view };
}

describe('ControlPanel', () => {
  it('renders the first name input and reports every change', () => {
    const { props } = renderPanel();

    const input = screen.getByLabelText('姓名1');
    fireEvent.change(input, { target: { value: '小明' } });

    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ name1: '小明' })
    );
  });

  it('renders the second name input for the wedding scene only', () => {
    const { rerender, props } = renderPanel({
      config: { ...DEFAULT_CONFIG, sceneId: 'wedding' },
    });

    expect(screen.getByLabelText('姓名2')).toBeInTheDocument();

    rerender(
      <ControlPanel {...props} config={{ ...DEFAULT_CONFIG, sceneId: 'twelveGods' }} />
    );
    expect(screen.queryByLabelText('姓名2')).toBeNull();
  });

  it('reports a scene change when a scene tab is clicked', () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: '婚礼' }));

    expect(props.onSceneChange).toHaveBeenCalledWith('wedding');
  });

  it('toggles the subtitle', () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByLabelText('显示副标题'));

    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ showSubtitle: false })
    );
  });

  it('changes the particle density', () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByLabelText('高'));

    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ quality: 'high' })
    );
  });

  it('switches the copy variant', () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: '文案 2' }));

    expect(props.onVariantChange).toHaveBeenCalledWith(1);
  });

  it('主标题与副标题输入框的占位符显示当前变体的实际文案', () => {
    renderPanel();

    const title = screen.getByLabelText('主标题文案') as HTMLInputElement;
    const subtitle = screen.getByLabelText('副标题文案') as HTMLInputElement;

    expect(title.placeholder).toContain('生日快乐');
    expect(subtitle.placeholder.length).toBeGreaterThan(0);
  });

  it('保存本地预设时把输入的名称传给回调', () => {
    const { props } = renderPanel();

    fireEvent.change(screen.getByLabelText('预设名称'), {
      target: { value: '小美生日' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存预设' }));

    expect(props.onSavePreset).toHaveBeenCalledWith('小美生日');
  });

  it('列出已保存的本地预设，可套用与删除', () => {
    const { props } = renderPanel({ presets: [samplePreset] });

    fireEvent.click(screen.getByRole('button', { name: '套用 婚礼现场' }));
    expect(props.onApplyPreset).toHaveBeenCalledWith(samplePreset);

    fireEvent.click(screen.getByRole('button', { name: '删除 婚礼现场' }));
    expect(props.onDeletePreset).toHaveBeenCalledWith('p1');
  });

  it('本地相册展示已拍照片并可删除', () => {
    const { props } = renderPanel({ photos: [samplePhoto] });

    expect(screen.getByRole('img', { name: '本地照片 1' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '删除 本地照片 1' }));
    expect(props.onDeletePhoto).toHaveBeenCalledWith('photo-1');
  });

  it('本地相册提供下载与自动下载开关', () => {
    const { props } = renderPanel({ photos: [samplePhoto] });

    fireEvent.click(screen.getByRole('button', { name: '下载 本地照片 1' }));
    expect(props.onDownloadPhoto).toHaveBeenCalledWith(samplePhoto);

    fireEvent.click(screen.getByLabelText('键盘拍照时同时下载到本机'));
    expect(props.onPhotoAutoDownloadChange).toHaveBeenCalledWith(false);
  });

  it('文案输入框有长度上限，避免超长文案把灯牌撑变形', () => {
    renderPanel();

    const title = screen.getByLabelText('主标题文案') as HTMLInputElement;
    const subtitle = screen.getByLabelText('副标题文案') as HTMLInputElement;
    const name = screen.getByLabelText('姓名1') as HTMLInputElement;

    expect(title.maxLength).toBeGreaterThan(0);
    expect(subtitle.maxLength).toBeGreaterThan(0);
    expect(name.maxLength).toBeGreaterThan(0);
  });
});