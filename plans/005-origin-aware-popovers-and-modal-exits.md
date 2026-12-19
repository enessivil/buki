# 005 — Trigger-Origin Popovers, Note/Player Accordions & Modal Exits

- **Status**: DONE
- **Commit**: `1f1a639`
- **Severity**: MEDIUM
- **Category**: Physicality, Origin, Interruptibility & Missed Opportunities
- **Estimated scope**: 4 files (`src/styles/base.css`, `src/styles/surprise.css`, `src/ui/surpriseView.ts`, `src/ui/shareModal.ts`, `src/ui/legalModal.ts`)

## Problem

1. `src/styles/surprise.css:248-257` and `src/ui/surpriseView.ts:119, 151` show/hide the top-right `Çiçeklerin dili` drawer via `style.display = 'none' | 'block'` and center-origin `modalReveal`, so it neither scales from its trigger (`top right`) nor animates out when closed.
2. `src/ui/surpriseView.ts:276-286` toggles the recipient Note Card body (`Gizle / Notu Göster`) via `style.display = 'none'`, causing an abrupt height snap.
3. `src/ui/surpriseView.ts:217-244` inserts/removes the YouTube/Spotify iframe directly into `frameHolder`, abruptly jumping the Note Card height.
4. `src/ui/shareModal.ts` and `src/ui/legalModal.ts` enter with `modalReveal` but vanish instantaneously on close (`backdrop.remove()`).

## Target

1. **Trigger-Origin `Çiçeklerin dili` Popover:** Permanently mounted with `transform-origin: top right`, transitioning `opacity` and `transform` (`scale(0.95) translateY(-6px)` ↔ `scale(1) translateY(0)`) over `180ms var(--ease-out)` via `.is-open` class (`inert` + `pointer-events: none` when closed).
2. **Smooth Note Card Collapse & YouTube/Spotify Accordion:** Both use `grid-template-rows: 1fr / 0fr` + `opacity` over `240ms var(--ease-drawer)` so toggling `Gizle` or `Burada Dinle` glides without jarring vertical jumps.
3. **Crisp Modal Exit Transition:** Adding `.is-closing` fades `.modal-backdrop` and scales `.modal-card` to `scale(0.96) translateY(6px)` over `160ms var(--ease-out)` before removing from DOM.

```css
/* src/styles/surprise.css — target popover & accordions */
.floriography-drawer {
  transform-origin: top right;
  opacity: 0;
  transform: scale(0.95) translateY(-6px);
  pointer-events: none;
  transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
}

.floriography-drawer.is-open {
  opacity: 1;
  transform: scale(1) translateY(0);
  pointer-events: auto;
}

.collapsible-grid {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 240ms var(--ease-drawer), opacity 180ms var(--ease-out);
}

.collapsible-grid.is-collapsed {
  grid-template-rows: 0fr;
  opacity: 0;
}

.collapsible-grid-inner {
  overflow: hidden;
  min-height: 0;
}
```

```css
/* src/styles/base.css — target modal exit */
.modal-backdrop.is-closing {
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms var(--ease-out);
}

.modal-backdrop.is-closing .modal-card {
  opacity: 0;
  transform: translateY(6px) scale(0.96);
  transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
}
```

## Repo conventions to follow

- Modals (`shareModal.ts`, `legalModal.ts`) already centralize closing in a single `close()` function hooked to backdrop click, button click, and `Escape` keydown.
- Guard `close()` with a `closing` boolean so repeated Escape/backdrop taps cannot double-remove.

## Steps

1. In `src/styles/base.css`, add `.modal-backdrop.is-closing` and `.modal-backdrop.is-closing .modal-card` exit rules (`160ms var(--ease-out)`).
2. In `src/ui/shareModal.ts` and `src/ui/legalModal.ts`, update `close()` to add `.is-closing` to `backdrop`, remove the keydown listener immediately, and call `backdrop.remove()` after `170ms` (with a `closing` guard).
3. In `src/styles/surprise.css`, update `.floriography-drawer` to use `transform-origin: top right`, default closed state (`opacity: 0`, `scale(0.95) translateY(-6px)`), `.floriography-drawer.is-open`, and add `.collapsible-grid` + `.collapsible-grid-inner` utilities.
4. In `src/ui/surpriseView.ts`:
   - Remove `floriographyDrawer.style.display = 'none'`; initialize `floriographyDrawer.inert = true;` and toggle `.is-open` + `inert` on button click.
   - Wrap `noteBodyWrap` in `.collapsible-grid` > `.collapsible-grid-inner` and toggle `.is-collapsed` instead of `style.display`.
   - Wrap `frameHolder` (YouTube/Spotify player container) in `.collapsible-grid is-collapsed` > `.collapsible-grid-inner`, expanding cleanly on `"Burada Dinle"` click and removing the iframe cleanly after `250ms` when hiding so audio stops cleanly without a height snap.

## Boundaries

- Keep modals centered (`transform-origin: center` is correct for modals; only `.floriography-drawer` uses `top right`).
- Preserve click-to-load privacy consent for YouTube/Spotify iframes (never mount the iframe before `"Burada Dinle"` is clicked).

## Verification

- **Mechanical**: `npm run typecheck && npm run lint && npm test && npm run build`.
- **Feel check**:
  - Open Surprise Mode (`Önizle` → `Buketi aç`), spam `Çiçeklerin dili` rapidly; confirm the popover smoothly scales from the top-right trigger and reverses cleanly mid-motion without restarting.
  - Toggle `Gizle / Notu Göster` and `Burada Dinle / Oynatıcıyı Gizle`; confirm smooth vertical glide with zero teleporting.
  - Open and close `Yasal` and `Buketi sar` modals via button, backdrop, and `Escape`; confirm crisp `160ms` exit fade+scale.
- **Done when**: Zero `style.display` toggles remain in `src/ui/surpriseView.ts`, modals animate cleanly on exit, and `Çiçeklerin dili` scales from `top right`.
