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
    tone: 'sokak',
    ...overrides,
  };
}

describe('DialogueEngine state machine', () => {
  it('selects higher-priority contextual rules and respects cooldowns', () => {
    const engine = new DialogueEngine('sokak');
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

  it('switches cleanly between sokak and butik personas', () => {
    const engine = new DialogueEngine('sokak');
    expect(engine.getPersona().badge).toBe('Samimi Tezgâh');

    const switched = engine.setTone('butik', makeContext());
    expect(engine.getTone()).toBe('butik');
    expect(switched.personaBadge).toBe('Kibar Butik');
    expect(switched.ruleId).toBe('tone');
  });
});
