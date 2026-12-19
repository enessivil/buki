# 001 — Motion Tokens & Crisp Press Feedback

- **Status**: DONE
- **Commit**: `1f1a639`
- **Severity**: HIGH
- **Category**: Easing, Duration, Physicality & Cohesion
- **Estimated scope**: 4 files (`tokens.css`, `base.css`, `workshop.css`, `surprise.css`, `surpriseView.ts`)

## Problem

1. `src/styles/tokens.css:6-7` defines only two curves (`--ease-cinematic` and an overshooting `--ease-spring`) and no duration tokens, while `src/ui/surpriseView.ts:323` hardcodes an inline `cubic-bezier(0.22, 1, 0.36, 1)`.
2. Frequent interactive presses in `src/styles/base.css:107-110, 142` and `src/styles/workshop.css:143, 294, 326, 415` animate `transform` for `200ms–240ms` with overshooting `--ease-spring` (`cubic-bezier(0.34, 1.56, 0.64, 1)`), exceeding the `100–160ms` button press budget and feeling rubbery on repeated taps.
3. `src/styles/surprise.css:161` transitions `.seal-curtain` `filter` with bare `0.72s ease`, trailing blur frames too long on Safari.

```css
/* src/styles/tokens.css:6-7 — current */
--ease-cinematic: cubic-bezier(0.22, 1, 0.36, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

/* src/styles/base.css:107-110 — current */
transition:
  transform 0.24s var(--ease-spring),
  background 0.2s ease,
  box-shadow 0.22s ease;

/* src/styles/surprise.css:161 — current */
transition: opacity 0.72s var(--ease-cinematic), transform 0.72s var(--ease-cinematic), filter 0.72s ease;
```

## Target

Introduce Emil Kowalski's canonical easing and duration tokens in `src/styles/tokens.css`, apply crisp `160ms var(--ease-out)` + `scale(0.97)` press feedback across all buttons/pills/swatches, use `400ms ease` for `.toast` opacity/transform, and bring `.seal-curtain` dissolve to `500ms var(--ease-out)`:

```css
/* src/styles/tokens.css — target */
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

--dur-press: 160ms;
--dur-fast: 180ms;
--dur-drawer: 280ms;
--dur-toast: 400ms;
--dur-reveal: 500ms;
```

## Repo conventions to follow

- All design tokens live in `:root` at the top of `src/styles/tokens.css`.
- Stylesheets never use Tailwind or JS animation libraries; plain CSS custom properties are consumed directly across `base.css`, `workshop.css`, and `surprise.css`.

## Steps

1. In `src/styles/tokens.css:6-7`, replace `--ease-cinematic` with `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);`, keep `--ease-spring` strictly for rare celebratory moments, and add `--dur-press: 160ms; --dur-fast: 180ms; --dur-drawer: 280ms; --dur-toast: 400ms; --dur-reveal: 500ms;`.
2. In `src/styles/base.css`:
   - Update `.btn` (`lines 107-110`) to `transition: transform var(--dur-press) var(--ease-out), background 180ms ease, box-shadow 180ms ease;` and `.btn:active:not(:disabled)` (`line 142`) to `transform: scale(0.97);`.
   - Update `.toast` (`line 241`) to `transition: opacity var(--dur-toast) ease, transform var(--dur-toast) var(--ease-out);`.
   - Update `.modal-backdrop` (`line 260`) to `animation: fadeIn var(--dur-fast) var(--ease-out);` and `.modal-card` (`line 273`) to `animation: modalReveal 240ms var(--ease-out);`.
3. In `src/styles/workshop.css`:
   - Update `.pixel-florist-frame` (`line 143`) to `transition: transform var(--dur-press) var(--ease-out);` and `:active` to `transform: scale(0.96);`.
   - Update `.swatch-btn` (`line 294`) to `transition: transform var(--dur-press) var(--ease-out), border-color 160ms ease;`.
   - Update `.flower-pill` (`line 326`) to `transition: background 160ms ease, border-color 160ms ease, transform var(--dur-press) var(--ease-out);` and `:active` (`line 335`) to `transform: scale(0.97);`.
   - Update `.option-pill` (`line 415`) to `transition: background 160ms ease, border-color 160ms ease, transform var(--dur-press) var(--ease-out);` and add `.option-pill:active { transform: scale(0.97); }`.
   - Update `.atelier-bottom` (`line 109`) to `animation: stageEntrance 420ms var(--ease-out) both;`.
4. In `src/styles/surprise.css` and `src/ui/surpriseView.ts`:
   - Update `.seal-curtain` (`surprise.css:161`) to `transition: opacity var(--dur-reveal) var(--ease-out), transform var(--dur-reveal) var(--ease-out), filter var(--dur-reveal) var(--ease-out);`.
   - Update `.envelope-card` (`surprise.css:185`) to `animation: modalReveal 360ms var(--ease-out);`.
   - Update `.seal-shockwave` (`surprise.css:220`) to `animation: shockwaveExpand 700ms var(--ease-out) forwards;`.
   - In `src/ui/surpriseView.ts:323`, replace `shell.style.transition = 'opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.22s';` with `shell.style.transition = 'opacity var(--dur-reveal) var(--ease-out) 180ms';` and update curtain removal timeout (`line 352`) to `560`.

## Boundaries

- Do NOT modify 3D Canvas math (`src/engine/*`) or pixel-art sprite frame timings (`src/ui/pixelFlorist.ts`).
- Do NOT add external dependencies.

## Verification

- **Mechanical**: `npm run typecheck && npm run lint && npm test && npm run build` — all pass with 0 errors.
- **Feel check**:
  - Rapidly click `.flower-pill` (`Lale`, `Gül`, `Papatya`) and `.btn-primary` (`Buketi sar`); confirm press response snaps cleanly in `160ms` without spring wobble.
  - Open DevTools Animations panel at 10% speed while clicking `Buketi aç`; confirm curtain dissolve and shell fade share the same deceleration curve with no trailing blur stall.
- **Done when**: Zero references to `--ease-cinematic` or inline `cubic-bezier(` remain outside `src/styles/tokens.css`, and all button/pill presses use `160ms var(--ease-out)`.
