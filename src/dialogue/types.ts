import type { FloristTone, FlowerSpecies, MusicPresetId, ThemeId, WrapStyle } from '../shared/types';

export type DialogueEvent =
  | 'INIT'
  | 'FLOWER_ADDED'
  | 'FLOWER_REMOVED'
  | 'BOUQUET_FULL'
  | 'BOUQUET_EMPTY'
  | 'THEME_CHANGED'
  | 'WRAP_CHANGED'
  | 'MUSIC_CHANGED'
  | 'MUSIC_LINK_ADDED'
  | 'NOTE_TYPED'
  | 'DRAWING_ADDED'
  | 'CHARM_ADDED'
  | 'LABEL_ADDED'
  | 'RECIPE_APPLIED'
  | 'TONE_SWITCHED'
  | 'PREVIEW_OPENED'
  | 'SHARE_SUCCESS'
  | 'SHUFFLE_SEED'
  | 'IDLE_NUDGE';

export interface DialogueContext {
  count: number;
  maxCount: number;
  lastSpecies?: FlowerSpecies;
  repeatSpeciesCount: number;
  uniqueSpeciesCount: number;
  hasNote: boolean;
  hasDrawing: boolean;
  hasMusicLink: boolean;
  theme: ThemeId;
  wrap: WrapStyle;
  musicPreset: MusicPresetId;
  tone: FloristTone;
}

export interface DialogueCondition {
  minCount?: number;
  maxCount?: number;
  species?: FlowerSpecies;
  minRepeatSpecies?: number;
  minUniqueSpecies?: number;
  theme?: ThemeId;
}

export interface DialogueRule {
  id: string;
  event: DialogueEvent;
  priority: number;
  cooldownMs?: number;
  when?: DialogueCondition;
  variants: string[];
}

export interface DialoguePack {
  tone: FloristTone;
  personaName: string;
  personaBadge: string;
  rules: DialogueRule[];
}
