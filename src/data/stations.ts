import type { WorkStationDefinition, WorkStationId } from '../types/ranch';

export const WORK_STATION_IDS: readonly WorkStationId[] = [
  'convergence_anchor',
  'earthwork',
  'hearthkeeping',
  'embercraft',
];

export const WORK_STATION_REGISTRY: Record<WorkStationId, WorkStationDefinition> = {
  convergence_anchor: {
    id: 'convergence_anchor',
    name: 'Convergence Anchor',
    nativeAffinity: 'convergence_anchor',
    materialId: 'aether_dust',
    unlockRequirementCollections: 0,
    description:
      'A quiet resonance post that settles ranch anomalies and gathers Aether Dust.',
    presentation: {
      palettePrimary: '#9CE4C4',
      paletteAccent: '#6EAD53',
      iconKey: 'compass',
    },
  },
  earthwork: {
    id: 'earthwork',
    name: 'Earthwork Terrace',
    nativeAffinity: 'earthwork',
    materialId: 'rich_loam',
    unlockRequirementCollections: 1,
    description:
      'A terraced digging bench where stout helpers turn deep soil into Rich Loam.',
    presentation: {
      palettePrimary: '#D9B68C',
      paletteAccent: '#5D8C47',
      iconKey: 'shovel',
    },
  },
  hearthkeeping: {
    id: 'hearthkeeping',
    name: 'Hearthkeeping Nook',
    nativeAffinity: 'hearthkeeping',
    materialId: 'woven_charm',
    unlockRequirementCollections: 3,
    description:
      'A warm lantern-lit corner for tidying ranch gear and braiding Woven Charms.',
    presentation: {
      palettePrimary: '#F3D08A',
      paletteAccent: '#D97B48',
      iconKey: 'lamp',
    },
  },
  embercraft: {
    id: 'embercraft',
    name: 'Embercraft Forge',
    nativeAffinity: 'embercraft',
    materialId: 'ember_spark',
    unlockRequirementCollections: 6,
    description:
      'A sheltered cinder hearth built to coax steady Ember Sparks from glowing blooms.',
    presentation: {
      palettePrimary: '#F2946D',
      paletteAccent: '#FFD15C',
      iconKey: 'flame',
    },
  },
};

export function isWorkStationId(value: unknown): value is WorkStationId {
  return (
    typeof value === 'string' &&
    (WORK_STATION_IDS as readonly string[]).includes(value)
  );
}

export function getWorkStationDefinition(
  stationId: WorkStationId
): WorkStationDefinition {
  return WORK_STATION_REGISTRY[stationId];
}

export function getAllWorkStationDefinitions(): readonly WorkStationDefinition[] {
  return WORK_STATION_IDS.map((id) => WORK_STATION_REGISTRY[id]);
}

export function getWorkStationForAffinity(
  affinity: string
): WorkStationDefinition | null {
  for (const stationId of WORK_STATION_IDS) {
    const def = WORK_STATION_REGISTRY[stationId];
    if (def.nativeAffinity === affinity) {
      return def;
    }
  }
  return null;
}

export function getWorkStationUnlockThreshold(stationId: WorkStationId): number {
  return WORK_STATION_REGISTRY[stationId].unlockRequirementCollections;
}

export function isWorkStationUnlockedAtCollections(
  stationId: WorkStationId,
  lifetimeSuccessfulCollections: number
): boolean {
  const safeCollections =
    Number.isFinite(lifetimeSuccessfulCollections) && lifetimeSuccessfulCollections >= 0
      ? Math.floor(lifetimeSuccessfulCollections)
      : 0;
  return (
    safeCollections >= WORK_STATION_REGISTRY[stationId].unlockRequirementCollections
  );
}

export function computeUnlockedWorkStationIds(
  lifetimeSuccessfulCollections: number
): WorkStationId[] {
  return WORK_STATION_IDS.filter((stationId) =>
    isWorkStationUnlockedAtCollections(stationId, lifetimeSuccessfulCollections)
  );
}
