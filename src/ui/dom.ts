/**
 * Safe DOM element builder.
 * Never uses innerHTML; all user-provided strings are assigned via textContent.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: {
    className?: string;
    text?: string;
    title?: string;
    type?: string;
    value?: string;
    placeholder?: string;
    maxLength?: number;
    href?: string;
    target?: string;
    rel?: string;
    ariaLabel?: string;
    disabled?: boolean;
    onClick?: (ev: MouseEvent) => void;
    onInput?: (ev: Event) => void;
  },
  children?: ReadonlyArray<Node | string | null | undefined>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    if (attrs.className) node.className = attrs.className;
    if (attrs.text !== undefined) node.textContent = attrs.text;
    if (attrs.title) node.title = attrs.title;
    if (attrs.ariaLabel) node.setAttribute('aria-label', attrs.ariaLabel);
    if (attrs.type && 'type' in node) {
      (node as HTMLButtonElement | HTMLInputElement).type = attrs.type;
    }
    if (attrs.value !== undefined && 'value' in node) {
      (node as HTMLInputElement | HTMLTextAreaElement).value = attrs.value;
    }
    if (attrs.placeholder && 'placeholder' in node) {
      (node as HTMLInputElement | HTMLTextAreaElement).placeholder = attrs.placeholder;
    }
    if (attrs.maxLength !== undefined && 'maxLength' in node) {
      (node as HTMLInputElement | HTMLTextAreaElement).maxLength = attrs.maxLength;
    }
    if (attrs.href && node instanceof HTMLAnchorElement) {
      node.href = attrs.href;
    }
    if (attrs.target && node instanceof HTMLAnchorElement) {
      node.target = attrs.target;
    }
    if (attrs.rel && node instanceof HTMLAnchorElement) {
      node.rel = attrs.rel;
    }
    if (attrs.disabled && 'disabled' in node) {
      (node as HTMLButtonElement | HTMLInputElement).disabled = true;
    }
    if (attrs.onClick) {
      const handler = attrs.onClick;
      node.addEventListener('click', (ev) => {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(6);
        }
        handler(ev as MouseEvent);
      });
    }
    if (attrs.onInput) {
      const handler = attrs.onInput;
      node.addEventListener('input', (ev) => handler(ev));
    }
  }
  if (children) {
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

/**
 * Renders relaxed multicolor joyful typography (word-by-word or letter-by-letter)
 * safely using textContent spans styled with CSS theme-aware color tokens.
 */
export function buildColorfulText(
  text: string,
  mode: 'words' | 'letters' = 'words',
): DocumentFragment {
  const frag = document.createDocumentFragment();
  const units = mode === 'letters' ? Array.from(text) : text.split(/(\s+)/);
  let colorIdx = 0;

  for (const unit of units) {
    if (!unit) continue;
    if (/^\s+$/.test(unit)) {
      frag.append(document.createTextNode(unit));
      continue;
    }
    const span = document.createElement('span');
    span.className = `playful-c${colorIdx % 6}`;
    span.textContent = unit;
    frag.append(span);
    colorIdx += 1;
  }
  return frag;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
let prismGradSeq = 0;

/**
 * Creates a glossy 3D chrome-rimmed Liquid Glass orb containing a vibrant
 * 4-color prism star (matching the uploaded Liquid Glass pill reference).
 */
export function createLiquidOrb(iconPaths?: readonly string[], size = 16): HTMLSpanElement {
  if (!iconPaths) {
    prismGradSeq += 1;
    const gradId = `buki-prism-${prismGradSeq}`;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(SVG_NS, 'defs');
    const lg = document.createElementNS(SVG_NS, 'linearGradient');
    lg.setAttribute('id', gradId);
    lg.setAttribute('x1', '12%');
    lg.setAttribute('y1', '10%');
    lg.setAttribute('x2', '86%');
    lg.setAttribute('y2', '92%');

    const stops: Array<[string, string]> = [
      ['0%', '#FF7868'],
      ['34%', '#FFE484'],
      ['64%', '#FFFFFF'],
      ['100%', '#4C9EFF'],
    ];
    for (const [offset, color] of stops) {
      const st = document.createElementNS(SVG_NS, 'stop');
      st.setAttribute('offset', offset);
      st.setAttribute('stop-color', color);
      lg.appendChild(st);
    }
    defs.appendChild(lg);
    svg.appendChild(defs);

    const star = document.createElementNS(SVG_NS, 'path');
    star.setAttribute(
      'd',
      'M12 2.2C12.7 7.6 16.4 11.3 21.8 12C16.4 12.7 12.7 16.4 12 21.8C11.3 16.4 7.6 12.7 2.2 12C7.6 11.3 11.3 7.6 12 2.2Z',
    );
    star.setAttribute('fill', `url(#${gradId})`);
    svg.appendChild(star);

    return el('span', { className: 'liquid-orb' }, [svg]);
  }

  return el('span', { className: 'liquid-orb' }, [createSvgIcon(iconPaths, size)]);
}

/**
 * Lightweight pointer specular tracking for Liquid Glass controls via event delegation.
 */
let specularBound = false;
export function initLiquidSpecularTracking(): void {
  if (specularBound || typeof document === 'undefined') return;
  specularBound = true;

  document.addEventListener(
    'pointermove',
    (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>(
        '.btn, .option-pill, .flower-pill, .island-tab, .zoom-btn',
      );
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const xPct = Math.round(((ev.clientX - rect.left) / rect.width) * 100);
      const yPct = Math.round(((ev.clientY - rect.top) / rect.height) * 100);
      target.style.setProperty('--gx', `${xPct}%`);
      target.style.setProperty('--gy', `${yPct}%`);
    },
    { passive: true },
  );
}

export function createSvgIcon(paths: readonly string[], size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

export const ICONS = {
  flower: [
    'M12 22v-9',
    'M12 13c-3.5 0-6-2.5-6-6 2.8 0 4.8 1.2 6 3 1.2-1.8 3.2-3 6-3 0 3.5-2.5 6-6 6Z',
    'M12 10c-1.5-2.5-1.5-5.5 0-8 1.5 2.5 1.5 5.5 0 8Z',
  ],
  heart: [
    'M12 21s-7-4.4-9.2-8.4C1.2 9.4 2.8 5.5 6.5 5.2c2-.2 3.8 1 5.5 2.8 1.7-1.8 3.5-3 5.5-2.8 3.7.3 5.3 4.2 3.7 7.4C19 16.6 12 21 12 21Z',
  ],
  star: [
    'M12 3l2.6 5.9L21 10l-4.7 4.2 1.3 6.3L12 17.3 6.4 20.5l1.3-6.3L3 10l6.4-1.1L12 3Z',
  ],
  moon: ['M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z'],
  sparkle: [
    'M12 2c.4 5.2 4.8 9.6 10 10-5.2.4-9.6 4.8-10 10-.4-5.2-4.8-9.6-10-10 5.2-.4 9.6-4.8 10-10Z',
  ],
  music: [
    'M9 18V5l12-2v13',
    'M6 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
    'M18 16a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
  ],
  mute: ['M11 5L6 9H2v6h4l5 4V5Z', 'M22 9l-6 6', 'M16 9l6 6'],
  volume: [
    'M11 5L6 9H2v6h4l5 4V5Z',
    'M15.5 8.5a5 5 0 0 1 0 7',
    'M19 5a9.5 9.5 0 0 1 0 14',
  ],
  share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
  download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  refresh: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  pen: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z'],
  copy: ['M9 9h11v11H9z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
  eye: [
    'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z',
    'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6Z',
  ],
  shield: ['M12 2l7 4v6c0 5-3.4 9.2-7 10-3.6-.8-7-5-7-10V6l7-4Z'],
  chevronDown: ['M6 9l6 6 6-6'],
  chevronUp: ['M18 15l-6-6-6 6'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  note: ['M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Z', 'M8 9h8', 'M8 13h6'],
  atmosphere: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z', 'M19 3v4', 'M17 5h4'],
  close: ['M18 6L6 18', 'M6 6l12 12'],
  video: ['M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14', 'M3 8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Z'],
  lock: ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z'],
  wand: ['M15 4V2', 'M15 16v-2', 'M8 9h2', 'M20 9h2', 'M17.8 11.8L19 13', 'M15 9h.01', 'M17.8 6.2L19 5', 'M3 21l9-9', 'M12.2 6.2L11 5'],
  reply: ['M9 14L4 9l5-5', 'M20 20v-7a4 4 0 0 0-4-4H4'],
} as const;

let toastTimer: number | null = null;

export function showToast(message: string): void {
  let node = document.querySelector<HTMLDivElement>('.toast');
  if (!node) {
    node = el('div', { className: 'toast' });
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.classList.add('is-visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    node?.classList.remove('is-visible');
  }, 2600);
}
