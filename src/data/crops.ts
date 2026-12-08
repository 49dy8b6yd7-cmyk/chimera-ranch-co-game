import type { CropDefinition, CropId } from '../types/ranch';

export const CROP_IDS: readonly CropId[] = [
  'convergence_sprout',
  'mandrake_root',
  'hearthgrain',
  'cinderbud',
];

export const CROP_REGISTRY: Record<CropId, CropDefinition> = {
  convergence_sprout: {
    id: 'convergence_sprout',
    name: 'Convergence Sprout',
    creatureSpeciesId: 'convergence_creature',
    unlockRequirementCollections: 0,
    stages: [
      { stage: 1, label: 'Seedling', presentationKey: 'convergence_sprout_stage_1' },
      { stage: 2, label: 'Developing sprout', presentationKey: 'convergence_sprout_stage_2' },
      { stage: 3, label: 'Mature star-blossom', presentationKey: 'convergence_sprout_stage_3' },
    ],
    description:
      'An adaptable anomaly sprout that anchors new ranch plots and yields a Convergence Creature.',
    seedLabel: 'Convergence Sprout Seed',
    presentation: {
      palettePrimary: '#95E87E',
      paletteAccent: '#7CECD2',
      visualVariant: 'convergence_sprout',
    },
  },
  mandrake_root: {
    id: 'mandrake_root',
    name: 'Mandrake Root',
    creatureSpeciesId: 'mandrake_grunt',
    unlockRequirementCollections: 1,
    stages: [
      { stage: 1, label: 'Root tap', presentationKey: 'mandrake_root_stage_1' },
      { stage: 2, label: 'Leafy crown', presentationKey: 'mandrake_root_stage_2' },
      { stage: 3, label: 'Trembling bulb', presentationKey: 'mandrake_root_stage_3' },
    ],
    description:
      'A dense earthen root crop whose deep taproots coalesce into a Mandrake Grunt.',
    seedLabel: 'Mandrake Root Seed',
    presentation: {
      palettePrimary: '#C49A6C',
      paletteAccent: '#6EAD53',
      visualVariant: 'mandrake_root',
    },
  },
  hearthgrain: {
    id: 'hearthgrain',
    name: 'Hearthgrain',
    creatureSpeciesId: 'domovoi_caretaker',
    unlockRequirementCollections: 3,
    stages: [
      { stage: 1, label: 'Warm shoot', presentationKey: 'hearthgrain_stage_1' },
      { stage: 2, label: 'Amber stalk', presentationKey: 'hearthgrain_stage_2' },
      { stage: 3, label: 'Golden sheaf', presentationKey: 'hearthgrain_stage_3' },
    ],
    description:
      'A sunlit homestead grain whose warm stalks shelter a budding Domovoi Caretaker.',
    seedLabel: 'Hearthgrain Seed',
    presentation: {
      palettePrimary: '#F4C95D',
      paletteAccent: '#E07A3F',
      visualVariant: 'hearthgrain',
    },
  },
  cinderbud: {
    id: 'cinderbud',
    name: 'Cinderbud',
    creatureSpeciesId: 'imp_sprout',
    unlockRequirementCollections: 6,
    stages: [
      { stage: 1, label: 'Ash pip', presentationKey: 'cinderbud_stage_1' },
      { stage: 2, label: 'Glow stem', presentationKey: 'cinderbud_stage_2' },
      { stage: 3, label: 'Ember bloom', presentationKey: 'cinderbud_stage_3' },
    ],
    description:
      'A heat-humming bloom whose glowing petals unfurl around an Imp Sprout.',
    seedLabel: 'Cinderbud Seed',
    presentation: {
      palettePrimary: '#EA6B4A',
      paletteAccent: '#FFD15C',
      visualVariant: 'cinderbud',
    },
  },
};

export function isCropId(value: unknown): value is CropId {
  return typeof value === 'string' && (CROP_IDS as readonly string[]).includes(value);
}

export function getCropDefinition(cropId: CropId): CropDefinition {
  return CROP_REGISTRY[cropId];
}

export function getAllCropDefinitions(): readonly CropDefinition[] {
  return CROP_IDS.map((id) => CROP_REGISTRY[id]);
}

export function getCropUnlockThreshold(cropId: CropId): number {
  return CROP_REGISTRY[cropId].unlockRequirementCollections;
}

export function isCropUnlockedAtCollections(
  cropId: CropId,
  lifetimeSuccessfulCollections: number
): boolean {
  const safeCollections =
    Number.isFinite(lifetimeSuccessfulCollections) && lifetimeSuccessfulCollections >= 0
      ? Math.floor(lifetimeSuccessfulCollections)
      : 0;
  return safeCollections >= CROP_REGISTRY[cropId].unlockRequirementCollections;
}

export function computeUnlockedCropIds(lifetimeSuccessfulCollections: number): CropId[] {
  return CROP_IDS.filter((cropId) =>
    isCropUnlockedAtCollections(cropId, lifetimeSuccessfulCollections)
  );
}
