import type { FloristTone } from '../shared/types';
import butikPackRaw from './packs/butik.json';
import sokakPackRaw from './packs/sokak.json';
import type {
  DialogueCondition,
  DialogueContext,
  DialogueEvent,
  DialoguePack,
  DialogueRule,
} from './types';

const PACKS: Readonly<Record<FloristTone, DialoguePack>> = {
  sokak: sokakPackRaw as DialoguePack,
  butik: butikPackRaw as DialoguePack,
};

export interface DialogueOutput {
  ruleId: string;
  text: string;
  personaName: string;
  personaBadge: string;
}

/**
 * JSON-driven rule & state machine for the florist character.
 * Supports priority resolution, rule cooldowns, and anti-repetition variant memory.
 */
export class DialogueEngine {
  private readonly lastTriggered = new Map<string, number>();
  private readonly recentLines: string[] = [];
  private tone: FloristTone;

  constructor(initialTone: FloristTone = 'sokak') {
    this.tone = initialTone;
  }

  public getTone(): FloristTone {
    return this.tone;
  }

  public getPersona(): { name: string; badge: string } {
    const pack = PACKS[this.tone];
    return { name: pack.personaName, badge: pack.personaBadge };
  }

  public setTone(tone: FloristTone, ctx: DialogueContext, now = Date.now()): DialogueOutput {
    this.tone = tone;
    return (
      this.dispatch('TONE_SWITCHED', { ...ctx, tone }, now) ?? {
        ruleId: 'tone-fallback',
        text: PACKS[tone].rules[0]?.variants[0] ?? 'Hoş geldin!',
        personaName: PACKS[tone].personaName,
        personaBadge: PACKS[tone].personaBadge,
      }
    );
  }

  public dispatch(
    event: DialogueEvent,
    ctx: DialogueContext,
    now = Date.now(),
  ): DialogueOutput | null {
    const pack = PACKS[this.tone];
    const candidates = pack.rules
      .filter((rule) => rule.event === event)
      .filter((rule) => this.matchesCondition(rule.when, ctx))
      .filter((rule) => this.isOffCooldown(rule, now))
      .sort((a, b) => b.priority - a.priority);

    const chosen = candidates[0];
    if (!chosen || chosen.variants.length === 0) return null;

    this.lastTriggered.set(`${this.tone}:${chosen.id}`, now);
    const text = this.pickNonRepeatingVariant(chosen.variants);

    return {
      ruleId: chosen.id,
      text,
      personaName: pack.personaName,
      personaBadge: pack.personaBadge,
    };
  }

  private matchesCondition(cond: DialogueCondition | undefined, ctx: DialogueContext): boolean {
    if (!cond) return true;
    if (cond.minCount !== undefined && ctx.count < cond.minCount) return false;
    if (cond.maxCount !== undefined && ctx.count > cond.maxCount) return false;
    if (cond.species !== undefined && ctx.lastSpecies !== cond.species) return false;
    if (cond.minRepeatSpecies !== undefined && ctx.repeatSpeciesCount < cond.minRepeatSpecies) {
      return false;
    }
    if (cond.minUniqueSpecies !== undefined && ctx.uniqueSpeciesCount < cond.minUniqueSpecies) {
      return false;
    }
    if (cond.theme !== undefined && ctx.theme !== cond.theme) return false;
    return true;
  }

  private isOffCooldown(rule: DialogueRule, now: number): boolean {
    if (!rule.cooldownMs) return true;
    const prev = this.lastTriggered.get(`${this.tone}:${rule.id}`);
    if (prev === undefined) return true;
    return now - prev >= rule.cooldownMs;
  }

  private pickNonRepeatingVariant(variants: readonly string[]): string {
    const fresh = variants.filter((line) => !this.recentLines.includes(line));
    const pool = fresh.length > 0 ? fresh : variants;
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? variants[0]!;
    this.recentLines.push(pick);
    if (this.recentLines.length > 5) {
      this.recentLines.shift();
    }
    return pick;
  }
}
