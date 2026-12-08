import {
  CREATURE_SPECIES_IDS,
  CREATURE_SPECIES_REGISTRY,
  isCreatureSpeciesId,
  normalizeCreatureSpeciesId,
} from '../data/creatures';
import {
  CROP_IDS,
  CROP_REGISTRY,
  computeUnlockedCropIds,
  getCropDefinition,
  isCropId,
} from '../data/crops';
import type {
  AtomicHarvestResult,
  ChimeraRanchSaveV7,
  CodexCreatureEntry,
  CollectedCreatureRecord,
  CreatureId,
  CreatureSpeciesId,
  CropGrowthStage,
  CropId,
  EmergedCreature,
  InventoryCreatureEntry,
  InventoryMaterialEntry,
  InventorySeedEntry,
  InventorySnapshot,
  InventoryState,
  NarrativeProgress,
  NarrativeStage,
  NarrativeStatus,
  OwnedCreatureRecord,
  PersistSaveResult,
  PlantedCrop,
  PlotMutationResult,
  PlotStatus,
  ProgressionState,
  RanchPlot,
  SaveLoadReport,
  StableAssignmentRecord,
  StableSnapshot,
} from '../types/ranch';

/**
 * Local Save Schema History & Migration Strategy:
 * - v1 ('chimera_ranch_save_v1'): Milestone 1 plots, selectedPlotId, audioEnabled.
 * - v2 ('chimera_ranch_save_v2'): Milestone 2 adds plot.status ('empty' | 'prepared' | 'planted' | 'growing') and plot.crop.
 * - v3 ('chimera_ranch_save_v3'): Milestone 3 adds 'emerged' status and plot.creature (EmergedCreature | null).
 * - v4 ('chimera_ranch_save_v4'): Milestone 4 adds ranchResourceBalance, collectedCreatures, codex; Milestone 6 adds narrative.
 * - v5 ('chimera_ranch_save_v5'): Milestone 7 adds monotonic saveSequence verification, pre-write validation,
 *   1-generation local backup, and damaged save preservation.
 * - v6 ('chimera_ranch_save_v6'): Post-M8 Stage 1 adds multi-crop/species registries, inventory, ownedCreatures,
 *   stableAssignments, and lifetime collection progression unlocks.
 * - v7 ('chimera_ranch_save_v7'): Post-M8 Stage 2 adds progression.starterSeedGrantedCropIds to guarantee
 *   one-time starter seed grants per newly unlocked crop across reloads and migrations.
 */
export const SAVE_STORAGE_KEY_V7 = 'chimera_ranch_save_v7';
export const SAVE_BACKUP_KEY_V7 = 'chimera_ranch_save_backup_v7';
export const SAVE_DAMAGED_KEY_V7 = 'chimera_ranch_save_damaged_v7';

export const LEGACY_SAVE_STORAGE_KEY_V6 = 'chimera_ranch_save_v6';
export const LEGACY_SAVE_BACKUP_KEY_V6 = 'chimera_ranch_save_backup_v6';
export const LEGACY_SAVE_STORAGE_KEY_V5 = 'chimera_ranch_save_v5';
export const LEGACY_SAVE_BACKUP_KEY_V5 = 'chimera_ranch_save_backup_v5';
export const LEGACY_SAVE_STORAGE_KEY_V4 = 'chimera_ranch_save_v4';
export const LEGACY_SAVE_STORAGE_KEY_V3 = 'chimera_ranch_save_v3';
export const LEGACY_SAVE_STORAGE_KEY_V2 = 'chimera_ranch_save_v2';
export const LEGACY_SAVE_STORAGE_KEY_V1 = 'chimera_ranch_save_v1';

export const STARTER_CROP_NAME = CROP_REGISTRY.convergence_sprout.name;
export const FIRST_CREATURE_TEMP_NAME = 'Unidentified Convergence Creature';
export const FIRST_CREATURE_DESCRIPTION =
  CREATURE_SPECIES_REGISTRY.convergence_creature.description;

export const RANCH_RESOURCE_NAME = 'Ranch Resource';
export const COLLECTION_REWARD_AMOUNT = 10;

export const CANONICAL_STABLE_STATION_ID = 'ranch_stable';
export const CANONICAL_STABLE_STATION_LABEL = 'Ranch Stable';

export const NEXT_OBJECTIVE_TITLE = 'Objective: Keep the Ranch Running';
export const NEXT_OBJECTIVE_DESCRIPTION =
  'Your first creature is recorded. Keep tending plots, collecting creatures, and building your ranch reserves.';

export const INITIAL_PLOT_TEMPLATES: Array<Pick<RanchPlot, 'id' | 'code' | 'label' | 'col' | 'row'>> = [
  { id: 'plot-01', code: '01', label: 'Plot 01', col: 0, row: 0 },
  { id: 'plot-02', code: '02', label: 'Plot 02', col: 1, row: 0 },
  { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1 },
  { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1 },
];

function createEmptyPlot(
  template: Pick<RanchPlot, 'id' | 'code' | 'label' | 'col' | 'row'>
): RanchPlot {
  return {
    ...template,
    status: 'empty',
    crop: null,
    creature: null,
  };
}

export function createDefaultEmergedCreature(
  speciesId: CreatureId = 'convergence_creature'
): EmergedCreature {
  const canonicalId = normalizeCreatureSpeciesId(speciesId) ?? 'convergence_creature';
  const def = CREATURE_SPECIES_REGISTRY[canonicalId];
  return {
    creatureId: canonicalId,
    name:
      canonicalId === 'convergence_creature' ? FIRST_CREATURE_TEMP_NAME : def.name,
    description: def.description,
    collected: false,
  };
}

export function createDefaultCodex(): Record<CreatureSpeciesId, CodexCreatureEntry> {
  return {
    convergence_creature: {
      creatureId: 'convergence_creature',
      name: FIRST_CREATURE_TEMP_NAME,
      description: CREATURE_SPECIES_REGISTRY.convergence_creature.description,
      unlocked: false,
      timesCollected: 0,
      firstCollectedAt: null,
      lastCollectedAt: null,
    },
    mandrake_grunt: {
      creatureId: 'mandrake_grunt',
      name: CREATURE_SPECIES_REGISTRY.mandrake_grunt.name,
      description: CREATURE_SPECIES_REGISTRY.mandrake_grunt.description,
      unlocked: false,
      timesCollected: 0,
      firstCollectedAt: null,
      lastCollectedAt: null,
    },
    domovoi_caretaker: {
      creatureId: 'domovoi_caretaker',
      name: CREATURE_SPECIES_REGISTRY.domovoi_caretaker.name,
      description: CREATURE_SPECIES_REGISTRY.domovoi_caretaker.description,
      unlocked: false,
      timesCollected: 0,
      firstCollectedAt: null,
      lastCollectedAt: null,
    },
    imp_sprout: {
      creatureId: 'imp_sprout',
      name: CREATURE_SPECIES_REGISTRY.imp_sprout.name,
      description: CREATURE_SPECIES_REGISTRY.imp_sprout.description,
      unlocked: false,
      timesCollected: 0,
      firstCollectedAt: null,
      lastCollectedAt: null,
    },
  };
}

export function createDefaultSeeds(): Record<CropId, number> {
  return {
    convergence_sprout: 1,
    mandrake_root: 0,
    hearthgrain: 0,
    cinderbud: 0,
  };
}

export function createDefaultInventory(ranchResource = 0): InventoryState {
  const safeResource =
    typeof ranchResource === 'number' && Number.isFinite(ranchResource) && ranchResource >= 0
      ? Math.floor(ranchResource)
      : 0;
  return {
    seeds: createDefaultSeeds(),
    materials: {},
    ranchResource: safeResource,
  };
}

export function createDefaultProgression(
  lifetimeSuccessfulCollections = 0,
  starterSeedGrantedCropIds?: CropId[]
): ProgressionState {
  const safeCount =
    typeof lifetimeSuccessfulCollections === 'number' &&
    Number.isFinite(lifetimeSuccessfulCollections) &&
    lifetimeSuccessfulCollections >= 0
      ? Math.floor(lifetimeSuccessfulCollections)
      : 0;
  const unlockedCropIds = computeUnlockedCropIds(safeCount);
  const grantedSet = new Set<CropId>(
    starterSeedGrantedCropIds
      ? starterSeedGrantedCropIds.filter((id) => unlockedCropIds.includes(id))
      : ['convergence_sprout']
  );

  return {
    lifetimeSuccessfulCollections: safeCount,
    unlockedCropIds,
    starterSeedGrantedCropIds: CROP_IDS.filter((id) => grantedSet.has(id)),
  };
}

export function createDefaultNarrative(): NarrativeProgress {
  return {
    marnieGuidanceCompleted: false,
    rheaContactCompleted: false,
  };
}

export function createDefaultSave(): ChimeraRanchSaveV7 {
  return {
    schemaVersion: 7,
    saveSequence: 1,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOT_TEMPLATES.map(createEmptyPlot),
    ranchResourceBalance: 0,
    inventory: createDefaultInventory(0),
    collectedCreatures: [],
    ownedCreatures: [],
    stableAssignments: [],
    codex: createDefaultCodex(),
    progression: createDefaultProgression(0, ['convergence_sprout']),
    narrative: createDefaultNarrative(),
    audioEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

export function getStarterCodexEntry(save: ChimeraRanchSaveV7): CodexCreatureEntry {
  return save.codex.convergence_creature;
}

function normalizeGrowthStage(stage: unknown): CropGrowthStage {
  if (stage === 2) return 2;
  if (stage === 3) return 3;
  return 1;
}

function normalizeCrop(rawCrop: unknown, status: PlotStatus): PlantedCrop | null {
  if (status !== 'planted' && status !== 'growing') {
    return null;
  }
  if (!rawCrop || typeof rawCrop !== 'object') {
    return {
      cropId: 'convergence_sprout',
      name: STARTER_CROP_NAME,
      stage: status === 'growing' ? 2 : 1,
    };
  }
  const candidate = rawCrop as Partial<PlantedCrop>;
  const cropId: CropId = isCropId(candidate.cropId)
    ? candidate.cropId
    : 'convergence_sprout';
  const def = getCropDefinition(cropId);
  const stage = normalizeGrowthStage(candidate.stage);
  return {
    cropId,
    name:
      typeof candidate.name === 'string' && candidate.name.trim()
        ? candidate.name
        : def.name,
    stage: status === 'planted' ? 1 : stage < 2 ? 2 : stage,
  };
}

function normalizeCreature(rawCreature: unknown, status: PlotStatus): EmergedCreature | null {
  if (status !== 'emerged') {
    return null;
  }
  if (!rawCreature || typeof rawCreature !== 'object') {
    return createDefaultEmergedCreature('convergence_creature');
  }
  const candidate = rawCreature as Partial<EmergedCreature>;
  const speciesId =
    normalizeCreatureSpeciesId(candidate.creatureId) ?? 'convergence_creature';
  const def = CREATURE_SPECIES_REGISTRY[speciesId];
  return {
    creatureId: speciesId,
    name:
      typeof candidate.name === 'string' && candidate.name.trim()
        ? candidate.name
        : speciesId === 'convergence_creature'
        ? FIRST_CREATURE_TEMP_NAME
        : def.name,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description
        : def.description,
    collected: false,
  };
}

function normalizePlotStatus(
  rawStatus: unknown,
  hasCrop: boolean,
  hasCreature: boolean
): PlotStatus {
  if (
    rawStatus === 'empty' ||
    rawStatus === 'prepared' ||
    rawStatus === 'planted' ||
    rawStatus === 'growing' ||
    rawStatus === 'emerged'
  ) {
    return rawStatus;
  }
  if (hasCreature) return 'emerged';
  if (hasCrop) return 'planted';
  return 'empty';
}

function normalizePlots(rawPlots: unknown): RanchPlot[] {
  const rawList = Array.isArray(rawPlots) ? rawPlots : [];
  const byId = new Map<string, Record<string, unknown>>();

  for (const item of rawList) {
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      byId.set((item as { id: string }).id, item as Record<string, unknown>);
    }
  }

  return INITIAL_PLOT_TEMPLATES.map((template) => {
    const saved = byId.get(template.id);
    if (!saved) {
      return createEmptyPlot(template);
    }

    const hasCropObject = Boolean(saved.crop && typeof saved.crop === 'object');
    const hasCreatureObject = Boolean(saved.creature && typeof saved.creature === 'object');
    const status = normalizePlotStatus(saved.status, hasCropObject, hasCreatureObject);

    if (status === 'emerged') {
      return {
        ...template,
        status: 'emerged',
        crop: null,
        creature: normalizeCreature(saved.creature, 'emerged'),
      };
    }

    const crop = normalizeCrop(saved.crop, status);
    return {
      ...template,
      status: crop
        ? crop.stage === 1
          ? 'planted'
          : 'growing'
        : status === 'prepared'
        ? 'prepared'
        : 'empty',
      crop,
      creature: null,
    };
  });
}

function normalizeCollectedRecords(rawRecords: unknown): CollectedCreatureRecord[] {
  if (!Array.isArray(rawRecords)) {
    return [];
  }

  const normalized: CollectedCreatureRecord[] = [];
  for (const entry of rawRecords) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<CollectedCreatureRecord>;
    if (typeof candidate.recordId !== 'string' || !candidate.recordId.trim()) continue;

    const speciesId =
      normalizeCreatureSpeciesId(candidate.creatureId) ?? 'convergence_creature';
    const def = CREATURE_SPECIES_REGISTRY[speciesId];

    normalized.push({
      recordId: candidate.recordId,
      creatureId: speciesId,
      name:
        typeof candidate.name === 'string' && candidate.name.trim()
          ? candidate.name
          : speciesId === 'convergence_creature'
          ? FIRST_CREATURE_TEMP_NAME
          : def.name,
      sourcePlotId:
        typeof candidate.sourcePlotId === 'string' && candidate.sourcePlotId.trim()
          ? candidate.sourcePlotId
          : 'plot-01',
      rewardAmount:
        typeof candidate.rewardAmount === 'number' &&
        Number.isFinite(candidate.rewardAmount) &&
        candidate.rewardAmount >= 0
          ? candidate.rewardAmount
          : COLLECTION_REWARD_AMOUNT,
      collectedAt:
        typeof candidate.collectedAt === 'string' && candidate.collectedAt.trim()
          ? candidate.collectedAt
          : new Date().toISOString(),
    });
  }

  return normalized;
}

function normalizeOwnedCreatures(
  rawOwned: unknown,
  collectedRecords: CollectedCreatureRecord[]
): OwnedCreatureRecord[] {
  const seenIds = new Set<string>();
  const normalized: OwnedCreatureRecord[] = [];

  if (Array.isArray(rawOwned) && rawOwned.length > 0) {
    for (let i = 0; i < rawOwned.length; i++) {
      const entry = rawOwned[i];
      if (!entry || typeof entry !== 'object') continue;
      const candidate = entry as Partial<OwnedCreatureRecord>;
      const speciesId =
        normalizeCreatureSpeciesId(candidate.speciesId) ?? 'convergence_creature';
      const def = CREATURE_SPECIES_REGISTRY[speciesId];
      let instanceId =
        typeof candidate.instanceId === 'string' && candidate.instanceId.trim()
          ? candidate.instanceId.trim()
          : `creature-${i + 1}`;
      while (seenIds.has(instanceId)) {
        instanceId = `${instanceId}-dup-${seenIds.size + 1}`;
      }
      seenIds.add(instanceId);

      normalized.push({
        instanceId,
        speciesId,
        name:
          typeof candidate.name === 'string' && candidate.name.trim()
            ? candidate.name
            : speciesId === 'convergence_creature'
            ? FIRST_CREATURE_TEMP_NAME
            : def.name,
        sourcePlotId:
          typeof candidate.sourcePlotId === 'string' && candidate.sourcePlotId.trim()
            ? candidate.sourcePlotId
            : 'plot-01',
        collectedAt:
          typeof candidate.collectedAt === 'string' && candidate.collectedAt.trim()
            ? candidate.collectedAt
            : new Date().toISOString(),
        assignedStationId:
          typeof candidate.assignedStationId === 'string' &&
          candidate.assignedStationId.trim()
            ? candidate.assignedStationId.trim()
            : null,
      });
    }
    return normalized;
  }

  for (let i = 0; i < collectedRecords.length; i++) {
    const record = collectedRecords[i];
    const speciesId =
      normalizeCreatureSpeciesId(record.creatureId) ?? 'convergence_creature';
    let instanceId = record.recordId.trim() || `migrated-creature-${i + 1}`;
    while (seenIds.has(instanceId)) {
      instanceId = `${instanceId}-${seenIds.size + 1}`;
    }
    seenIds.add(instanceId);

    normalized.push({
      instanceId,
      speciesId,
      name: record.name,
      sourcePlotId: record.sourcePlotId,
      collectedAt: record.collectedAt,
      assignedStationId: null,
    });
  }

  return normalized;
}

function normalizeStableAssignments(
  rawAssignments: unknown,
  ownedCreatures: OwnedCreatureRecord[]
): { ownedCreatures: OwnedCreatureRecord[]; stableAssignments: StableAssignmentRecord[] } {
  const ownedById = new Map<string, OwnedCreatureRecord>(
    ownedCreatures.map((creature) => [
      creature.instanceId,
      { ...creature, assignedStationId: null },
    ])
  );
  const stableAssignments: StableAssignmentRecord[] = [];
  const assignedCreatures = new Set<string>();
  const seenAssignmentIds = new Set<string>();

  if (Array.isArray(rawAssignments)) {
    for (let i = 0; i < rawAssignments.length; i++) {
      const entry = rawAssignments[i];
      if (!entry || typeof entry !== 'object') continue;
      const candidate = entry as Partial<StableAssignmentRecord>;
      if (
        typeof candidate.creatureInstanceId !== 'string' ||
        typeof candidate.stationId !== 'string' ||
        !candidate.stationId.trim()
      ) {
        continue;
      }

      const owned = ownedById.get(candidate.creatureInstanceId);
      if (!owned || assignedCreatures.has(candidate.creatureInstanceId)) {
        continue;
      }

      let assignmentId =
        typeof candidate.assignmentId === 'string' && candidate.assignmentId.trim()
          ? candidate.assignmentId.trim()
          : `assign-${i + 1}`;
      while (seenAssignmentIds.has(assignmentId)) {
        assignmentId = `${assignmentId}-${seenAssignmentIds.size + 1}`;
      }
      seenAssignmentIds.add(assignmentId);
      assignedCreatures.add(candidate.creatureInstanceId);

      const stationId = candidate.stationId.trim();
      owned.assignedStationId = stationId;
      stableAssignments.push({
        assignmentId,
        creatureInstanceId: candidate.creatureInstanceId,
        stationId,
        assignedAt:
          typeof candidate.assignedAt === 'string' && candidate.assignedAt.trim()
            ? candidate.assignedAt
            : new Date().toISOString(),
      });
    }
  }

  return {
    ownedCreatures: Array.from(ownedById.values()),
    stableAssignments,
  };
}

function normalizeCodex(
  rawCodex: unknown,
  collectedRecords: CollectedCreatureRecord[],
  ownedCreatures: OwnedCreatureRecord[]
): Record<CreatureSpeciesId, CodexCreatureEntry> {
  const defaults = createDefaultCodex();
  const codexObj =
    rawCodex && typeof rawCodex === 'object'
      ? (rawCodex as Record<string, unknown>)
      : {};

  const result = { ...defaults };

  for (const speciesId of CREATURE_SPECIES_IDS) {
    const baseEntry = defaults[speciesId];
    let rawEntryUnknown = codexObj[speciesId];
    if (
      speciesId === 'convergence_creature' &&
      (!rawEntryUnknown || typeof rawEntryUnknown !== 'object')
    ) {
      rawEntryUnknown = codexObj.unidentified_convergence_creature;
    }

    const rawEntry =
      rawEntryUnknown && typeof rawEntryUnknown === 'object'
        ? (rawEntryUnknown as Partial<CodexCreatureEntry>)
        : null;

    const matchingCollected = collectedRecords.filter(
      (r) => normalizeCreatureSpeciesId(r.creatureId) === speciesId
    );
    const matchingOwned = ownedCreatures.filter((o) => o.speciesId === speciesId);

    const rawTimes =
      rawEntry &&
      typeof rawEntry.timesCollected === 'number' &&
      Number.isFinite(rawEntry.timesCollected) &&
      rawEntry.timesCollected >= 0
        ? Math.floor(rawEntry.timesCollected)
        : 0;

    const timesCollected = Math.max(
      rawTimes,
      matchingCollected.length,
      matchingOwned.length
    );
    const unlocked = timesCollected > 0;

    result[speciesId] = {
      ...baseEntry,
      unlocked,
      timesCollected,
      firstCollectedAt: unlocked
        ? typeof rawEntry?.firstCollectedAt === 'string'
          ? rawEntry.firstCollectedAt
          : matchingCollected[0]?.collectedAt ?? matchingOwned[0]?.collectedAt ?? null
        : null,
      lastCollectedAt: unlocked
        ? typeof rawEntry?.lastCollectedAt === 'string'
          ? rawEntry.lastCollectedAt
          : matchingCollected[matchingCollected.length - 1]?.collectedAt ??
            matchingOwned[matchingOwned.length - 1]?.collectedAt ??
            null
        : null,
    };
  }

  return result;
}

function normalizeInventory(
  rawInventory: unknown,
  ranchResourceBalance: number
): InventoryState {
  const seeds = createDefaultSeeds();
  const materials: Record<string, number> = {};

  if (rawInventory && typeof rawInventory === 'object') {
    const invObj = rawInventory as {
      seeds?: unknown;
      materials?: unknown;
    };

    if (invObj.seeds && typeof invObj.seeds === 'object') {
      const rawSeeds = invObj.seeds as Record<string, unknown>;
      for (const cropId of CROP_IDS) {
        const val = rawSeeds[cropId];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          seeds[cropId] = Math.floor(val);
        }
      }
    }

    if (
      invObj.materials &&
      typeof invObj.materials === 'object' &&
      !Array.isArray(invObj.materials)
    ) {
      const rawMaterials = invObj.materials as Record<string, unknown>;
      for (const [key, val] of Object.entries(rawMaterials)) {
        if (
          key.trim() &&
          typeof val === 'number' &&
          Number.isFinite(val) &&
          val >= 0
        ) {
          materials[key] = Math.floor(val);
        }
      }
    }
  }

  return {
    seeds,
    materials,
    ranchResource: ranchResourceBalance,
  };
}

function normalizeNarrative(rawNarrative: unknown): NarrativeProgress {
  if (!rawNarrative || typeof rawNarrative !== 'object') {
    return createDefaultNarrative();
  }
  const candidate = rawNarrative as Partial<NarrativeProgress>;
  const rheaContactCompleted = candidate.rheaContactCompleted === true;
  const marnieGuidanceCompleted =
    candidate.marnieGuidanceCompleted === true || rheaContactCompleted;

  return {
    marnieGuidanceCompleted,
    rheaContactCompleted,
  };
}

function buildMigratedV7(raw: Record<string, unknown>): ChimeraRanchSaveV7 {
  const plots = normalizePlots(raw.plots);
  const validIds = new Set(plots.map((p) => p.id));
  const selectedPlotId =
    typeof raw.selectedPlotId === 'string' && validIds.has(raw.selectedPlotId)
      ? raw.selectedPlotId
      : null;

  const collectedCreatures = normalizeCollectedRecords(raw.collectedCreatures);
  const rawOwned = normalizeOwnedCreatures(raw.ownedCreatures, collectedCreatures);
  const { ownedCreatures, stableAssignments } = normalizeStableAssignments(
    raw.stableAssignments,
    rawOwned
  );
  const codex = normalizeCodex(raw.codex, collectedCreatures, ownedCreatures);
  const narrative = normalizeNarrative(raw.narrative);

  const rawBalance = raw.ranchResourceBalance;
  const fallbackEarnedBalance = collectedCreatures.reduce(
    (sum, record) => sum + record.rewardAmount,
    0
  );
  const ranchResourceBalance =
    typeof rawBalance === 'number' && Number.isFinite(rawBalance) && rawBalance >= 0
      ? Math.floor(rawBalance)
      : fallbackEarnedBalance;

  const inventory = normalizeInventory(raw.inventory, ranchResourceBalance);

  const totalCodexCollections = CREATURE_SPECIES_IDS.reduce(
    (sum, id) => sum + codex[id].timesCollected,
    0
  );
  const rawProg =
    raw.progression && typeof raw.progression === 'object'
      ? (raw.progression as Partial<ProgressionState>)
      : null;
  const rawLifetime =
    rawProg &&
    typeof rawProg.lifetimeSuccessfulCollections === 'number' &&
    Number.isFinite(rawProg.lifetimeSuccessfulCollections) &&
    rawProg.lifetimeSuccessfulCollections >= 0
      ? Math.floor(rawProg.lifetimeSuccessfulCollections)
      : 0;
  const lifetimeSuccessfulCollections = Math.max(
    rawLifetime,
    totalCodexCollections,
    collectedCreatures.length,
    ownedCreatures.length
  );

  const unlockedCropIds = computeUnlockedCropIds(lifetimeSuccessfulCollections);
  const rawGranted = Array.isArray(rawProg?.starterSeedGrantedCropIds)
    ? rawProg.starterSeedGrantedCropIds.filter((id): id is CropId => isCropId(id))
    : [];
  const grantedSet = new Set<CropId>(rawGranted);

  // One-time backfill of starter seeds ONLY for expansion crops unlocked before v7 tracking existed,
  // and ONLY if the player has 0 seeds of that crop and no plot currently holds that crop.
  for (const unlockedId of unlockedCropIds) {
    if (!grantedSet.has(unlockedId)) {
      if (unlockedId !== 'convergence_sprout') {
        const alreadyPlantedOnPlot = plots.some(
          (plot) => plot.crop?.cropId === unlockedId
        );
        if ((inventory.seeds[unlockedId] ?? 0) === 0 && !alreadyPlantedOnPlot) {
          inventory.seeds[unlockedId] = 1;
        }
      }
      grantedSet.add(unlockedId);
    }
  }

  const rawSeq = raw.saveSequence;
  const saveSequence =
    typeof rawSeq === 'number' && Number.isFinite(rawSeq) && rawSeq >= 1
      ? Math.floor(rawSeq)
      : 1;

  return {
    schemaVersion: 7,
    saveSequence,
    ranchName:
      typeof raw.ranchName === 'string' && raw.ranchName.trim()
        ? raw.ranchName
        : 'CHIMERA RANCH CO.',
    selectedPlotId,
    plots,
    ranchResourceBalance,
    inventory,
    collectedCreatures,
    ownedCreatures,
    stableAssignments,
    codex,
    progression: createDefaultProgression(
      lifetimeSuccessfulCollections,
      CROP_IDS.filter((id) => grantedSet.has(id))
    ),
    narrative,
    audioEnabled: typeof raw.audioEnabled === 'boolean' ? raw.audioEnabled : true,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Strict structural & domain validation run on v7 saves before persisting and during readback verification.
 */
export function validateSaveCandidate(candidate: unknown): candidate is ChimeraRanchSaveV7 {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }

  const save = candidate as Partial<ChimeraRanchSaveV7>;
  if (save.schemaVersion !== 7) return false;
  if (
    typeof save.saveSequence !== 'number' ||
    !Number.isInteger(save.saveSequence) ||
    save.saveSequence < 1
  ) {
    return false;
  }
  if (typeof save.ranchName !== 'string' || !save.ranchName.trim()) return false;
  if (typeof save.audioEnabled !== 'boolean') return false;
  if (typeof save.updatedAt !== 'string' || !save.updatedAt.trim()) return false;
  if (!isNonNegativeInteger(save.ranchResourceBalance)) {
    return false;
  }

  // Validate plots
  if (!Array.isArray(save.plots) || save.plots.length !== INITIAL_PLOT_TEMPLATES.length) {
    return false;
  }

  const plotIds = new Set<string>();
  for (const plot of save.plots) {
    if (!plot || typeof plot !== 'object' || typeof plot.id !== 'string') {
      return false;
    }
    plotIds.add(plot.id);

    if (
      plot.status !== 'empty' &&
      plot.status !== 'prepared' &&
      plot.status !== 'planted' &&
      plot.status !== 'growing' &&
      plot.status !== 'emerged'
    ) {
      return false;
    }

    if (plot.status === 'planted' || plot.status === 'growing') {
      if (
        !plot.crop ||
        !isCropId(plot.crop.cropId) ||
        typeof plot.crop.name !== 'string' ||
        !plot.crop.name.trim() ||
        (plot.crop.stage !== 1 && plot.crop.stage !== 2 && plot.crop.stage !== 3) ||
        plot.creature !== null
      ) {
        return false;
      }
    } else if (plot.status === 'emerged') {
      if (
        !plot.creature ||
        !isCreatureSpeciesId(plot.creature.creatureId) ||
        typeof plot.creature.name !== 'string' ||
        !plot.creature.name.trim() ||
        typeof plot.creature.description !== 'string' ||
        !plot.creature.description.trim() ||
        plot.creature.collected !== false ||
        plot.crop !== null
      ) {
        return false;
      }
    } else {
      if (plot.crop !== null || plot.creature !== null) {
        return false;
      }
    }
  }

  for (const template of INITIAL_PLOT_TEMPLATES) {
    if (!plotIds.has(template.id)) {
      return false;
    }
  }

  if (
    save.selectedPlotId !== null &&
    (typeof save.selectedPlotId !== 'string' || !plotIds.has(save.selectedPlotId))
  ) {
    return false;
  }

  // Validate inventory (seeds, materials, ranchResource parity)
  if (!save.inventory || typeof save.inventory !== 'object' || Array.isArray(save.inventory)) {
    return false;
  }
  if (
    !isNonNegativeInteger(save.inventory.ranchResource) ||
    save.inventory.ranchResource !== save.ranchResourceBalance
  ) {
    return false;
  }
  if (
    !save.inventory.seeds ||
    typeof save.inventory.seeds !== 'object' ||
    Array.isArray(save.inventory.seeds)
  ) {
    return false;
  }
  const seedKeys = Object.keys(save.inventory.seeds);
  if (seedKeys.length !== CROP_IDS.length) {
    return false;
  }
  for (const key of seedKeys) {
    if (!isCropId(key)) return false;
    if (!isNonNegativeInteger(save.inventory.seeds[key])) return false;
  }
  if (
    !save.inventory.materials ||
    typeof save.inventory.materials !== 'object' ||
    Array.isArray(save.inventory.materials)
  ) {
    return false;
  }
  for (const [matKey, matVal] of Object.entries(save.inventory.materials)) {
    if (!matKey.trim() || !isNonNegativeInteger(matVal)) {
      return false;
    }
  }

  // Validate collectedCreatures history log
  if (!Array.isArray(save.collectedCreatures)) {
    return false;
  }
  for (const record of save.collectedCreatures) {
    if (
      !record ||
      typeof record !== 'object' ||
      typeof record.recordId !== 'string' ||
      !record.recordId.trim() ||
      !isCreatureSpeciesId(record.creatureId) ||
      typeof record.name !== 'string' ||
      !record.name.trim() ||
      typeof record.sourcePlotId !== 'string' ||
      !record.sourcePlotId.trim() ||
      typeof record.rewardAmount !== 'number' ||
      !Number.isFinite(record.rewardAmount) ||
      record.rewardAmount < 0 ||
      typeof record.collectedAt !== 'string' ||
      !record.collectedAt.trim()
    ) {
      return false;
    }
  }

  // Validate individual owned creatures
  if (!Array.isArray(save.ownedCreatures)) {
    return false;
  }
  const ownedById = new Map<string, OwnedCreatureRecord>();
  const ownedCountBySpecies: Record<CreatureSpeciesId, number> = {
    convergence_creature: 0,
    mandrake_grunt: 0,
    domovoi_caretaker: 0,
    imp_sprout: 0,
  };
  let assignedOwnedCount = 0;

  for (const owned of save.ownedCreatures) {
    if (
      !owned ||
      typeof owned !== 'object' ||
      typeof owned.instanceId !== 'string' ||
      !owned.instanceId.trim() ||
      ownedById.has(owned.instanceId) ||
      !isCreatureSpeciesId(owned.speciesId) ||
      typeof owned.name !== 'string' ||
      !owned.name.trim() ||
      typeof owned.sourcePlotId !== 'string' ||
      !owned.sourcePlotId.trim() ||
      typeof owned.collectedAt !== 'string' ||
      !owned.collectedAt.trim()
    ) {
      return false;
    }
    if (
      owned.assignedStationId !== null &&
      (typeof owned.assignedStationId !== 'string' || !owned.assignedStationId.trim())
    ) {
      return false;
    }
    if (owned.assignedStationId !== null) {
      assignedOwnedCount += 1;
    }
    ownedById.set(owned.instanceId, owned);
    ownedCountBySpecies[owned.speciesId] += 1;
  }

  // Validate stable assignments
  if (!Array.isArray(save.stableAssignments)) {
    return false;
  }
  const seenAssignmentIds = new Set<string>();
  const assignedCreatureIds = new Set<string>();
  for (const assignment of save.stableAssignments) {
    if (
      !assignment ||
      typeof assignment !== 'object' ||
      typeof assignment.assignmentId !== 'string' ||
      !assignment.assignmentId.trim() ||
      seenAssignmentIds.has(assignment.assignmentId) ||
      typeof assignment.creatureInstanceId !== 'string' ||
      !assignment.creatureInstanceId.trim() ||
      assignedCreatureIds.has(assignment.creatureInstanceId) ||
      typeof assignment.stationId !== 'string' ||
      !assignment.stationId.trim() ||
      typeof assignment.assignedAt !== 'string' ||
      !assignment.assignedAt.trim()
    ) {
      return false;
    }
    const referencedOwned = ownedById.get(assignment.creatureInstanceId);
    if (!referencedOwned || referencedOwned.assignedStationId !== assignment.stationId) {
      return false;
    }
    seenAssignmentIds.add(assignment.assignmentId);
    assignedCreatureIds.add(assignment.creatureInstanceId);
  }
  if (assignedOwnedCount !== save.stableAssignments.length) {
    return false;
  }

  // Validate codex entries & consistency with ownership
  if (!save.codex || typeof save.codex !== 'object' || Array.isArray(save.codex)) {
    return false;
  }
  const codexKeys = Object.keys(save.codex);
  if (codexKeys.length !== CREATURE_SPECIES_IDS.length) {
    return false;
  }

  let totalCodexCollections = 0;
  for (const speciesId of CREATURE_SPECIES_IDS) {
    const entry = save.codex[speciesId];
    if (
      !entry ||
      typeof entry !== 'object' ||
      entry.creatureId !== speciesId ||
      typeof entry.name !== 'string' ||
      !entry.name.trim() ||
      typeof entry.description !== 'string' ||
      !entry.description.trim() ||
      typeof entry.unlocked !== 'boolean' ||
      !isNonNegativeInteger(entry.timesCollected)
    ) {
      return false;
    }
    if (entry.unlocked && entry.timesCollected < 1) {
      return false;
    }
    if (!entry.unlocked && entry.timesCollected > 0) {
      return false;
    }
    if (ownedCountBySpecies[speciesId] > 0) {
      if (!entry.unlocked || entry.timesCollected < ownedCountBySpecies[speciesId]) {
        return false;
      }
    }
    totalCodexCollections += entry.timesCollected;
  }

  // Validate progression counters, unlocked crops & one-time starter seed claims
  if (
    !save.progression ||
    typeof save.progression !== 'object' ||
    Array.isArray(save.progression) ||
    !isNonNegativeInteger(save.progression.lifetimeSuccessfulCollections) ||
    !Array.isArray(save.progression.unlockedCropIds) ||
    !Array.isArray(save.progression.starterSeedGrantedCropIds)
  ) {
    return false;
  }
  if (
    save.progression.lifetimeSuccessfulCollections < totalCodexCollections ||
    save.progression.lifetimeSuccessfulCollections < save.ownedCreatures.length
  ) {
    return false;
  }

  const expectedUnlocked = computeUnlockedCropIds(
    save.progression.lifetimeSuccessfulCollections
  );
  const seenUnlocked = new Set<CropId>();
  for (const cropId of save.progression.unlockedCropIds) {
    if (!isCropId(cropId) || seenUnlocked.has(cropId)) {
      return false;
    }
    seenUnlocked.add(cropId);
  }
  if (seenUnlocked.size !== expectedUnlocked.length) {
    return false;
  }
  for (const expectedId of expectedUnlocked) {
    if (!seenUnlocked.has(expectedId)) {
      return false;
    }
  }

  const seenGranted = new Set<CropId>();
  for (const grantedId of save.progression.starterSeedGrantedCropIds) {
    if (!isCropId(grantedId) || seenGranted.has(grantedId) || !seenUnlocked.has(grantedId)) {
      return false;
    }
    seenGranted.add(grantedId);
  }

  // Validate narrative progression
  if (
    !save.narrative ||
    typeof save.narrative.marnieGuidanceCompleted !== 'boolean' ||
    typeof save.narrative.rheaContactCompleted !== 'boolean'
  ) {
    return false;
  }

  if (save.narrative.rheaContactCompleted && !save.narrative.marnieGuidanceCompleted) {
    return false;
  }

  return true;
}

export function parseStrictV7Save(rawJson: string): ChimeraRanchSaveV7 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!validateSaveCandidate(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const parseStrictV6Save = parseStrictV7Save;
export const parseStrictV5Save = parseStrictV7Save;

export function parseAndMigrateSave(rawJson: string): ChimeraRanchSaveV7 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion === 7) {
      return validateSaveCandidate(candidate) ? candidate : null;
    }

    if (
      candidate.schemaVersion === 6 ||
      candidate.schemaVersion === 5 ||
      candidate.schemaVersion === 4 ||
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      if (!Array.isArray(candidate.plots)) {
        return null;
      }
      const migrated = buildMigratedV7(candidate);
      return validateSaveCandidate(migrated) ? migrated : null;
    }

    return null;
  } catch {
    return null;
  }
}

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeReadStorage(
  storage: Storage,
  key: string
): { ok: true; value: string | null } | { ok: false } {
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch {
    return { ok: false };
  }
}

function safeWriteStorage(storage: Storage, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveStorage(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Graceful no-op
  }
}

function preserveDamagedSnapshot(storage: Storage, rawDamaged: string): void {
  safeWriteStorage(storage, SAVE_DAMAGED_KEY_V7, rawDamaged);
}

/**
 * Validates, backs up the previous valid v7 primary save, writes the new v7 save,
 * and verifies readback parsing. Never discards valid data if validation or storage fails.
 */
export function persistGameSaveSafe(save: ChimeraRanchSaveV7): PersistSaveResult {
  const candidate: ChimeraRanchSaveV7 = {
    ...save,
    schemaVersion: 7,
    saveSequence: Math.max(1, Math.floor((save.saveSequence || 0) + 1)),
    updatedAt: new Date().toISOString(),
  };

  if (!validateSaveCandidate(candidate)) {
    return {
      ok: false,
      save,
      errorReason: 'validation_failed',
      warning: 'Changes could not be validated for saving. Previous saved data was left intact.',
    };
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(candidate);
  } catch {
    return {
      ok: false,
      save,
      errorReason: 'validation_failed',
      warning: 'Changes could not be prepared for saving. Previous saved data was left intact.',
    };
  }

  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'storage_write_failed',
      warning:
        'Browser storage is unavailable. Your ranch continues in memory for this session, but progress may not survive closing.',
    };
  }

  const previousPrimary = safeReadStorage(storage, SAVE_STORAGE_KEY_V7);
  if (previousPrimary.ok && previousPrimary.value !== null) {
    const validPrevious = parseStrictV7Save(previousPrimary.value);
    if (validPrevious) {
      safeWriteStorage(storage, SAVE_BACKUP_KEY_V7, previousPrimary.value);
    }
  }

  const wrotePrimary = safeWriteStorage(storage, SAVE_STORAGE_KEY_V7, serialized);
  if (!wrotePrimary) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'storage_write_failed',
      warning:
        'Could not write progress to device storage (storage may be full or restricted). Active session remains playable in memory.',
    };
  }

  const verifiedRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V7);
  if (!verifiedRead.ok || verifiedRead.value === null) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'verification_failed',
      warning:
        'Saved data could not be verified after writing. Active session remains playable in memory.',
    };
  }

  const parsedBack = parseStrictV7Save(verifiedRead.value);
  if (!parsedBack || parsedBack.saveSequence !== candidate.saveSequence) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'verification_failed',
      warning:
        'Saved data verification did not match. Active session remains playable in memory.',
    };
  }

  return {
    ok: true,
    save: parsedBack,
    warning: null,
  };
}

function findRecoverableBackup(storage: Storage): ChimeraRanchSaveV7 | null {
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V7);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV7Save(backupRead.value);
    if (parsedBackup) {
      return parsedBackup;
    }
  }

  const legacyKeysToRecover = [
    LEGACY_SAVE_STORAGE_KEY_V6,
    LEGACY_SAVE_BACKUP_KEY_V6,
    LEGACY_SAVE_STORAGE_KEY_V5,
    LEGACY_SAVE_BACKUP_KEY_V5,
    LEGACY_SAVE_STORAGE_KEY_V4,
  ];
  for (const key of legacyKeysToRecover) {
    const legacyRead = safeReadStorage(storage, key);
    if (legacyRead.ok && legacyRead.value !== null) {
      const parsedLegacy = parseAndMigrateSave(legacyRead.value);
      if (parsedLegacy) {
        return parsedLegacy;
      }
    }
  }

  return null;
}

/**
 * Distinguishes fresh saves, valid loads, legacy migrations (v1-v6 -> v7),
 * missing/damaged primary saves with valid backup recovery, unreadable saves
 * with no backup, and unavailable browser storage.
 */
export function loadGameSaveWithReport(): SaveLoadReport {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      status: 'storage_unavailable',
      save: createDefaultSave(),
      backupSave: null,
      warning:
        'Browser storage is unavailable. Progress will stay active during this session but may not persist after closing.',
      recoveryMessage: null,
    };
  }

  const primaryRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V7);
  if (!primaryRead.ok) {
    return {
      status: 'storage_unavailable',
      save: createDefaultSave(),
      backupSave: null,
      warning:
        'Could not read device storage. Progress will stay active in memory during this session.',
      recoveryMessage: null,
    };
  }

  // 1. Primary v7 exists
  if (primaryRead.value !== null) {
    const parsedPrimary = parseStrictV7Save(primaryRead.value);
    if (parsedPrimary) {
      return {
        status: 'loaded',
        save: parsedPrimary,
        backupSave: null,
        warning: null,
        recoveryMessage: null,
      };
    }

    preserveDamagedSnapshot(storage, primaryRead.value);
    const backup = findRecoverableBackup(storage);
    if (backup) {
      return {
        status: 'recoverable_from_backup',
        save: backup,
        backupSave: backup,
        warning: null,
        recoveryMessage:
          'Your primary ranch save could not be read, but a valid local backup was found.',
      };
    }

    return {
      status: 'corrupted_no_backup',
      save: createDefaultSave(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your saved ranch progress could not be read, and no valid backup was found.',
    };
  }

  // 2. Primary v7 is missing — check dedicated v7 backup before checking legacy or fresh state
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V7);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV7Save(backupRead.value);
    if (parsedBackup) {
      return {
        status: 'backup_only_available',
        save: parsedBackup,
        backupSave: parsedBackup,
        warning: null,
        recoveryMessage:
          'Your primary ranch save is missing, but a recent local backup was found.',
      };
    }

    preserveDamagedSnapshot(storage, backupRead.value);
    return {
      status: 'corrupted_no_backup',
      save: createDefaultSave(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your backup ranch save could not be read, and no primary save was found.',
    };
  }

  // 3. Check legacy v6 -> v5 -> v4 -> v3 -> v2 -> v1 migrations (preserving original legacy keys untouched)
  const legacyKeys: Array<{ key: string; version: 6 | 5 | 4 | 3 | 2 | 1; backupKey?: string }> = [
    { key: LEGACY_SAVE_STORAGE_KEY_V6, version: 6, backupKey: LEGACY_SAVE_BACKUP_KEY_V6 },
    { key: LEGACY_SAVE_STORAGE_KEY_V5, version: 5, backupKey: LEGACY_SAVE_BACKUP_KEY_V5 },
    { key: LEGACY_SAVE_STORAGE_KEY_V4, version: 4 },
    { key: LEGACY_SAVE_STORAGE_KEY_V3, version: 3 },
    { key: LEGACY_SAVE_STORAGE_KEY_V2, version: 2 },
    { key: LEGACY_SAVE_STORAGE_KEY_V1, version: 1 },
  ];

  for (const legacy of legacyKeys) {
    const legacyRead = safeReadStorage(storage, legacy.key);
    if (legacyRead.ok && legacyRead.value !== null) {
      const migrated = parseAndMigrateSave(legacyRead.value);
      if (migrated) {
        const persisted = persistGameSaveSafe(migrated);
        return {
          status: 'migrated',
          save: persisted.save,
          backupSave: null,
          warning: persisted.warning,
          recoveryMessage: null,
          migratedFromVersion: legacy.version,
        };
      }

      preserveDamagedSnapshot(storage, legacyRead.value);
      if (legacy.backupKey) {
        const legacyBackupRead = safeReadStorage(storage, legacy.backupKey);
        if (legacyBackupRead.ok && legacyBackupRead.value !== null) {
          const migratedBackup = parseAndMigrateSave(legacyBackupRead.value);
          if (migratedBackup) {
            return {
              status: 'recoverable_from_backup',
              save: migratedBackup,
              backupSave: migratedBackup,
              warning: null,
              recoveryMessage:
                'Your earlier ranch save could not be read, but a valid local backup was found.',
            };
          }
        }
      }

      return {
        status: 'corrupted_no_backup',
        save: createDefaultSave(),
        backupSave: null,
        warning: null,
        recoveryMessage:
          'An earlier ranch save was found, but its data could not be read.',
      };
    }
  }

  // 4. Check if a previously preserved damaged marker exists with no active primary/backup
  const damagedRead = safeReadStorage(storage, SAVE_DAMAGED_KEY_V7);
  if (damagedRead.ok && damagedRead.value !== null) {
    return {
      status: 'corrupted_no_backup',
      save: createDefaultSave(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Saved ranch progress could not be loaded previously and remains unreadable.',
    };
  }

  // 5. Genuine brand-new player
  const fresh = createDefaultSave();
  const persisted = persistGameSaveSafe(fresh);
  return {
    status: persisted.ok ? 'fresh' : 'storage_unavailable',
    save: persisted.save,
    backupSave: null,
    warning: persisted.warning,
    recoveryMessage: null,
  };
}

export function restoreBackupSave(backup: ChimeraRanchSaveV7): PersistSaveResult {
  const result = persistGameSaveSafe(backup);
  if (result.ok) {
    const storage = getLocalStorageSafe();
    if (storage) {
      safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V7);
    }
  }
  return result;
}

export function startNewGameAfterDamage(): PersistSaveResult {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V7);
    safeRemoveStorage(storage, SAVE_BACKUP_KEY_V7);
  }
  const fresh = createDefaultSave();
  return persistGameSaveSafe(fresh);
}

export function loadGameSave(): ChimeraRanchSaveV7 {
  return loadGameSaveWithReport().save;
}

export function persistGameSave(save: ChimeraRanchSaveV7): ChimeraRanchSaveV7 {
  return persistGameSaveSafe(save).save;
}

export function resetGameSaveSafe(): PersistSaveResult {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V7);
  }
  const fresh = createDefaultSave();
  return persistGameSaveSafe(fresh);
}

export function resetGameSave(): ChimeraRanchSaveV7 {
  return resetGameSaveSafe().save;
}

export interface PlotActionOptions {
  allowInMemoryFallback?: boolean;
}

export function preparePlotInSave(
  save: ChimeraRanchSaveV7,
  plotId: string,
  options: PlotActionOptions = {}
): PlotMutationResult {
  const target = save.plots.find((plot) => plot.id === plotId);
  if (!target) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'plot_not_found',
    };
  }
  if (target.status !== 'empty') {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_plot_state',
    };
  }

  const persistResult = persistGameSaveSafe({
    ...save,
    plots: save.plots.map((plot) =>
      plot.id === plotId
        ? { ...plot, status: 'prepared', crop: null, creature: null }
        : plot
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: persistResult.warning,
      errorReason: 'persistence_failed',
    };
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

/**
 * Plants a crop onto a prepared plot using the Stage 1 registry and v7 seed inventory.
 * - Requires unlocked crop + at least 1 seed.
 * - Consumes exactly 1 seed only when the plot update commits.
 * - Rolls back completely if persistence fails (when allowInMemoryFallback is false).
 */
export function plantCropInSave(
  save: ChimeraRanchSaveV7,
  plotId: string,
  cropId: CropId,
  options: PlotActionOptions = {}
): PlotMutationResult {
  const target = save.plots.find((plot) => plot.id === plotId);
  if (!target) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'plot_not_found',
    };
  }
  if (target.status !== 'prepared') {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_plot_state',
    };
  }
  if (!isCropId(cropId)) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_crop',
    };
  }
  if (!save.progression.unlockedCropIds.includes(cropId)) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'crop_locked',
    };
  }
  const availableSeeds = save.inventory.seeds[cropId] ?? 0;
  if (availableSeeds < 1) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'insufficient_seeds',
    };
  }

  const cropDef = getCropDefinition(cropId);
  const persistResult = persistGameSaveSafe({
    ...save,
    inventory: {
      ...save.inventory,
      seeds: {
        ...save.inventory.seeds,
        [cropId]: availableSeeds - 1,
      },
    },
    plots: save.plots.map((plot) =>
      plot.id === plotId
        ? {
            ...plot,
            status: 'planted',
            crop: {
              cropId,
              name: cropDef.name,
              stage: 1,
            },
            creature: null,
          }
        : plot
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: persistResult.warning,
      errorReason: 'persistence_failed',
    };
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

/**
 * Advances a planted or growing crop by exactly 1 stage (1 -> 2 -> 3).
 * Protected against advancing past stage 3 or running on invalid plot states.
 */
export function advancePlotGrowthInSave(
  save: ChimeraRanchSaveV7,
  plotId: string,
  options: PlotActionOptions = {}
): PlotMutationResult {
  const target = save.plots.find((plot) => plot.id === plotId);
  if (!target) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'plot_not_found',
    };
  }
  if (
    !target.crop ||
    (target.status !== 'planted' && target.status !== 'growing') ||
    target.crop.stage >= 3
  ) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_plot_state',
    };
  }

  const nextStage: CropGrowthStage = target.crop.stage === 1 ? 2 : 3;
  const persistResult = persistGameSaveSafe({
    ...save,
    plots: save.plots.map((plot) =>
      plot.id === plotId && plot.crop
        ? {
            ...plot,
            status: 'growing',
            crop: {
              ...plot.crop,
              stage: nextStage,
            },
          }
        : plot
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: persistResult.warning,
      errorReason: 'persistence_failed',
    };
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

/**
 * Transitions a Stage 3 mature crop plot into the 'emerged' state with its matching creature species.
 */
export function triggerPlotEmergenceInSave(
  save: ChimeraRanchSaveV7,
  plotId: string,
  options: PlotActionOptions = {}
): PlotMutationResult {
  const target = save.plots.find((plot) => plot.id === plotId);
  if (!target) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'plot_not_found',
    };
  }
  if (target.status !== 'growing' || !target.crop || target.crop.stage !== 3) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_plot_state',
    };
  }
  if (!isCropId(target.crop.cropId)) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: null,
      errorReason: 'invalid_crop',
    };
  }

  const cropDef = getCropDefinition(target.crop.cropId);
  const emergedCreature = createDefaultEmergedCreature(cropDef.creatureSpeciesId);

  const persistResult = persistGameSaveSafe({
    ...save,
    plots: save.plots.map((plot) =>
      plot.id === plotId
        ? {
            ...plot,
            status: 'emerged',
            crop: null,
            creature: emergedCreature,
          }
        : plot
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return {
      ok: false,
      nextSave: save,
      persisted: false,
      warning: persistResult.warning,
      errorReason: 'persistence_failed',
    };
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

export interface AtomicHarvestOptions {
  allowInMemoryFallback?: boolean;
  nowIso?: string;
}

function generateUniqueCreatureInstanceId(
  existingOwned: OwnedCreatureRecord[],
  plotId: string
): string {
  const existing = new Set(existingOwned.map((o) => o.instanceId));
  let seq = existingOwned.length + 1;
  let candidate = `${plotId}-creature-${Date.now()}-${seq}`;
  while (existing.has(candidate)) {
    seq += 1;
    candidate = `${plotId}-creature-${Date.now()}-${seq}`;
  }
  return candidate;
}

/**
 * Atomic 9-step harvest & creature collection transaction:
 * 1. Verify plot exists and is ready for harvest/collection ('emerged' uncollected creature OR Stage 3 mature crop).
 * 2. Verify the crop and creature species from the data registries.
 * 3. Create 1 individual owned creature record with a unique instance ID.
 * 4. Record species discovery in the Codex if not yet unlocked & update counts.
 * 5. Increment lifetime successful collection count, unlock eligible crops, and grant one-time starter seeds.
 * 6. Award +10 Ranch Resource to ranchResourceBalance & inventory.ranchResource.
 * 7. Return 1 seed of the harvested crop to inventory.seeds.
 * 8. Reset the plot back to 'empty'.
 * 9. Commit and verify the save atomically (no partial writes or duplicate rewards).
 */
export function executeAtomicHarvestTransaction(
  save: ChimeraRanchSaveV7,
  plotId: string,
  options: AtomicHarvestOptions = {}
): AtomicHarvestResult {
  const fail = (
    errorReason: AtomicHarvestResult['errorReason'],
    warning: string | null = null
  ): AtomicHarvestResult => ({
    ok: false,
    nextSave: save,
    ownedCreature: null,
    returnedSeedCropId: null,
    returnedSeedAmount: 0,
    grantedStarterSeedCropIds: [],
    newlyUnlockedSpecies: false,
    newlyUnlockedCropIds: [],
    rewardAmount: 0,
    persisted: false,
    warning,
    errorReason,
  });

  const target = save.plots.find((plot) => plot.id === plotId);
  if (!target) {
    return fail('plot_not_found');
  }

  let resolvedSpeciesId: CreatureSpeciesId | null = null;
  let creatureDisplayName: string | null = null;

  if (
    target.status === 'emerged' &&
    target.creature !== null &&
    target.creature.collected === false
  ) {
    resolvedSpeciesId = normalizeCreatureSpeciesId(target.creature.creatureId);
    creatureDisplayName = target.creature.name;
  } else if (
    target.status === 'growing' &&
    target.crop !== null &&
    target.crop.stage === 3 &&
    isCropId(target.crop.cropId)
  ) {
    const matureCropDef = getCropDefinition(target.crop.cropId);
    resolvedSpeciesId = matureCropDef.creatureSpeciesId;
    const speciesDef = CREATURE_SPECIES_REGISTRY[resolvedSpeciesId];
    creatureDisplayName =
      resolvedSpeciesId === 'convergence_creature'
        ? FIRST_CREATURE_TEMP_NAME
        : speciesDef.name;
  } else {
    return fail('plot_not_ready');
  }

  if (!resolvedSpeciesId) {
    return fail('invalid_crop_or_creature');
  }

  const speciesDef = CREATURE_SPECIES_REGISTRY[resolvedSpeciesId];
  const cropDef = getCropDefinition(speciesDef.sourceCropId);
  if (cropDef.creatureSpeciesId !== speciesDef.id) {
    return fail('invalid_crop_or_creature');
  }

  const nowIso = options.nowIso ?? new Date().toISOString();
  const instanceId = generateUniqueCreatureInstanceId(save.ownedCreatures, plotId);
  const finalName = creatureDisplayName || speciesDef.name;

  const ownedCreature: OwnedCreatureRecord = {
    instanceId,
    speciesId: speciesDef.id,
    name: finalName,
    sourcePlotId: plotId,
    collectedAt: nowIso,
    assignedStationId: null,
  };

  const legacyRecord: CollectedCreatureRecord = {
    recordId: instanceId,
    creatureId: speciesDef.id,
    name: finalName,
    sourcePlotId: plotId,
    rewardAmount: COLLECTION_REWARD_AMOUNT,
    collectedAt: nowIso,
  };

  const prevCodexEntry = save.codex[speciesDef.id];
  const newlyUnlockedSpecies = !prevCodexEntry.unlocked;

  const nextLifetimeCollections = save.progression.lifetimeSuccessfulCollections + 1;
  const previousUnlockedSet = new Set(save.progression.unlockedCropIds);
  const nextUnlockedCropIds = computeUnlockedCropIds(nextLifetimeCollections);
  const newlyUnlockedCropIds = nextUnlockedCropIds.filter(
    (id) => !previousUnlockedSet.has(id)
  );

  // Renewable harvest seed return (+1) + one-time starter seed grant for newly unlocked crops
  const returnedSeedCropId = cropDef.id;
  const returnedSeedAmount = 1;
  const nextSeeds: Record<CropId, number> = {
    ...save.inventory.seeds,
    [returnedSeedCropId]: (save.inventory.seeds[returnedSeedCropId] ?? 0) + returnedSeedAmount,
  };

  const grantedStarterSet = new Set<CropId>(save.progression.starterSeedGrantedCropIds);
  const grantedStarterSeedCropIds: CropId[] = [];
  for (const unlockedId of nextUnlockedCropIds) {
    if (!grantedStarterSet.has(unlockedId)) {
      grantedStarterSet.add(unlockedId);
      nextSeeds[unlockedId] = (nextSeeds[unlockedId] ?? 0) + 1;
      grantedStarterSeedCropIds.push(unlockedId);
    }
  }

  const nextBalance = save.ranchResourceBalance + COLLECTION_REWARD_AMOUNT;

  const candidate: ChimeraRanchSaveV7 = {
    ...save,
    ranchResourceBalance: nextBalance,
    inventory: {
      ...save.inventory,
      seeds: nextSeeds,
      ranchResource: nextBalance,
    },
    collectedCreatures: [...save.collectedCreatures, legacyRecord],
    ownedCreatures: [...save.ownedCreatures, ownedCreature],
    codex: {
      ...save.codex,
      [speciesDef.id]: {
        ...prevCodexEntry,
        unlocked: true,
        timesCollected: prevCodexEntry.timesCollected + 1,
        firstCollectedAt: prevCodexEntry.firstCollectedAt ?? nowIso,
        lastCollectedAt: nowIso,
      },
    },
    progression: {
      lifetimeSuccessfulCollections: nextLifetimeCollections,
      unlockedCropIds: nextUnlockedCropIds,
      starterSeedGrantedCropIds: CROP_IDS.filter((id) => grantedStarterSet.has(id)),
    },
    plots: save.plots.map((plot) =>
      plot.id === plotId
        ? {
            ...plot,
            status: 'empty',
            crop: null,
            creature: null,
          }
        : plot
    ),
  };

  const persistResult = persistGameSaveSafe(candidate);
  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    ownedCreature,
    returnedSeedCropId,
    returnedSeedAmount,
    grantedStarterSeedCropIds,
    newlyUnlockedSpecies,
    newlyUnlockedCropIds,
    rewardAmount: COLLECTION_REWARD_AMOUNT,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

export interface CollectCreatureResult {
  nextSave: ChimeraRanchSaveV7;
  creatureName: string;
  rewardAmount: number;
  returnedSeedCropId: CropId;
  returnedSeedAmount: number;
  grantedStarterSeedCropIds: CropId[];
  persisted: boolean;
  warning: string | null;
}

/**
 * UI-facing collection entrypoint preserved for V1.0.0 compatibility & Stage 2 multi-crop harvesting.
 * Delegates to the atomic harvest transaction with in-memory private-browsing fallback.
 */
export function collectCreatureFromSave(
  save: ChimeraRanchSaveV7,
  plotId: string
): CollectCreatureResult | null {
  const result = executeAtomicHarvestTransaction(save, plotId, {
    allowInMemoryFallback: true,
  });
  if (!result.ok || !result.ownedCreature || !result.returnedSeedCropId) {
    return null;
  }

  return {
    nextSave: result.nextSave,
    creatureName: result.ownedCreature.name,
    rewardAmount: result.rewardAmount,
    returnedSeedCropId: result.returnedSeedCropId,
    returnedSeedAmount: result.returnedSeedAmount,
    grantedStarterSeedCropIds: result.grantedStarterSeedCropIds,
    persisted: result.persisted,
    warning: result.warning,
  };
}

export function assignOwnedCreatureToStation(
  save: ChimeraRanchSaveV7,
  creatureInstanceId: string,
  stationId: string
): PersistSaveResult | null {
  const trimmedStation = stationId.trim();
  if (!trimmedStation) return null;

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) return null;

  if (
    targetOwned.assignedStationId !== null ||
    save.stableAssignments.some((a) => a.creatureInstanceId === creatureInstanceId)
  ) {
    return null;
  }

  const existingAssignmentIds = new Set(
    save.stableAssignments.map((entry) => entry.assignmentId)
  );
  let seq = save.stableAssignments.length + 1;
  let assignmentId = `assign-${creatureInstanceId}-${Date.now()}-${save.saveSequence}-${seq}`;
  while (existingAssignmentIds.has(assignmentId)) {
    seq += 1;
    assignmentId = `assign-${creatureInstanceId}-${Date.now()}-${save.saveSequence}-${seq}`;
  }

  const assignment: StableAssignmentRecord = {
    assignmentId,
    creatureInstanceId,
    stationId: trimmedStation,
    assignedAt: new Date().toISOString(),
  };

  return persistGameSaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? { ...creature, assignedStationId: trimmedStation }
        : creature
    ),
    stableAssignments: [...save.stableAssignments, assignment],
  });
}

export function unassignOwnedCreatureFromStation(
  save: ChimeraRanchSaveV7,
  creatureInstanceId: string
): PersistSaveResult | null {
  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned || targetOwned.assignedStationId === null) {
    return null;
  }

  return persistGameSaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? { ...creature, assignedStationId: null }
        : creature
    ),
    stableAssignments: save.stableAssignments.filter(
      (assignment) => assignment.creatureInstanceId !== creatureInstanceId
    ),
  });
}

export function adjustSeedCountInSave(
  save: ChimeraRanchSaveV7,
  cropId: CropId,
  delta: number
): PersistSaveResult | null {
  if (!isCropId(cropId) || !Number.isInteger(delta)) {
    return null;
  }
  const current = save.inventory.seeds[cropId] ?? 0;
  const next = current + delta;
  if (next < 0) {
    return null;
  }
  return persistGameSaveSafe({
    ...save,
    inventory: {
      ...save.inventory,
      seeds: {
        ...save.inventory.seeds,
        [cropId]: next,
      },
    },
  });
}

export function adjustMaterialCountInSave(
  save: ChimeraRanchSaveV7,
  materialId: string,
  delta: number
): PersistSaveResult | null {
  const trimmed = materialId.trim();
  if (!trimmed || !Number.isInteger(delta)) {
    return null;
  }
  const current = save.inventory.materials[trimmed] ?? 0;
  const next = current + delta;
  if (next < 0) {
    return null;
  }
  const nextMaterials = { ...save.inventory.materials };
  if (next === 0) {
    delete nextMaterials[trimmed];
  } else {
    nextMaterials[trimmed] = next;
  }
  return persistGameSaveSafe({
    ...save,
    inventory: {
      ...save.inventory,
      materials: nextMaterials,
    },
  });
}

export function getNarrativeStatus(save: ChimeraRanchSaveV7): NarrativeStatus {
  const firstCreatureCollected =
    save.progression.lifetimeSuccessfulCollections > 0 ||
    save.collectedCreatures.length > 0 ||
    save.ownedCreatures.length > 0 ||
    save.codex.convergence_creature.timesCollected > 0;
  const marnieGuidanceCompleted = save.narrative.marnieGuidanceCompleted;
  const openingGuidancePending = !marnieGuidanceCompleted;
  const rheaContactCompleted =
    save.narrative.rheaContactCompleted && firstCreatureCollected;
  const rheaContactAvailable =
    marnieGuidanceCompleted && firstCreatureCollected && !rheaContactCompleted;
  const nextObjectiveDisplayed = rheaContactCompleted;

  let stage: NarrativeStage = 'opening_guidance_pending';
  if (nextObjectiveDisplayed) {
    stage = 'next_objective_active';
  } else if (rheaContactAvailable) {
    stage = 'rhea_contact_available';
  } else if (firstCreatureCollected) {
    stage = 'first_creature_collected';
  } else if (marnieGuidanceCompleted) {
    stage = 'marnie_guidance_completed';
  }

  return {
    openingGuidancePending,
    marnieGuidanceCompleted,
    firstCreatureCollected,
    rheaContactAvailable,
    rheaContactCompleted,
    nextObjectiveDisplayed,
    stage,
  };
}

export function completeMarnieGuidanceSafe(save: ChimeraRanchSaveV7): PersistSaveResult {
  if (save.narrative.marnieGuidanceCompleted) {
    return { ok: true, save, warning: null };
  }
  return persistGameSaveSafe({
    ...save,
    narrative: {
      ...save.narrative,
      marnieGuidanceCompleted: true,
    },
  });
}

export function completeMarnieGuidanceInSave(save: ChimeraRanchSaveV7): ChimeraRanchSaveV7 {
  return completeMarnieGuidanceSafe(save).save;
}

export function completeRheaContactSafe(
  save: ChimeraRanchSaveV7
): PersistSaveResult | null {
  const status = getNarrativeStatus(save);
  if (!status.firstCreatureCollected || !status.marnieGuidanceCompleted) {
    return null;
  }
  if (status.rheaContactCompleted) {
    return { ok: true, save, warning: null };
  }
  return persistGameSaveSafe({
    ...save,
    narrative: {
      marnieGuidanceCompleted: true,
      rheaContactCompleted: true,
    },
  });
}

export function completeRheaContactInSave(
  save: ChimeraRanchSaveV7
): ChimeraRanchSaveV7 | null {
  const result = completeRheaContactSafe(save);
  return result ? result.save : null;
}

function toSafeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

export function formatMaterialDisplayName(materialId: string): string {
  return materialId
    .trim()
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function getInventorySnapshot(save: ChimeraRanchSaveV7): InventorySnapshot {
  const unlockedSet = new Set(save.progression?.unlockedCropIds ?? ['convergence_sprout']);
  const starterGrantedSet = new Set(save.progression?.starterSeedGrantedCropIds ?? []);

  const seeds: InventorySeedEntry[] = CROP_IDS.map((cropId) => {
    const cropDef = getCropDefinition(cropId);
    const quantity = toSafeNonNegativeInt(save.inventory?.seeds?.[cropId]);
    return {
      cropId,
      name: cropDef.name,
      seedLabel: cropDef.seedLabel,
      quantity,
      unlocked: unlockedSet.has(cropId),
      unlockRequirementCollections: cropDef.unlockRequirementCollections,
      starterSeedGranted: starterGrantedSet.has(cropId),
      palettePrimary: cropDef.presentation.palettePrimary,
      paletteAccent: cropDef.presentation.paletteAccent,
    };
  });

  const totalSeedCount = seeds.reduce((sum, entry) => sum + entry.quantity, 0);

  const materials: InventoryMaterialEntry[] = Object.entries(save.inventory?.materials ?? {})
    .map(([materialId, rawQuantity]) => ({
      materialId: materialId.trim(),
      name: formatMaterialDisplayName(materialId),
      quantity: toSafeNonNegativeInt(rawQuantity),
    }))
    .filter((entry) => entry.materialId.length > 0 && entry.quantity > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  const totalMaterialCount = materials.reduce((sum, entry) => sum + entry.quantity, 0);

  const plotLabelMap = new Map<string, string>(
    (save.plots ?? []).map((plot) => [plot.id, plot.label])
  );
  const seenInstanceIds = new Set<string>();
  const creatures: InventoryCreatureEntry[] = [];

  for (const owned of save.ownedCreatures ?? []) {
    if (!owned || typeof owned.instanceId !== 'string' || !owned.instanceId.trim()) {
      continue;
    }
    if (seenInstanceIds.has(owned.instanceId)) {
      continue;
    }
    const canonicalSpeciesId = normalizeCreatureSpeciesId(owned.speciesId);
    if (!canonicalSpeciesId) {
      continue;
    }
    seenInstanceIds.add(owned.instanceId);
    const speciesDef = CREATURE_SPECIES_REGISTRY[canonicalSpeciesId];
    creatures.push({
      instanceId: owned.instanceId,
      speciesId: canonicalSpeciesId,
      name: owned.name?.trim() || speciesDef.name,
      speciesName: speciesDef.name,
      description: speciesDef.description,
      sourcePlotId: owned.sourcePlotId,
      sourcePlotLabel: plotLabelMap.get(owned.sourcePlotId) ?? owned.sourcePlotId,
      collectedAt: owned.collectedAt,
      assignedStationId: owned.assignedStationId ?? null,
    });
  }

  const authoritativeBalance = toSafeNonNegativeInt(save.ranchResourceBalance);
  const inventoryBalance = toSafeNonNegativeInt(save.inventory?.ranchResource);
  const isSynchronized =
    Number.isInteger(save.ranchResourceBalance) &&
    save.ranchResourceBalance >= 0 &&
    save.ranchResourceBalance === save.inventory?.ranchResource;

  return {
    seeds,
    totalSeedCount,
    materials,
    totalMaterialCount,
    creatures,
    totalOwnedCreatures: creatures.length,
    resources: {
      name: RANCH_RESOURCE_NAME,
      balance: isSynchronized ? authoritativeBalance : Math.max(0, Math.min(authoritativeBalance, inventoryBalance) || authoritativeBalance),
      isSynchronized,
    },
  };
}

export function formatStationDisplayName(stationId: string | null): string {
  if (!stationId || !stationId.trim()) {
    return 'Unassigned';
  }
  const trimmed = stationId.trim();
  if (trimmed === CANONICAL_STABLE_STATION_ID) {
    return CANONICAL_STABLE_STATION_LABEL;
  }
  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function getStableSnapshot(save: ChimeraRanchSaveV7): StableSnapshot {
  const inventorySnapshot = getInventorySnapshot(save);
  const creatures = inventorySnapshot.creatures;
  const assignedCreatures = creatures.filter(
    (creature) => creature.assignedStationId !== null
  );
  const unassignedCreatures = creatures.filter(
    (creature) => creature.assignedStationId === null
  );

  return {
    creatures,
    assignedCreatures,
    unassignedCreatures,
    totalOwnedCount: creatures.length,
    assignedCount: assignedCreatures.length,
    unassignedCount: unassignedCreatures.length,
    canonicalStationId: CANONICAL_STABLE_STATION_ID,
    canonicalStationLabel: CANONICAL_STABLE_STATION_LABEL,
    capacityLimit: null,
  };
}
