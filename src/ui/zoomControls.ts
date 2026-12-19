import type { BouquetRenderer } from '../engine/renderer';
import { createSvgIcon, el, ICONS } from './dom';

export interface ZoomControlsHandle {
  element: HTMLElement;
  setPercent: (percent: number) => void;
}

/**
 * Shared floating Liquid Glass zoom pill (+ / % / - / reset)
 * for both Workshop and Surprise views.
 */
export function createZoomControls(renderer: BouquetRenderer): ZoomControlsHandle {
  const readout = el('button', {
    className: 'zoom-readout',
    type: 'button',
    text: `${renderer.getZoomPercent()}%`,
    title: 'Yakınlaştırmayı ve açıyı sıfırla',
    ariaLabel: 'Yakınlaştırmayı sıfırla',
    onClick: () => {
      const pct = renderer.resetView();
      readout.textContent = `${pct}%`;
    },
  });

  const zoomInBtn = el(
    'button',
    {
      className: 'zoom-btn',
      type: 'button',
      title: 'Yakınlaştır',
      ariaLabel: 'Yakınlaştır',
      onClick: () => {
        const pct = renderer.zoomIn();
        readout.textContent = `${pct}%`;
      },
    },
    [createSvgIcon(ICONS.plus, 16)],
  );

  const zoomOutBtn = el(
    'button',
    {
      className: 'zoom-btn',
      type: 'button',
      title: 'Uzaklaştır',
      ariaLabel: 'Uzaklaştır',
      onClick: () => {
        const pct = renderer.zoomOut();
        readout.textContent = `${pct}%`;
      },
    },
    [createSvgIcon(ICONS.minus, 16)],
  );

  const resetBtn = el(
    'button',
    {
      className: 'zoom-btn',
      type: 'button',
      title: 'Görünümü sıfırla',
      ariaLabel: 'Görünümü sıfırla',
      onClick: () => {
        const pct = renderer.resetView();
        readout.textContent = `${pct}%`;
      },
    },
    [createSvgIcon(ICONS.refresh, 14)],
  );

  const element = el(
    'div',
    {
      className: 'zoom-pill',
      ariaLabel: 'Yakınlaştırma kontrolleri',
    },
    [zoomInBtn, readout, zoomOutBtn, resetBtn],
  );

  return {
    element,
    setPercent: (percent: number) => {
      readout.textContent = `${percent}%`;
    },
  };
}
