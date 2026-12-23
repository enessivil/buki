import { describe, expect, it } from 'vitest';
import { DialogueEngine } from '../src/dialogue/engine';
import type { DialogueContext } from '../src/dialogue/types';

function makeContext(overrides: Partial<DialogueContext> = {}): DialogueContext {
  return {
    count: 3,
    maxCount: 14,
    lastSpecies: 'tulip',
    repeatSpeciesCount: 1,
    uniqueSpeciesCount: 3,
    hasNote: false,
    hasDrawing: false,
    hasMusicLink: false,
    theme: 'night',
    wrap: 'mesh',
    musicPreset: 'yagmurlu-aksam',
    ...overrides,
  };
}

describe('DialogueEngine state machine', () => {
  it('selects higher-priority contextual rules and respects cooldowns', () => {
    const engine = new DialogueEngine();
    const t0 = 100_000;

    // 3 consecutive roses triggers high-priority rose streak line
    const roseOut = engine.dispatch(
      'FLOWER_ADDED',
      makeContext({ lastSpecies: 'rose', repeatSpeciesCount: 3, count: 4 }),
      t0,
    );
    expect(roseOut?.ruleId).toBe('add-repeat-rose');

    // Immediately re-triggering within cooldown falls back to generic rule
    const secondOut = engine.dispatch(
      'FLOWER_ADDED',
      makeContext({ lastSpecies: 'rose', repeatSpeciesCount: 4, count: 5 }),
      t0 + 1000,
    );
    expect(secondOut?.ruleId).toBe('add-generic');

    // Reaching 6+ triggers higher priority count milestone
    const sixOut = engine.dispatch(
      'FLOWER_ADDED',
      makeContext({ lastSpecies: 'daisy', repeatSpeciesCount: 1, count: 6 }),
      t0 + 2000,
    );
    expect(sixOut?.ruleId).toBe('add-many-6');
  });

  it('exposes the unified Usta Çiçekçi persona cleanly', () => {
    const engine = new DialogueEngine();
    expect(engine.getPersona().name).toBe('Usta Çiçekçi');
    const init = engine.dispatch('INIT', makeContext());
    expect(init?.personaName).toBe('Usta Çiçekçi');
    expect(init?.text.length).toBeGreaterThan(10);
  });
});
