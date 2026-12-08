import type {
  BuildingDefinition,
  BuildingId,
  MaterialDefinition,
  MaterialId,
} from '../types/ranch';
import { getMaterialDefinition } from './materials';

export const BUILDING_IDS: readonly BuildingId[] = [
  'south_plot_expansion',
  'grooming_post',
  'rainwater_cistern',
  'tinker_shed',
];

export const BUILDING_REGISTRY: Record<BuildingId, BuildingDefinition> = {
  south_plot_expansion: {
    id: 'south_plot_expansion',
    name: 'Garden Expansion',
    unlockRequirementCollections: 2,
    ranchResourceCost: 30,
    materialCosts: [
      { materialId: 'aether_dust', quantity: 4 },
      { materialId: 'rich_loam', quantity: 4 },
    ],
    benefitSummary: '+2 Farm Plots (4 to 6 plots)',
    description:
      'Adds two extra farm plots (Plot 05 and Plot 06) to expand ranch planting capacity.',
    presentation: {
      palettePrimary: '#95E87E',
      paletteAccent: '#6EAD53',
      iconKey: 'sprout',
    },
  },
  grooming_post: {
    id: 'grooming_post',
    name: 'Lantern Grooming Post',
    unlockRequirementCollections: 4,
    ranchResourceCost: 40,
    materialCosts: [
      { materialId: 'aether_dust', quantity: 4 },
      { materialId: 'woven_charm', quantity: 4 },
    ],
    benefitSummary: 'Tend grants +2 Care',
    description:
      'Cozy lantern-lit grooming post that grants +2 Care per Tend cycle to build Bond faster.',
    presentation: {
      palettePrimary: '#7CECD2',
      paletteAccent: '#F3D08A',
      iconKey: 'heart',
    },
  },
  rainwater_cistern: {
    id: 'rainwater_cistern',
    name: 'Rainwater Cistern',
    unlockRequirementCollections: 5,
    ranchResourceCost: 50,
    materialCosts: [
      { materialId: 'rich_loam', quantity: 6 },
      { materialId: 'woven_charm', quantity: 4 },
    ],
    benefitSummary: '1-tap growth (Stage 1 to 3)',
    description:
      'Stone-banded cistern that waters plots deeply so Advance Growth matures crops in 1 tap.',
    presentation: {
      palettePrimary: '#86D6E8',
      paletteAccent: '#4B7E36',
      iconKey: 'droplets',
    },
  },
  tinker_shed: {
    id: 'tinker_shed',
    name: 'Master Tinker Shed',
    unlockRequirementCollections: 7,
    ranchResourceCost: 70,
    materialCosts: [
      { materialId: 'ember_spark', quantity: 6 },
      { materialId: 'rich_loam', quantity: 6 },
      { materialId: 'woven_charm', quantity: 4 },
    ],
    benefitSummary: '+1 Material on native work',
    description:
      'Equips Work Stations so native-affinity workers produce +1 bonus Material per harvest.',
    presentation: {
      palettePrimary: '#F2946D',
      paletteAccent: '#FFD15C',
      iconKey: 'hammer',
    },
  },
};

export interface ResolvedBuildingMaterialCost {
  materialId: MaterialId;
  quantity: number;
  material: MaterialDefinition;
}

export function isBuildingId(value: unknown): value is BuildingId {
  return (
    typeof value === 'string' &&
    (BUILDING_IDS as readonly string[]).includes(value)
  );
}

export function getBuildingDefinition(buildingId: BuildingId): BuildingDefinition {
  return BUILDING_REGISTRY[buildingId];
}

export function getAllBuildingDefinitions(): readonly BuildingDefinition[] {
  return BUILDING_IDS.map((id) => BUILDING_REGISTRY[id]);
}

export function getBuildingUnlockThreshold(buildingId: BuildingId): number {
  return BUILDING_REGISTRY[buildingId].unlockRequirementCollections;
}

export function isBuildingUnlockedAtCollections(
  buildingId: BuildingId,
  lifetimeSuccessfulCollections: number
): boolean {
  const safeCollections =
    Number.isFinite(lifetimeSuccessfulCollections) && lifetimeSuccessfulCollections >= 0
      ? Math.floor(lifetimeSuccessfulCollections)
      : 0;
  return (
    safeCollections >= BUILDING_REGISTRY[buildingId].unlockRequirementCollections
  );
}

export function computeUnlockedBuildingIds(
  lifetimeSuccessfulCollections: number
): BuildingId[] {
  return BUILDING_IDS.filter((buildingId) =>
    isBuildingUnlockedAtCollections(buildingId, lifetimeSuccessfulCollections)
  );
}

export function getResolvedBuildingMaterialCosts(
  buildingId: BuildingId
): ResolvedBuildingMaterialCost[] {
  return BUILDING_REGISTRY[buildingId].materialCosts.map((req) => ({
    materialId: req.materialId,
    quantity: req.quantity,
    material: getMaterialDefinition(req.materialId),
  }));
}
