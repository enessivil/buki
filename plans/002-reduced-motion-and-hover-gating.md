# 002 — Reduced-Motion Preservation & Touch Hover Gating

- **Status**: DONE
- **Commit**: `1f1a639`
- **Severity**: HIGH
- **Category**: Accessibility
- **Estimated scope**: 3 files (`base.css`, `workshop.css`, `surprise.css`)

## Problem

1. `src/styles/base.css:332-339` uses a blanket `* { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }` rule under `@media (prefers-reduced-motion: reduce)`. This nukes helpful opacity/color transitions (modal backdrops, toasts, curtain fade) instead of dropping only spatial movement.
2. `:hover` rules on `.btn`, `.btn::before`, `.btn-ghost`, `.dock-tab`, `.flower-pill`, `.option-pill`, and `.stem-remove` are not wrapped in `@media (hover: hover) and (pointer: fine)`, causing stuck hover highlights after touch taps on iOS/Android.

```css
/* src/styles/base.css:332-339 — current */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

## Target

1. Under `@media (prefers-reduced-motion: reduce)`, replace movement/scale keyframes (`modalReveal`, `stageEntrance`, `chipPop`, `sealPulse`, `shockwaveExpand`) with gentle `180ms ease` opacity fades or disabled decorative motion, while preserving subtle `opacity`/`background`/`color` feedback transitions.
2. Wrap all `:hover` visual transitions across `base.css` and `workshop.css` in `@media (hover: hover) and (pointer: fine)`.

```css
/* src/styles/base.css — target */
@media (hover: hover) and (pointer: fine) {
  .btn:hover:not(:disabled) {
    background: var(--glass-pill-bg-hover);
    box-shadow: var(--glass-pill-shadow-hover);
  }
  .btn:hover:not(:disabled)::before {
    opacity: 1;
  }
  .btn-ghost:hover:not(:disabled) {
    background: var(--surface-chip-hover);
    box-shadow: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .modal-card,
  .envelope-card,
  .atelier-bottom,
  .draw-floating-bar,
  .stem-chip {
    animation: fadeIn 180ms ease both;
  }

  .wax-seal,
  .seal-shockwave {
    animation: none;
  }

  .btn,
  .flower-pill,
  .option-pill,
  .swatch-btn,
  .pixel-florist-frame {
    transition: background 150ms ease, color 150ms ease, border-color 150ms ease, opacity 150ms ease;
  }

  .btn:active:not(:disabled),
  .flower-pill:active,
  .option-pill:active,
  .pixel-florist-frame:active {
    transform: none;
  }

  .toast {
    transform: translateX(-50%) translateY(0) scale(1);
    transition: opacity 180ms ease;
  }

  .seal-curtain {
    transition: opacity 220ms ease;
  }

  .seal-curtain.is-opening {
    transform: none;
    filter: none;
  }
}
```

## Repo conventions to follow

- Global accessibility overrides live at the bottom of `src/styles/base.css` (and component-specific reduced-motion overrides match the same selectors).
- JS components (`renderer.ts:97`, `pixelFlorist.ts:133`, `dialogueBubble.ts:18`) already query `window.matchMedia('(prefers-reduced-motion: reduce)')`.

## Steps

1. In `src/styles/base.css`, wrap `.btn:hover:not(:disabled)`, `.btn:hover:not(:disabled)::before`, and `.btn-ghost:hover:not(:disabled)` inside `@media (hover: hover) and (pointer: fine)`.
2. In `src/styles/base.css:332-339`, replace the global `0.01ms !important` rule with the targeted reduced-motion block above that drops spatial transforms/pulse/shockwave while retaining `150–220ms ease` opacity and color feedback.
3. In `src/styles/workshop.css`, wrap `.dock-tab:hover`, `.flower-pill:hover`, `.option-pill:hover`, and `.stem-remove:hover` inside `@media (hover: hover) and (pointer: fine)`.

## Boundaries

- Do NOT modify `src/engine/renderer.ts` or `src/ui/pixelFlorist.ts` reduced-motion guards (they already handle JS motion cleanly).
- Do NOT remove `:focus-visible` outlines.

## Verification

- **Mechanical**: `npm run typecheck && npm run lint && npm run build`.
- **Feel check**:
  - In Chrome DevTools Rendering panel, enable **Emulate CSS media feature `prefers-reduced-motion: reduce`**. Open the `Yasal` modal, trigger a toast, and open the wax envelope (`Önizle` → `Buketi aç`); confirm zero scale/translate/pulse/shockwave movement while smooth `~180ms` opacity fades still aid comprehension.
  - Emulate a touch mobile device (`390x844`) and tap flower pills; confirm no sticky hover highlights linger after release.
- **Done when**: Zero `0.01ms !important` rules remain and every `:hover` block is inside `@media (hover: hover) and (pointer: fine)`.
