import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ControlPanel } from '../src/ui/ControlPanel';
import { DEFAULT_CONFIG } from '../src/core/config';

function renderPanel(overrides: Partial<Parameters<typeof ControlPanel>[0]> = {}) {
  const props = {
    config: DEFAULT_CONFIG,
    onChange: vi.fn(),
    onSceneChange: vi.fn(),
    onSavePreset: vi.fn(),
    onFullscreen: vi.fn(),
    variantIndex: 0,
    onVariantChange: vi.fn(),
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
});