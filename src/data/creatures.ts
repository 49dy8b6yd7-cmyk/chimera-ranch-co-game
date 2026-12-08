import type {
  CreatureId,
  CreatureSpeciesDefinition,
  CreatureSpeciesId,
  LegacyCreatureId,
} from '../types/ranch';

export const CREATURE_SPECIES_IDS: readonly CreatureSpeciesId[] = [
  'convergence_creature',
  'mandrake_grunt',
  'domovoi_caretaker',
  'imp_sprout',
];

export const LEGACY_CREATURE_SPECIES_ID_MAP: Record<LegacyCreatureId, CreatureSpeciesId> = {
  unidentified_convergence_creature: 'convergence_creature',
};

export const CREATURE_SPECIES_REGISTRY: Record<CreatureSpeciesId, CreatureSpeciesDefinition> = {
  convergence_creature: {
    id: 'convergence_creature',
    name: 'Convergence Creature',
    legacyIds: ['unidentified_convergence_creature'],
    sourceCropId: 'convergence_sprout',
    description:
      'A gentle, sprout-crowned ranch creature that emerged from a mature Convergence Sprout.',
    stableAffinity: 'convergence_anchor',
    presentation: {
      palettePrimary: '#9CE4C4',
      paletteAccent: '#6EAD53',
      visualVariant: 'convergence_sprout_creature',
    },
  },
  mandrake_grunt: {
    id: 'mandrake_grunt',
    name: 'Mandrake Grunt',
    legacyIds: [],
    sourceCropId: 'mandrake_root',
    description:
      'A stout, root-limbed creature with leafy tufts and a low, rhythmic rumble.',
    stableAffinity: 'earthwork',
    presentation: {
      palettePrimary: '#D9B68C',
      paletteAccent: '#5D8C47',
      visualVariant: 'mandrake_grunt',
    },
  },
  domovoi_caretaker: {
    id: 'domovoi_caretaker',
    name: 'Domovoi Caretaker',
    legacyIds: [],
    sourceCropId: 'hearthgrain',
    description:
      'A warm, lantern-cheeked homestead spirit that gravitates toward tidy ranch work.',
    stableAffinity: 'hearthkeeping',
    presentation: {
      palettePrimary: '#F3D08A',
      paletteAccent: '#D97B48',
      visualVariant: 'domovoi_caretaker',
    },
  },
  imp_sprout: {
    id: 'imp_sprout',
    name: 'Imp Sprout',
    legacyIds: [],
    sourceCropId: 'cinderbud',
    description:
      'A nimble ember-tipped sprout creature buzzing with spark-warm curiosity.',
    stableAffinity: 'embercraft',
    presentation: {
      palettePrimary: '#F2946D',
      paletteAccent: '#FFD15C',
      visualVariant: 'imp_sprout',
    },
  },
};

export function isCreatureSpeciesId(value: unknown): value is CreatureSpeciesId {
  return (
    typeof value === 'string' &&
    (CREATURE_SPECIES_IDS as readonly string[]).includes(value)
  );
}

export function normalizeCreatureSpeciesId(value: unknown): CreatureSpeciesId | null {
  if (isCreatureSpeciesId(value)) {
    return value;
  }
  if (value === 'unidentified_convergence_creature') {
    return LEGACY_CREATURE_SPECIES_ID_MAP.unidentified_convergence_creature;
  }
  return null;
}

export function getCreatureSpeciesDefinition(
  speciesId: CreatureId
): CreatureSpeciesDefinition {
  const canonicalId = normalizeCreatureSpeciesId(speciesId) ?? 'convergence_creature';
  return CREATURE_SPECIES_REGISTRY[canonicalId];
}

export function getAllCreatureSpeciesDefinitions(): readonly CreatureSpeciesDefinition[] {
  return CREATURE_SPECIES_IDS.map((id) => CREATURE_SPECIES_REGISTRY[id]);
}
