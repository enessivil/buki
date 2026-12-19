import type { FlowerSpecies } from '../../shared/types';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import { buildBabysBreath } from './babysbreath';
import { buildDaisy } from './daisy';
import { buildEucalyptus } from './eucalyptus';
import { type GeometryBuilder } from './helpers';
import { buildLavender } from './lavender';
import { buildLily } from './lily';
import { buildOrchid } from './orchid';
import { buildPeony } from './peony';
import { buildRose } from './rose';
import { buildSunflower } from './sunflower';
import { buildTulip } from './tulip';

export type FlowerGenerator = (
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
) => void;

export const FLOWER_GENERATORS: Readonly<Record<FlowerSpecies, FlowerGenerator>> = {
  tulip: buildTulip,
  rose: buildRose,
  daisy: buildDaisy,
  lavender: buildLavender,
  lily: buildLily,
  sunflower: buildSunflower,
  orchid: buildOrchid,
  peony: buildPeony,
  babysbreath: buildBabysBreath,
  eucalyptus: buildEucalyptus,
};
