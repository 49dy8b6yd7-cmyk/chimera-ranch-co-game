import type { MaterialDefinition, MaterialId } from '../types/ranch';

export const MATERIAL_IDS: readonly MaterialId[] = [
  'aether_dust',
  'rich_loam',
  'woven_charm',
  'ember_spark',
];

export const MATERIAL_REGISTRY: Record<MaterialId, MaterialDefinition> = {
  aether_dust: {
    id: 'aether_dust',
    name: 'Aether Dust',
    description:
      'Fine luminescent spore-mist gathered around a calm Convergence Anchor.',
    sourceStationId: 'convergence_anchor',
    presentation: {
      palettePrimary: '#9CE4C4',
      paletteAccent: '#7CECD2',
      iconKey: 'sparkles',
    },
  },
  rich_loam: {
    id: 'rich_loam',
    name: 'Rich Loam',
    description:
      'Dark, aerated topsoil churned and sifted along the Earthwork Terrace.',
    sourceStationId: 'earthwork',
    presentation: {
      palettePrimary: '#C49A6C',
      paletteAccent: '#6EAD53',
      iconKey: 'mountain',
    },
  },
  woven_charm: {
    id: 'woven_charm',
    name: 'Woven Charm',
    description:
      'A neat straw-and-thread talisman braided in the quiet Hearthkeeping Nook.',
    sourceStationId: 'hearthkeeping',
    presentation: {
      palettePrimary: '#F3D08A',
      paletteAccent: '#D97B48',
      iconKey: 'shield',
    },
  },
  ember_spark: {
    id: 'ember_spark',
    name: 'Ember Spark',
    description:
      'A warm, bottled cinder-glow captured from the hearth-stones of Embercraft Forge.',
    sourceStationId: 'embercraft',
    presentation: {
      palettePrimary: '#F2946D',
      paletteAccent: '#FFD15C',
      iconKey: 'flame',
    },
  },
};

export function isMaterialId(value: unknown): value is MaterialId {
  return (
    typeof value === 'string' &&
    (MATERIAL_IDS as readonly string[]).includes(value)
  );
}

export function getMaterialDefinition(materialId: MaterialId): MaterialDefinition {
  return MATERIAL_REGISTRY[materialId];
}

export function getAllMaterialDefinitions(): readonly MaterialDefinition[] {
  return MATERIAL_IDS.map((id) => MATERIAL_REGISTRY[id]);
}

export function formatCanonicalMaterialName(materialId: string): string {
  const trimmed = materialId.trim();
  if (!trimmed) {
    return '';
  }
  if (isMaterialId(trimmed)) {
    return MATERIAL_REGISTRY[trimmed].name;
  }
  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}
