import sokakPackRaw from './packs/sokak.json';
import type {
  DialogueCondition,
  DialogueContext,
  DialogueEvent,
  DialoguePack,
  DialogueRule,
} from './types';

const PACK: DialoguePack = sokakPackRaw as DialoguePack;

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

  public getPersona(): { name: string; badge: string } {
    return { name: PACK.personaName, badge: PACK.personaBadge };
  }

  public dispatch(
    event: DialogueEvent,
    ctx: DialogueContext,
    now = Date.now(),
  ): DialogueOutput | null {
    const candidates = PACK.rules
      .filter((rule) => rule.event === event)
      .filter((rule) => this.matchesCondition(rule.when, ctx))
      .filter((rule) => this.isOffCooldown(rule, now))
      .sort((a, b) => b.priority - a.priority);

    const chosen = candidates[0];
    if (!chosen || chosen.variants.length === 0) return null;

    this.lastTriggered.set(chosen.id, now);
    const text = this.pickNonRepeatingVariant(chosen.variants);

    return {
      ruleId: chosen.id,
      text,
      personaName: PACK.personaName,
      personaBadge: PACK.personaBadge,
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
    const prev = this.lastTriggered.get(rule.id);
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
