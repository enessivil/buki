# 004 — Smooth Grid Dock Collapse & Tab Crossfade

- **Status**: DONE
- **Commit**: `1f1a639`
- **Severity**: MEDIUM
- **Category**: Performance, Interruptibility & Missed Opportunity
- **Estimated scope**: 2 files (`src/styles/workshop.css`, `src/ui/workshopView.ts`)

## Problem

1. `src/styles/workshop.css:198, 213-215` declares `transition: max-height 0.32s var(--ease-cinematic)` on `.atelier-dock`, but `.atelier-dock.is-collapsed .dock-tray { display: none; }` prevents any transition from occurring — the dock tray snaps shut instantaneously.
2. Switching between the 5 dock tabs (`Çiçekler`, `Tarifler`, `Çiz & Süsle`, `Atmosfer`, `Not & Sar`) replaces `.dock-tray` children abruptly with zero transition, and the chevron toggle icon snaps without directional feedback.

```css
/* src/styles/workshop.css:190-216 — current */
.atelier-dock {
  transition: max-height 0.32s var(--ease-cinematic);
}
.atelier-dock.is-collapsed .dock-tray {
  display: none;
}
```

## Target

Wrap `.dock-tray` inside a CSS Grid collapsible wrapper (`.dock-tray-collapse`) using an interruptible `grid-template-rows: 1fr -> 0fr` + `opacity` transition (`280ms var(--ease-drawer)`), rotate the collapse chevron smoothly (`transform 220ms var(--ease-out)`), and run a lightweight `150ms var(--ease-out)` opacity + `4px` entrance when switching tabs:

```css
/* src/styles/workshop.css — target */
.dock-tray-collapse {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition:
    grid-template-rows var(--dur-drawer) var(--ease-drawer),
    opacity 200ms var(--ease-out);
}

.atelier-dock.is-collapsed .dock-tray-collapse {
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
}

.dock-tray-inner {
  overflow: hidden;
  min-height: 0;
}

.dock-toggle-chevron {
  transition: transform 220ms var(--ease-out);
}

.atelier-dock.is-collapsed .dock-toggle-chevron {
  transform: rotate(180deg);
}

.dock-tray.is-tab-entering {
  animation: traySwap 150ms var(--ease-out) both;
}

@keyframes traySwap {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

## Repo conventions to follow

- `WorkshopView` constructs its DOM declaratively via `el()` in `src/ui/workshopView.ts` and toggles state via CSS classes (`is-collapsed`, `is-active`).
- Respect `prefers-reduced-motion: reduce` by turning `traySwap` into opacity-only fade (`fadeIn 150ms ease`).

## Steps

1. In `src/ui/workshopView.ts`, wrap `this.trayEl` inside `el('div', { className: 'dock-tray-collapse' }, [el('div', { className: 'dock-tray-inner' }, [this.trayEl])])` when assembling `this.dockEl`.
2. In `src/ui/workshopView.ts`, render one permanent `chevronDown` SVG inside `this.toggleDockBtn` wrapped in a `<span class="dock-toggle-chevron">` (so rotating it in CSS is interruptible instead of replacing SVG DOM on click), and set `this.trayEl.setAttribute('aria-hidden', String(collapsed))` plus `inert` when collapsed so keyboard tabbing skips hidden tray controls.
3. In `src/ui/workshopView.ts` inside `switchTab()`, toggle `this.trayEl.classList.remove('is-tab-entering')` and schedule `requestAnimationFrame(() => this.trayEl.classList.add('is-tab-entering'))` (no synchronous `offsetWidth` reflow!) only on actual tab changes (not on flower clicks inside the same tab).
4. In `src/styles/workshop.css`, remove the dead `transition: max-height` and `.atelier-dock.is-collapsed .dock-tray { display: none; }`, and add the `.dock-tray-collapse`, `.dock-tray-inner`, `.dock-toggle-chevron`, and `@keyframes traySwap` rules. Add `.dock-tray.is-tab-entering { animation: fadeIn 150ms ease; }` inside `base.css`'s `prefers-reduced-motion` block.

## Boundaries

- Do NOT animate `.dock-tray` height on individual flower clicks inside the `Çiçekler` tab.
- Keep desktop `.dock-tray` scrollbar-free on the default 6-stem bouquet.

## Verification

- **Mechanical**: `npm run typecheck && npm run lint && npm test && npm run build`.
- **Feel check**:
  - Rapidly spam the dock collapse chevron mid-animation; confirm the shelf smoothly reverses direction without snapping or jumping, and the chevron rotates smoothly `0deg <-> 180deg`.
  - Switch across all 5 tabs (`Çiçekler` → `Tarifler` → `Çiz & Süsle` → `Atmosfer` → `Not & Sar`); confirm subtle `150ms` crossfade with zero delay to clicking controls inside the newly opened tab.
- **Done when**: Dock collapse/expand smoothly interpolates with `var(--ease-drawer)` and hidden tray controls are `inert` when collapsed.
