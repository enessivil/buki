# 003 — Interruptible Dialogue & Single-Chip Stem Entrance

- **Status**: DONE
- **Commit**: `1f1a639`
- **Severity**: HIGH
- **Category**: Interruptibility & Purpose
- **Estimated scope**: 3 files (`src/ui/dialogueBubble.ts`, `src/ui/workshopView.ts`, `src/styles/workshop.css`)

## Problem

1. `src/ui/dialogueBubble.ts:65-68` forces a synchronous layout reflow (`void this.element.offsetWidth`) to restart `@keyframes speakingPop` on every flower click, causing visible jitter on rapid taps.
2. `src/styles/workshop.css:369` applies `animation: chipPop 0.24s var(--ease-spring)` to every `.stem-chip`. Because `src/ui/workshopView.ts:563` recreates all chips via `trayEl.replaceChildren(...)` on every add/remove/recolor, all unchanged existing chips replay `scale(0.86) -> 1` simultaneously on every click.

```ts
// src/ui/dialogueBubble.ts:65-68 — current
this.element.classList.remove('is-speaking-pop');
void this.element.offsetWidth;
this.element.classList.add('is-speaking-pop');
```

```css
/* src/styles/workshop.css:369, 512-520 — current */
.stem-chip {
  animation: chipPop 0.24s var(--ease-spring);
}
@keyframes chipPop {
  from { opacity: 0; transform: scale(0.86); }
  to { opacity: 1; transform: scale(1); }
}
```

## Target

1. Remove `.is-speaking-pop`, forced `offsetWidth` reflow, and `@keyframes speakingPop` completely; let the already-interruptible animated pixel-art florist (`PixelFloristCanvas`) carry character reactions smoothly.
2. Apply `.stem-chip.is-new` (`animation: chipPop 160ms var(--ease-out) both;` from `scale(0.94)` + `opacity: 0`) **only** to the newly added stem index when `addFlower()` is invoked; existing unchanged chips stay completely still during re-renders.

## Repo conventions to follow

- `WorkshopView` tracks transient interaction state on private class fields (e.g., `private lastAddedSpecies?: FlowerSpecies;`). Add `private newlyAddedStemIndex: number | null = null;` and clear it immediately after `renderFlowersTab()` consumes it.

## Steps

1. In `src/ui/dialogueBubble.ts:65-68`, delete the three `.is-speaking-pop` / `offsetWidth` lines.
2. In `src/styles/workshop.css`, delete `.dialogue-card.is-speaking-pop` (`lines 127-129`) and `@keyframes speakingPop` (`lines 500-510`).
3. In `src/styles/workshop.css`, remove `animation: chipPop ...` from `.stem-chip` (`line 369`), add `.stem-chip.is-new { animation: chipPop var(--dur-press) var(--ease-out) both; }`, and tighten `@keyframes chipPop` starting transform from `scale(0.86)` to `scale(0.94)`.
4. In `src/ui/workshopView.ts`:
   - Add `private newlyAddedStemIndex: number | null = null;` to `WorkshopView`.
   - In `addFlower()`, set `this.newlyAddedStemIndex = this.config.flowers.length;` right before updating `this.config.flowers`.
   - In `renderFlowersTab()`, apply class `stem-chip${idx === this.newlyAddedStemIndex ? ' is-new' : ''}` on each stem chip, then reset `this.newlyAddedStemIndex = null;` after building the list.

## Boundaries

- Do NOT alter `PixelFloristCanvas` mouth/heart animations or `DialogueEngine` rules.
- Do NOT introduce virtual DOM or external libraries.

## Verification

- **Mechanical**: `npm run typecheck && npm run lint && npm test && npm run build`.
- **Feel check**:
  - Rapidly click `Lale`, `Gül`, `Papatya`, `Lavanta` 5 times in a row. Confirm the dialogue bubble never twitches or jumps, and ONLY the newly appended chip animates in while the first 6 chips remain rock-steady.
  - Click a stem dot to recolor an existing flower or click `×` to remove one; confirm zero sibling chips bounce.
- **Done when**: Zero `offsetWidth` reflow hacks remain, `@keyframes speakingPop` is removed, and only newly added `.stem-chip.is-new` nodes animate.
