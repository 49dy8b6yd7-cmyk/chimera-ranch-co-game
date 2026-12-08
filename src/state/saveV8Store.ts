import {
  CREATURE_SPECIES_IDS,
  CREATURE_SPECIES_REGISTRY,
  isCreatureSpeciesId,
  normalizeCreatureSpeciesId,
} from '../data/creatures';
import {
  CROP_IDS,
  computeUnlockedCropIds,
  getCropDefinition,
  isCropId,
} from '../data/crops';
import {
  MATERIAL_IDS,
  MATERIAL_REGISTRY,
  formatCanonicalMaterialName,
  isMaterialId,
} from '../data/materials';
import {
  WORK_STATION_IDS,
  WORK_STATION_REGISTRY,
  isWorkStationId,
  isWorkStationUnlockedAtCollections,
} from '../data/stations';
import type {
  AtomicHarvestResultV8,
  ChimeraRanchSaveV7,
  ChimeraRanchSaveV8,
  CollectedCreatureRecord,
  CreatureBondLevel,
  CreatureNicknameResult,
  CreatureSpeciesId,
  CreatureTendResult,
  CropGrowthStage,
  CropId,
  HarvestCareBatchMember,
  HarvestCareBatchState,
  InventoryCreatureEntryV8,
  InventoryMaterialEntry,
  InventorySeedEntry,
  InventorySnapshotV8,
  MaterialId,
  NarrativeStage,
  NarrativeStatus,
  OwnedCreatureRecordV8,
  PersistSaveResultV8,
  PlotMutationResultV8,
  ProductionYieldEntry,
  RanchPlot,
  SaveLoadReportV8,
  StableAssignmentRecordV8,
  StableSnapshotV8,
  StationAssignmentResult,
  WorkStationId,
  WorkStationStatusEntry,
} from '../types/ranch';
import {
  CANONICAL_STABLE_STATION_ID,
  COLLECTION_REWARD_AMOUNT,
  FIRST_CREATURE_TEMP_NAME,
  INITIAL_PLOT_TEMPLATES,
  LEGACY_SAVE_BACKUP_KEY_V5,
  LEGACY_SAVE_BACKUP_KEY_V6,
  LEGACY_SAVE_STORAGE_KEY_V1,
  LEGACY_SAVE_STORAGE_KEY_V2,
  LEGACY_SAVE_STORAGE_KEY_V3,
  LEGACY_SAVE_STORAGE_KEY_V4,
  LEGACY_SAVE_STORAGE_KEY_V5,
  LEGACY_SAVE_STORAGE_KEY_V6,
  NEXT_OBJECTIVE_DESCRIPTION,
  NEXT_OBJECTIVE_TITLE,
  RANCH_RESOURCE_NAME,
  SAVE_BACKUP_KEY_V7,
  SAVE_STORAGE_KEY_V7,
  STARTER_CROP_NAME,
  createDefaultCodex,
  createDefaultEmergedCreature,
  createDefaultInventory,
  createDefaultNarrative,
  createDefaultProgression,
  formatStationDisplayName,
  parseAndMigrateSave,
  validateSaveCandidate,
} from './saveStore';

export {
  COLLECTION_REWARD_AMOUNT,
  FIRST_CREATURE_TEMP_NAME,
  NEXT_OBJECTIVE_DESCRIPTION,
  NEXT_OBJECTIVE_TITLE,
  RANCH_RESOURCE_NAME,
  STARTER_CROP_NAME,
};

/**
 * Local Save Schema v8 Foundation (Post-v1.1.0 Phase 3 — M1):
 * - v8 ('chimera_ranch_save_v8'): Extends individual OwnedCreatureRecord with careCount,
 *   careReady, and workCycleCounter; transitions active station assignments from legacy
 *   'ranch_stable' to the four typed WorkStationId stations.
 * - Preserves v1 -> v2 -> v3 -> v4 -> v5 -> v6 -> v7 -> v8 migration chain without
 *   modifying or deleting original v7 (or v1-v6) storage keys.
 */
export const SAVE_STORAGE_KEY_V8 = 'chimera_ranch_save_v8';
export const SAVE_BACKUP_KEY_V8 = 'chimera_ranch_save_backup_v8';
export const SAVE_DAMAGED_KEY_V8 = 'chimera_ranch_save_damaged_v8';
export const CREATURE_NICKNAME_MAX_LENGTH = 24;

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    Number.isSafeInteger(value) &&
    value >= 1
  );
}

export function createEmptyCareBatchState(): HarvestCareBatchState {
  return {
    batchSequence: 0,
    activeBatchId: null,
    activeBatchMembers: [],
    collectedTokens: [],
    refreshed: false,
    nextBatchMembers: [],
    nextBatchCollectedTokens: [],
    plotActiveTokens: {},
    nextPlantSeq: 1,
  };
}

export function deriveInitialCareBatchFromPlots(
  plots: RanchPlot[]
): HarvestCareBatchState {
  const activeBatchMembers: HarvestCareBatchMember[] = [];
  const plotActiveTokens: Record<string, string> = {};
  let nextSeq = 1;

  for (const plot of plots) {
    if (
      plot.status === 'planted' ||
      plot.status === 'growing' ||
      plot.status === 'emerged'
    ) {
      const token = `crop-${nextSeq}`;
      nextSeq += 1;
      activeBatchMembers.push({ token, plotId: plot.id });
      plotActiveTokens[plot.id] = token;
    }
  }

  if (activeBatchMembers.length === 0) {
    return createEmptyCareBatchState();
  }

  return {
    batchSequence: 1,
    activeBatchId: 'batch-1',
    activeBatchMembers,
    collectedTokens: [],
    refreshed: false,
    nextBatchMembers: [],
    nextBatchCollectedTokens: [],
    plotActiveTokens,
    nextPlantSeq: nextSeq,
  };
}

function validateCareBatchMemberArray(
  raw: unknown,
  plotIds: Set<string>,
  seenTokens: Set<string>
): raw is HarvestCareBatchMember[] {
  if (!Array.isArray(raw)) return false;
  for (const member of raw) {
    if (
      !member ||
      typeof member !== 'object' ||
      Array.isArray(member) ||
      typeof (member as HarvestCareBatchMember).token !== 'string' ||
      !(member as HarvestCareBatchMember).token.trim() ||
      typeof (member as HarvestCareBatchMember).plotId !== 'string' ||
      !plotIds.has((member as HarvestCareBatchMember).plotId) ||
      seenTokens.has((member as HarvestCareBatchMember).token)
    ) {
      return false;
    }
    seenTokens.add((member as HarvestCareBatchMember).token);
  }
  return true;
}

export function validateCareBatchCandidate(
  candidate: unknown,
  plots: RanchPlot[],
  plotIds: Set<string>
): candidate is HarvestCareBatchState {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }

  const batch = candidate as Partial<HarvestCareBatchState>;
  if (!isNonNegativeInteger(batch.batchSequence)) return false;
  if (!isPositiveInteger(batch.nextPlantSeq)) return false;
  if (typeof batch.refreshed !== 'boolean') return false;
  if (
    batch.activeBatchId !== null &&
    (typeof batch.activeBatchId !== 'string' || !batch.activeBatchId.trim())
  ) {
    return false;
  }

  const seenTokens = new Set<string>();
  if (!validateCareBatchMemberArray(batch.activeBatchMembers, plotIds, seenTokens)) {
    return false;
  }
  const activeTokenSet = new Set(batch.activeBatchMembers.map((m) => m.token));

  if (!validateCareBatchMemberArray(batch.nextBatchMembers, plotIds, seenTokens)) {
    return false;
  }
  const nextTokenSet = new Set(batch.nextBatchMembers.map((m) => m.token));

  if (!Array.isArray(batch.collectedTokens)) return false;
  const seenCollected = new Set<string>();
  for (const token of batch.collectedTokens) {
    if (
      typeof token !== 'string' ||
      !activeTokenSet.has(token) ||
      seenCollected.has(token)
    ) {
      return false;
    }
    seenCollected.add(token);
  }

  if (!Array.isArray(batch.nextBatchCollectedTokens)) return false;
  const seenNextCollected = new Set<string>();
  for (const token of batch.nextBatchCollectedTokens) {
    if (
      typeof token !== 'string' ||
      !nextTokenSet.has(token) ||
      seenNextCollected.has(token)
    ) {
      return false;
    }
    seenNextCollected.add(token);
  }

  if (batch.activeBatchId === null) {
    if (
      batch.activeBatchMembers.length > 0 ||
      batch.collectedTokens.length > 0 ||
      batch.nextBatchMembers.length > 0 ||
      batch.nextBatchCollectedTokens.length > 0
    ) {
      return false;
    }
  } else if (batch.activeBatchMembers.length === 0) {
    return false;
  }

  if (
    !batch.plotActiveTokens ||
    typeof batch.plotActiveTokens !== 'object' ||
    Array.isArray(batch.plotActiveTokens)
  ) {
    return false;
  }

  const plotStatusMap = new Map(plots.map((p) => [p.id, p.status]));
  const seenPlotTokens = new Set<string>();
  for (const [plotId, token] of Object.entries(batch.plotActiveTokens)) {
    if (!plotIds.has(plotId) || typeof token !== 'string' || !token.trim()) {
      return false;
    }
    const status = plotStatusMap.get(plotId);
    if (status !== 'planted' && status !== 'growing' && status !== 'emerged') {
      return false;
    }
    if (seenPlotTokens.has(token)) {
      return false;
    }
    seenPlotTokens.add(token);
  }

  return true;
}

function normalizeCareBatchState(save: ChimeraRanchSaveV8): HarvestCareBatchState {
  const plotIds = new Set((save.plots ?? []).map((p) => p.id));
  if (
    save.careBatch !== undefined &&
    validateCareBatchCandidate(save.careBatch, save.plots ?? [], plotIds)
  ) {
    return cloneJsonValue(save.careBatch);
  }
  return deriveInitialCareBatchFromPlots(save.plots ?? []);
}

/**
 * Pure Bond Level derivation from careCount.
 * Bond Level is intentionally derived rather than persisted as a separate authoritative field.
 */
export function deriveBondLevelFromCareCount(careCount: number): CreatureBondLevel {
  const safeCare =
    typeof careCount === 'number' && Number.isFinite(careCount) && careCount >= 0
      ? Math.floor(careCount)
      : 0;
  if (safeCare >= 15) return 5;
  if (safeCare >= 9) return 4;
  if (safeCare >= 5) return 3;
  if (safeCare >= 2) return 2;
  return 1;
}

export function isNativeWorkStationAffinity(
  speciesId: CreatureSpeciesId,
  stationId: WorkStationId
): boolean {
  if (!isCreatureSpeciesId(speciesId) || !isWorkStationId(stationId)) {
    return false;
  }
  return CREATURE_SPECIES_REGISTRY[speciesId].stableAffinity === stationId;
}

export interface CreatureWorkYieldCalculation {
  stationId: WorkStationId;
  stationName: string;
  materialId: MaterialId;
  materialName: string;
  quantity: number;
  isNativeAffinity: boolean;
  bondLevel: CreatureBondLevel;
  alternatingBonusAwarded: boolean;
  nextNativeBonusCycleCounter: number;
}

export function calculateCreatureWorkYield(params: {
  speciesId: CreatureSpeciesId;
  stationId: WorkStationId;
  careCount: number;
  currentNativeBonusCycleCounter?: number;
}): CreatureWorkYieldCalculation {
  const station = WORK_STATION_REGISTRY[params.stationId];
  const material = MATERIAL_REGISTRY[station.materialId];
  const safeCareCount = toSafeNonNegativeIntV8(params.careCount);
  const bondLevel = deriveBondLevelFromCareCount(safeCareCount);
  const isNativeAffinity = isNativeWorkStationAffinity(params.speciesId, params.stationId);
  const safeNativeBonusCounter = toSafeNonNegativeIntV8(
    params.currentNativeBonusCycleCounter
  );

  let quantity = 1;
  let alternatingBonusAwarded = false;
  let nextNativeBonusCycleCounter = safeNativeBonusCounter;

  if (!isNativeAffinity) {
    quantity = 1;
  } else if (bondLevel === 1 || bondLevel === 2) {
    quantity = 2;
  } else if (bondLevel === 3 || bondLevel === 4) {
    nextNativeBonusCycleCounter = safeNativeBonusCounter + 1;
    alternatingBonusAwarded = nextNativeBonusCycleCounter % 2 === 0;
    quantity = alternatingBonusAwarded ? 3 : 2;
  } else {
    quantity = 3;
  }

  return {
    stationId: params.stationId,
    stationName: station.name,
    materialId: station.materialId,
    materialName: material.name,
    quantity,
    isNativeAffinity,
    bondLevel,
    alternatingBonusAwarded,
    nextNativeBonusCycleCounter,
  };
}

export interface CreatureStationYieldPreview {
  stationId: WorkStationId;
  stationName: string;
  materialId: MaterialId;
  materialName: string;
  isNativeAffinity: boolean;
  bondLevel: CreatureBondLevel;
  nextYieldQuantity: number;
  alternatingBonusNext: boolean;
  yieldRuleLabel: string;
}

export function getCreatureStationYieldPreview(
  creature: {
    speciesId: CreatureSpeciesId;
    careCount: number;
    nativeBonusCycleCounter?: number;
  },
  stationId: WorkStationId
): CreatureStationYieldPreview {
  const calc = calculateCreatureWorkYield({
    speciesId: creature.speciesId,
    stationId,
    careCount: creature.careCount,
    currentNativeBonusCycleCounter: creature.nativeBonusCycleCounter,
  });

  let yieldRuleLabel = '+1 / harvest (Off-affinity)';
  if (calc.isNativeAffinity) {
    if (calc.bondLevel <= 2) {
      yieldRuleLabel = '+2 / harvest (Native affinity)';
    } else if (calc.bondLevel <= 4) {
      yieldRuleLabel = `+2–3 / harvest (Next: +${calc.quantity})`;
    } else {
      yieldRuleLabel = '+3 / harvest (Native Lv5)';
    }
  }

  return {
    stationId: calc.stationId,
    stationName: calc.stationName,
    materialId: calc.materialId,
    materialName: calc.materialName,
    isNativeAffinity: calc.isNativeAffinity,
    bondLevel: calc.bondLevel,
    nextYieldQuantity: calc.quantity,
    alternatingBonusNext: calc.alternatingBonusAwarded,
    yieldRuleLabel,
  };
}

export function formatWorkStationDisplayName(stationId: string | null): string {
  if (!stationId || !stationId.trim()) {
    return 'Unassigned';
  }
  const trimmed = stationId.trim();
  if (isWorkStationId(trimmed)) {
    return WORK_STATION_REGISTRY[trimmed].name;
  }
  return formatStationDisplayName(trimmed);
}

export function formatMaterialDisplayNameV8(materialId: string): string {
  return formatCanonicalMaterialName(materialId);
}

export function createDefaultV8Save(): ChimeraRanchSaveV8 {
  return {
    schemaVersion: 8,
    saveSequence: 1,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOT_TEMPLATES.map((template) => ({
      ...template,
      status: 'empty',
      crop: null,
      creature: null,
    })),
    ranchResourceBalance: 0,
    inventory: createDefaultInventory(0),
    collectedCreatures: [],
    ownedCreatures: [],
    stableAssignments: [],
    codex: createDefaultCodex(),
    progression: createDefaultProgression(0, ['convergence_sprout']),
    narrative: createDefaultNarrative(),
    careBatch: createEmptyCareBatchState(),
    audioEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Strict structural & domain validation run on v8 saves before persisting and during readback verification.
 * Rejects legacy 'ranch_stable', duplicate active station assignments, duplicate creature assignments,
 * invalid care/work counters, and any negative/fractional inventory or balance invariants.
 */
export function validateV8SaveCandidate(
  candidate: unknown
): candidate is ChimeraRanchSaveV8 {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }

  const save = candidate as Partial<ChimeraRanchSaveV8>;
  if (save.schemaVersion !== 8) return false;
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

  // Validate individual owned creatures (v8 fields + strict WorkStationId)
  if (!Array.isArray(save.ownedCreatures)) {
    return false;
  }
  const ownedById = new Map<string, OwnedCreatureRecordV8>();
  const ownedCountBySpecies: Record<CreatureSpeciesId, number> = {
    convergence_creature: 0,
    mandrake_grunt: 0,
    domovoi_caretaker: 0,
    imp_sprout: 0,
  };
  const usedOwnedStations = new Set<WorkStationId>();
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
      !owned.collectedAt.trim() ||
      !isNonNegativeInteger(owned.careCount) ||
      typeof owned.careReady !== 'boolean' ||
      !isNonNegativeInteger(owned.workCycleCounter) ||
      (owned.nativeBonusCycleCounter !== undefined &&
        (!isNonNegativeInteger(owned.nativeBonusCycleCounter) ||
          owned.nativeBonusCycleCounter > owned.workCycleCounter))
    ) {
      return false;
    }

    if (owned.assignedStationId !== null) {
      if (
        !isWorkStationId(owned.assignedStationId) ||
        usedOwnedStations.has(owned.assignedStationId)
      ) {
        return false;
      }
      usedOwnedStations.add(owned.assignedStationId);
      assignedOwnedCount += 1;
    }

    ownedById.set(owned.instanceId, owned);
    ownedCountBySpecies[owned.speciesId] += 1;
  }

  // Validate stable assignments (1 worker per station, 1 station per creature, valid WorkStationId)
  if (!Array.isArray(save.stableAssignments)) {
    return false;
  }
  const seenAssignmentIds = new Set<string>();
  const assignedCreatureIds = new Set<string>();
  const assignedStationIds = new Set<WorkStationId>();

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
      !isWorkStationId(assignment.stationId) ||
      assignedStationIds.has(assignment.stationId) ||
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
    assignedStationIds.add(assignment.stationId);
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

  if (
    save.careBatch !== undefined &&
    !validateCareBatchCandidate(save.careBatch, save.plots, plotIds)
  ) {
    return false;
  }

  return true;
}

function cloneJsonValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Non-destructive, deterministic v7 -> v8 migration.
 * - Never mutates source v7Save.
 * - Preserves creatures, IDs, names, seeds, materials, resources, Codex, progression, and valid unrelated fields.
 * - Initializes careCount = 0, careReady = true, workCycleCounter = 0.
 * - Converts legacy 'ranch_stable' assignments deterministically by (collectedAt ascending, original array index ascending)
 *   into each creature's native-affinity WorkStationId, leaving overflow creatures cleanly unassigned.
 */
export function migrateV7ToV8(v7Save: ChimeraRanchSaveV7): ChimeraRanchSaveV8 | null {
  if (!validateSaveCandidate(v7Save)) {
    return null;
  }

  const clonedSource = cloneJsonValue(v7Save) as ChimeraRanchSaveV7 &
    Record<string, unknown>;

  const assignmentByCreatureId = new Map<
    string,
    { assignmentId: string; stationId: string; assignedAt: string }
  >();
  for (const assignment of clonedSource.stableAssignments) {
    assignmentByCreatureId.set(assignment.creatureInstanceId, assignment);
  }

  const assignedCandidates = clonedSource.ownedCreatures
    .map((creature, index) => ({ creature, index }))
    .filter(({ creature }) => creature.assignedStationId !== null);

  assignedCandidates.sort((a, b) => {
    const timeA = Date.parse(a.creature.collectedAt);
    const timeB = Date.parse(b.creature.collectedAt);
    const validA = Number.isFinite(timeA);
    const validB = Number.isFinite(timeB);
    if (validA && validB && timeA !== timeB) {
      return timeA - timeB;
    }
    if (validA !== validB) {
      return validA ? -1 : 1;
    }
    return a.index - b.index;
  });

  const occupiedStations = new Set<WorkStationId>();
  const resolvedStationByCreatureId = new Map<string, WorkStationId | null>();

  for (const { creature } of assignedCandidates) {
    const legacyStation = creature.assignedStationId;
    let targetStation: WorkStationId | null = null;

    if (legacyStation === CANONICAL_STABLE_STATION_ID) {
      targetStation = CREATURE_SPECIES_REGISTRY[creature.speciesId].stableAffinity;
    } else if (isWorkStationId(legacyStation)) {
      targetStation = legacyStation;
    }

    if (targetStation !== null && !occupiedStations.has(targetStation)) {
      occupiedStations.add(targetStation);
      resolvedStationByCreatureId.set(creature.instanceId, targetStation);
    } else {
      resolvedStationByCreatureId.set(creature.instanceId, null);
    }
  }

  const ownedCreaturesV8: OwnedCreatureRecordV8[] = clonedSource.ownedCreatures.map(
    (creature) => {
      const creatureExtra = creature as unknown as Record<string, unknown>;
      const assignedStationId =
        resolvedStationByCreatureId.get(creature.instanceId) ?? null;

      return {
        ...creatureExtra,
        instanceId: creature.instanceId,
        speciesId: creature.speciesId,
        name: creature.name,
        sourcePlotId: creature.sourcePlotId,
        collectedAt: creature.collectedAt,
        assignedStationId,
        careCount: 0,
        careReady: true,
        workCycleCounter: 0,
        nativeBonusCycleCounter: 0,
      };
    }
  );

  const stableAssignmentsV8: StableAssignmentRecordV8[] = [];
  for (const creature of ownedCreaturesV8) {
    if (creature.assignedStationId === null) {
      continue;
    }
    const legacyAssignment = assignmentByCreatureId.get(creature.instanceId);
    if (!legacyAssignment) {
      continue;
    }
    stableAssignmentsV8.push({
      assignmentId: legacyAssignment.assignmentId,
      creatureInstanceId: creature.instanceId,
      stationId: creature.assignedStationId,
      assignedAt: legacyAssignment.assignedAt,
    });
  }

  const migrated: ChimeraRanchSaveV8 = {
    ...clonedSource,
    schemaVersion: 8,
    saveSequence: clonedSource.saveSequence,
    ranchName: clonedSource.ranchName,
    selectedPlotId: clonedSource.selectedPlotId,
    plots: clonedSource.plots,
    ranchResourceBalance: clonedSource.ranchResourceBalance,
    inventory: clonedSource.inventory,
    collectedCreatures: clonedSource.collectedCreatures,
    ownedCreatures: ownedCreaturesV8,
    stableAssignments: stableAssignmentsV8,
    codex: clonedSource.codex,
    progression: clonedSource.progression,
    narrative: clonedSource.narrative,
    careBatch: deriveInitialCareBatchFromPlots(clonedSource.plots),
    audioEnabled: clonedSource.audioEnabled,
    updatedAt: clonedSource.updatedAt,
  };

  return validateV8SaveCandidate(migrated) ? migrated : null;
}

export function parseStrictV8Save(rawJson: string): ChimeraRanchSaveV8 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!validateV8SaveCandidate(parsed)) {
      return null;
    }
    if (parsed.careBatch === undefined) {
      return {
        ...parsed,
        careBatch: deriveInitialCareBatchFromPlots(parsed.plots),
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Parses a v8 save strictly, or migrates v7 -> v8 directly,
 * or chains v1..v6 -> v7 (via parseAndMigrateSave) -> v8.
 */
export function parseAndMigrateToV8Save(rawJson: string): ChimeraRanchSaveV8 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion === 8) {
      if (!validateV8SaveCandidate(candidate)) {
        return null;
      }
      return candidate.careBatch === undefined
        ? {
            ...candidate,
            careBatch: deriveInitialCareBatchFromPlots(candidate.plots),
          }
        : candidate;
    }

    if (candidate.schemaVersion === 7) {
      if (!validateSaveCandidate(candidate)) {
        return null;
      }
      return migrateV7ToV8(candidate);
    }

    if (
      candidate.schemaVersion === 6 ||
      candidate.schemaVersion === 5 ||
      candidate.schemaVersion === 4 ||
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      const migratedV7 = parseAndMigrateSave(rawJson);
      if (!migratedV7) {
        return null;
      }
      return migrateV7ToV8(migratedV7);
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

function preserveDamagedV8Snapshot(storage: Storage, rawDamaged: string): void {
  safeWriteStorage(storage, SAVE_DAMAGED_KEY_V8, rawDamaged);
}

/**
 * Validates, backs up the previous valid v8 primary save, writes the new v8 save,
 * and verifies readback parsing. Never overwrites v7 or earlier keys.
 */
export function persistV8SaveSafe(save: ChimeraRanchSaveV8): PersistSaveResultV8 {
  const candidate: ChimeraRanchSaveV8 = {
    ...save,
    careBatch: save.careBatch ?? deriveInitialCareBatchFromPlots(save.plots ?? []),
    schemaVersion: 8,
    saveSequence: Math.max(1, Math.floor((save.saveSequence || 0) + 1)),
    updatedAt: new Date().toISOString(),
  };

  if (!validateV8SaveCandidate(candidate)) {
    return {
      ok: false,
      save,
      errorReason: 'validation_failed',
      warning:
        'Changes could not be validated for saving. Previous saved data was left intact.',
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
      warning:
        'Changes could not be prepared for saving. Previous saved data was left intact.',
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

  const previousPrimary = safeReadStorage(storage, SAVE_STORAGE_KEY_V8);
  if (previousPrimary.ok && previousPrimary.value !== null) {
    const validPrevious = parseStrictV8Save(previousPrimary.value);
    if (validPrevious) {
      safeWriteStorage(storage, SAVE_BACKUP_KEY_V8, previousPrimary.value);
    }
  }

  const wrotePrimary = safeWriteStorage(storage, SAVE_STORAGE_KEY_V8, serialized);
  if (!wrotePrimary) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'storage_write_failed',
      warning:
        'Could not write progress to device storage (storage may be full or restricted). Active session remains playable in memory.',
    };
  }

  const verifiedRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V8);
  if (!verifiedRead.ok || verifiedRead.value === null) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'verification_failed',
      warning:
        'Saved data could not be verified after writing. Active session remains playable in memory.',
    };
  }

  const parsedBack = parseStrictV8Save(verifiedRead.value);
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

function findRecoverableV8Backup(storage: Storage): ChimeraRanchSaveV8 | null {
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V8);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV8Save(backupRead.value);
    if (parsedBackup) {
      return parsedBackup;
    }
  }

  const legacyKeysToRecover = [
    SAVE_STORAGE_KEY_V7,
    SAVE_BACKUP_KEY_V7,
    LEGACY_SAVE_STORAGE_KEY_V6,
    LEGACY_SAVE_BACKUP_KEY_V6,
    LEGACY_SAVE_STORAGE_KEY_V5,
    LEGACY_SAVE_BACKUP_KEY_V5,
    LEGACY_SAVE_STORAGE_KEY_V4,
  ];
  for (const key of legacyKeysToRecover) {
    const legacyRead = safeReadStorage(storage, key);
    if (legacyRead.ok && legacyRead.value !== null) {
      const migratedBackup = parseAndMigrateToV8Save(legacyRead.value);
      if (migratedBackup) {
        return migratedBackup;
      }
    }
  }

  return null;
}

/**
 * Distinguishes fresh v8 saves, valid v8 loads, legacy migrations (v7 & v1-v6 -> v7 -> v8),
 * damaged primary saves with valid backup recovery, unreadable saves with no backup,
 * and unavailable browser storage. Never overwrites or deletes v7/legacy keys.
 */
export function loadV8SaveWithReport(): SaveLoadReportV8 {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      status: 'storage_unavailable',
      save: createDefaultV8Save(),
      backupSave: null,
      warning:
        'Browser storage is unavailable. Progress will stay active during this session but may not persist after closing.',
      recoveryMessage: null,
    };
  }

  const primaryRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V8);
  if (!primaryRead.ok) {
    return {
      status: 'storage_unavailable',
      save: createDefaultV8Save(),
      backupSave: null,
      warning:
        'Could not read device storage. Progress will stay active in memory during this session.',
      recoveryMessage: null,
    };
  }

  // 1. Primary v8 exists
  if (primaryRead.value !== null) {
    const parsedPrimary = parseStrictV8Save(primaryRead.value);
    if (parsedPrimary) {
      return {
        status: 'loaded',
        save: parsedPrimary,
        backupSave: null,
        warning: null,
        recoveryMessage: null,
      };
    }

    preserveDamagedV8Snapshot(storage, primaryRead.value);
    const backup = findRecoverableV8Backup(storage);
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
      save: createDefaultV8Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your saved ranch progress could not be read, and no valid backup was found.',
    };
  }

  // 2. Primary v8 missing — check dedicated v8 backup before migrating v7..v1
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V8);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV8Save(backupRead.value);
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

    preserveDamagedV8Snapshot(storage, backupRead.value);
    const fallbackBackup = findRecoverableV8Backup(storage);
    if (fallbackBackup) {
      return {
        status: 'recoverable_from_backup',
        save: fallbackBackup,
        backupSave: fallbackBackup,
        warning: null,
        recoveryMessage:
          'Your backup v8 save could not be read, but an earlier recoverable save was found.',
      };
    }
    return {
      status: 'corrupted_no_backup',
      save: createDefaultV8Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your backup ranch save could not be read, and no primary save was found.',
    };
  }

  // 3. Migrate v7 -> v6 -> v5 -> v4 -> v3 -> v2 -> v1 cleanly without altering source keys
  const legacyKeys: Array<{
    key: string;
    version: 7 | 6 | 5 | 4 | 3 | 2 | 1;
    backupKey?: string;
  }> = [
    { key: SAVE_STORAGE_KEY_V7, version: 7, backupKey: SAVE_BACKUP_KEY_V7 },
    {
      key: LEGACY_SAVE_STORAGE_KEY_V6,
      version: 6,
      backupKey: LEGACY_SAVE_BACKUP_KEY_V6,
    },
    {
      key: LEGACY_SAVE_STORAGE_KEY_V5,
      version: 5,
      backupKey: LEGACY_SAVE_BACKUP_KEY_V5,
    },
    { key: LEGACY_SAVE_STORAGE_KEY_V4, version: 4 },
    { key: LEGACY_SAVE_STORAGE_KEY_V3, version: 3 },
    { key: LEGACY_SAVE_STORAGE_KEY_V2, version: 2 },
    { key: LEGACY_SAVE_STORAGE_KEY_V1, version: 1 },
  ];

  for (const legacy of legacyKeys) {
    const legacyRead = safeReadStorage(storage, legacy.key);
    if (legacyRead.ok && legacyRead.value !== null) {
      const migrated = parseAndMigrateToV8Save(legacyRead.value);
      if (migrated) {
        const persisted = persistV8SaveSafe(migrated);
        return {
          status: 'migrated',
          save: persisted.save,
          backupSave: null,
          warning: persisted.warning,
          recoveryMessage: null,
          migratedFromVersion: legacy.version,
        };
      }

      preserveDamagedV8Snapshot(storage, legacyRead.value);
      if (legacy.backupKey) {
        const legacyBackupRead = safeReadStorage(storage, legacy.backupKey);
        if (legacyBackupRead.ok && legacyBackupRead.value !== null) {
          const migratedBackup = parseAndMigrateToV8Save(legacyBackupRead.value);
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
        save: createDefaultV8Save(),
        backupSave: null,
        warning: null,
        recoveryMessage:
          'An earlier ranch save was found, but its data could not be read.',
      };
    }
  }

  // 4. Check previously preserved v8 damaged marker
  const damagedRead = safeReadStorage(storage, SAVE_DAMAGED_KEY_V8);
  if (damagedRead.ok && damagedRead.value !== null) {
    return {
      status: 'corrupted_no_backup',
      save: createDefaultV8Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Saved ranch progress could not be loaded previously and remains unreadable.',
    };
  }

  // 5. Genuine brand-new player
  const fresh = createDefaultV8Save();
  const persisted = persistV8SaveSafe(fresh);
  return {
    status: persisted.ok ? 'fresh' : 'storage_unavailable',
    save: persisted.save,
    backupSave: null,
    warning: persisted.warning,
    recoveryMessage: null,
  };
}

export function restoreV8BackupSave(backup: ChimeraRanchSaveV8): PersistSaveResultV8 {
  const result = persistV8SaveSafe(backup);
  if (result.ok) {
    const storage = getLocalStorageSafe();
    if (storage) {
      safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V8);
    }
  }
  return result;
}

export function startNewV8GameAfterDamage(): PersistSaveResultV8 {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V8);
    safeRemoveStorage(storage, SAVE_BACKUP_KEY_V8);
  }
  const fresh = createDefaultV8Save();
  return persistV8SaveSafe(fresh);
}

export function resetV8GameSaveSafe(): PersistSaveResultV8 {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V8);
  }
  const fresh = createDefaultV8Save();
  return persistV8SaveSafe(fresh);
}

export function loadV8GameSave(): ChimeraRanchSaveV8 {
  return loadV8SaveWithReport().save;
}

export function persistV8GameSave(save: ChimeraRanchSaveV8): ChimeraRanchSaveV8 {
  return persistV8SaveSafe(save).save;
}

export interface V8PlotActionOptions {
  allowInMemoryFallback?: boolean;
}

export function preparePlotInV8Save(
  save: ChimeraRanchSaveV8,
  plotId: string,
  options: V8PlotActionOptions = {}
): PlotMutationResultV8 {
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

  const persistResult = persistV8SaveSafe({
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

export function plantCropInV8Save(
  save: ChimeraRanchSaveV8,
  plotId: string,
  cropId: CropId,
  options: V8PlotActionOptions = {}
): PlotMutationResultV8 {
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
  const currentBatch = normalizeCareBatchState(save);
  const plantToken = `crop-${currentBatch.nextPlantSeq}`;
  const nextPlotActiveTokens: Record<string, string> = {
    ...currentBatch.plotActiveTokens,
    [plotId]: plantToken,
  };

  let nextCareBatch: HarvestCareBatchState;
  if (currentBatch.activeBatchId === null) {
    const nextBatchSeq = currentBatch.batchSequence + 1;
    nextCareBatch = {
      batchSequence: nextBatchSeq,
      activeBatchId: `batch-${nextBatchSeq}`,
      activeBatchMembers: [{ token: plantToken, plotId }],
      collectedTokens: [],
      refreshed: false,
      nextBatchMembers: [],
      nextBatchCollectedTokens: [],
      plotActiveTokens: nextPlotActiveTokens,
      nextPlantSeq: currentBatch.nextPlantSeq + 1,
    };
  } else if (currentBatch.collectedTokens.length === 0 && !currentBatch.refreshed) {
    nextCareBatch = {
      ...currentBatch,
      activeBatchMembers: [
        ...currentBatch.activeBatchMembers,
        { token: plantToken, plotId },
      ],
      plotActiveTokens: nextPlotActiveTokens,
      nextPlantSeq: currentBatch.nextPlantSeq + 1,
    };
  } else {
    nextCareBatch = {
      ...currentBatch,
      nextBatchMembers: [
        ...currentBatch.nextBatchMembers,
        { token: plantToken, plotId },
      ],
      plotActiveTokens: nextPlotActiveTokens,
      nextPlantSeq: currentBatch.nextPlantSeq + 1,
    };
  }

  const persistResult = persistV8SaveSafe({
    ...save,
    careBatch: nextCareBatch,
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

export function advancePlotGrowthInV8Save(
  save: ChimeraRanchSaveV8,
  plotId: string,
  options: V8PlotActionOptions = {}
): PlotMutationResultV8 {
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
  const persistResult = persistV8SaveSafe({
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

export function triggerPlotEmergenceInV8Save(
  save: ChimeraRanchSaveV8,
  plotId: string,
  options: V8PlotActionOptions = {}
): PlotMutationResultV8 {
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

  const persistResult = persistV8SaveSafe({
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

export interface AtomicHarvestOptionsV8 {
  allowInMemoryFallback?: boolean;
  nowIso?: string;
}

function generateUniqueCreatureInstanceIdV8(
  existingOwned: OwnedCreatureRecordV8[],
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
 * Atomic v8 harvest, creature collection, care-batch refresh, and station production transaction.
 * Creates an OwnedCreatureRecordV8 initialized with careCount=0, careReady=true, workCycleCounter=0,
 * nativeBonusCycleCounter=0, assignedStationId=null, and executes one deterministic production work cycle
 * for each currently assigned worker at an unlocked Work Station in the exact same atomic transaction.
 */
export function executeAtomicHarvestTransactionV8(
  save: ChimeraRanchSaveV8,
  plotId: string,
  options: AtomicHarvestOptionsV8 = {}
): AtomicHarvestResultV8 {
  const fail = (
    errorReason: AtomicHarvestResultV8['errorReason'],
    warning: string | null = null
  ): AtomicHarvestResultV8 => ({
    ok: false,
    nextSave: save,
    ownedCreature: null,
    returnedSeedCropId: null,
    returnedSeedAmount: 0,
    grantedStarterSeedCropIds: [],
    newlyUnlockedSpecies: false,
    newlyUnlockedCropIds: [],
    rewardAmount: 0,
    careBatchRefreshed: false,
    refreshedCreatureCount: 0,
    productionOutputs: [],
    totalMaterialsProduced: 0,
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
  const instanceId = generateUniqueCreatureInstanceIdV8(save.ownedCreatures, plotId);
  const finalName = creatureDisplayName || speciesDef.name;

  const ownedCreature: OwnedCreatureRecordV8 = {
    instanceId,
    speciesId: speciesDef.id,
    name: finalName,
    sourcePlotId: plotId,
    collectedAt: nowIso,
    assignedStationId: null,
    careCount: 0,
    careReady: true,
    workCycleCounter: 0,
    nativeBonusCycleCounter: 0,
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

  // Resolve Harvest-Batch care progression atomically
  const currentBatch = normalizeCareBatchState(save);
  const nextPlotActiveTokens = { ...currentBatch.plotActiveTokens };
  let harvestedToken = nextPlotActiveTokens[plotId];
  delete nextPlotActiveTokens[plotId];

  let nextCareBatch: HarvestCareBatchState = {
    ...currentBatch,
    plotActiveTokens: nextPlotActiveTokens,
  };

  if (!harvestedToken) {
    // Fallback if a save injected an active plot directly without planting via plantCropInV8Save
    const uncollectedMatch = currentBatch.activeBatchMembers.find(
      (m) => m.plotId === plotId && !currentBatch.collectedTokens.includes(m.token)
    );
    if (uncollectedMatch) {
      harvestedToken = uncollectedMatch.token;
    } else {
      const nextUncollected = currentBatch.nextBatchMembers.find(
        (m) =>
          m.plotId === plotId && !currentBatch.nextBatchCollectedTokens.includes(m.token)
      );
      if (nextUncollected) {
        harvestedToken = nextUncollected.token;
      } else {
        const syntheticToken = `crop-${nextCareBatch.nextPlantSeq}`;
        nextCareBatch.nextPlantSeq += 1;
        harvestedToken = syntheticToken;
        if (nextCareBatch.activeBatchId === null) {
          const nextSeq = nextCareBatch.batchSequence + 1;
          nextCareBatch.batchSequence = nextSeq;
          nextCareBatch.activeBatchId = `batch-${nextSeq}`;
          nextCareBatch.activeBatchMembers = [{ token: syntheticToken, plotId }];
          nextCareBatch.collectedTokens = [];
          nextCareBatch.refreshed = false;
        } else if (nextCareBatch.collectedTokens.length === 0 && !nextCareBatch.refreshed) {
          nextCareBatch.activeBatchMembers = [
            ...nextCareBatch.activeBatchMembers,
            { token: syntheticToken, plotId },
          ];
        } else {
          nextCareBatch.nextBatchMembers = [
            ...nextCareBatch.nextBatchMembers,
            { token: syntheticToken, plotId },
          ];
        }
      }
    }
  }

  let careBatchRefreshed = false;
  let refreshedCreatureCount = 0;
  const isActiveBatchMember = nextCareBatch.activeBatchMembers.some(
    (m) => m.token === harvestedToken
  );
  const isNextBatchMember = nextCareBatch.nextBatchMembers.some(
    (m) => m.token === harvestedToken
  );

  if (
    isActiveBatchMember &&
    !nextCareBatch.refreshed &&
    !nextCareBatch.collectedTokens.includes(harvestedToken)
  ) {
    const updatedCollected = [...nextCareBatch.collectedTokens, harvestedToken];
    if (
      updatedCollected.length >= nextCareBatch.activeBatchMembers.length &&
      nextCareBatch.activeBatchMembers.length > 0
    ) {
      careBatchRefreshed = true;
      refreshedCreatureCount = save.ownedCreatures.filter(
        (creature) => !creature.careReady
      ).length;

      const nextCollectedSet = new Set(nextCareBatch.nextBatchCollectedTokens);
      const remainingNext = nextCareBatch.nextBatchMembers.filter(
        (m) => !nextCollectedSet.has(m.token)
      );

      if (remainingNext.length > 0) {
        const nextSeq = nextCareBatch.batchSequence + 1;
        nextCareBatch = {
          batchSequence: nextSeq,
          activeBatchId: `batch-${nextSeq}`,
          activeBatchMembers: remainingNext,
          collectedTokens: [],
          refreshed: false,
          nextBatchMembers: [],
          nextBatchCollectedTokens: [],
          plotActiveTokens: nextPlotActiveTokens,
          nextPlantSeq: nextCareBatch.nextPlantSeq,
        };
      } else {
        nextCareBatch = {
          batchSequence: nextCareBatch.batchSequence,
          activeBatchId: null,
          activeBatchMembers: [],
          collectedTokens: [],
          refreshed: false,
          nextBatchMembers: [],
          nextBatchCollectedTokens: [],
          plotActiveTokens: nextPlotActiveTokens,
          nextPlantSeq: nextCareBatch.nextPlantSeq,
        };
      }
    } else {
      nextCareBatch = {
        ...nextCareBatch,
        collectedTokens: updatedCollected,
      };
    }
  } else if (
    isNextBatchMember &&
    !nextCareBatch.nextBatchCollectedTokens.includes(harvestedToken)
  ) {
    nextCareBatch = {
      ...nextCareBatch,
      nextBatchCollectedTokens: [
        ...nextCareBatch.nextBatchCollectedTokens,
        harvestedToken,
      ],
    };
  }

  // Resolve deterministic station production work cycles + M3 care refresh together
  const nextMaterials: Record<string, number> = {
    ...save.inventory.materials,
  };
  const productionOutputs: ProductionYieldEntry[] = [];
  const nextExistingCreatures: OwnedCreatureRecordV8[] = [];

  for (const creature of save.ownedCreatures) {
    const nextCareReady =
      careBatchRefreshed && !creature.careReady ? true : creature.careReady;

    if (
      creature.assignedStationId !== null &&
      isWorkStationId(creature.assignedStationId) &&
      isWorkStationUnlockedInSave(save, creature.assignedStationId)
    ) {
      const calc = calculateCreatureWorkYield({
        speciesId: creature.speciesId,
        stationId: creature.assignedStationId,
        careCount: toSafeNonNegativeIntV8(creature.careCount),
        currentNativeBonusCycleCounter: toSafeNonNegativeIntV8(
          creature.nativeBonusCycleCounter
        ),
      });

      const nextWorkCycleCounter =
        toSafeNonNegativeIntV8(creature.workCycleCounter) + 1;
      const prevMaterialQty = toSafeNonNegativeIntV8(
        nextMaterials[calc.materialId]
      );
      const nextMaterialQty = prevMaterialQty + calc.quantity;

      if (
        !Number.isSafeInteger(nextWorkCycleCounter) ||
        !Number.isSafeInteger(calc.nextNativeBonusCycleCounter) ||
        !Number.isSafeInteger(nextMaterialQty)
      ) {
        return fail(
          'persistence_failed',
          'Production inventory counter overflow prevented.'
        );
      }

      nextMaterials[calc.materialId] = nextMaterialQty;
      productionOutputs.push({
        creatureInstanceId: creature.instanceId,
        creatureName: creature.name,
        speciesId: creature.speciesId,
        stationId: calc.stationId,
        stationName: calc.stationName,
        materialId: calc.materialId,
        materialName: calc.materialName,
        quantity: calc.quantity,
        isNativeAffinity: calc.isNativeAffinity,
        bondLevel: calc.bondLevel,
        alternatingBonusAwarded: calc.alternatingBonusAwarded,
        workCycleNumber: nextWorkCycleCounter,
      });

      nextExistingCreatures.push({
        ...creature,
        careReady: nextCareReady,
        workCycleCounter: nextWorkCycleCounter,
        nativeBonusCycleCounter: calc.nextNativeBonusCycleCounter,
      });
    } else if (nextCareReady !== creature.careReady) {
      nextExistingCreatures.push({
        ...creature,
        careReady: nextCareReady,
      });
    } else {
      nextExistingCreatures.push(creature);
    }
  }

  const totalMaterialsProduced = productionOutputs.reduce(
    (sum, entry) => sum + entry.quantity,
    0
  );

  const candidate: ChimeraRanchSaveV8 = {
    ...save,
    ranchResourceBalance: nextBalance,
    inventory: {
      ...save.inventory,
      seeds: nextSeeds,
      materials: nextMaterials,
      ranchResource: nextBalance,
    },
    collectedCreatures: [...save.collectedCreatures, legacyRecord],
    ownedCreatures: [...nextExistingCreatures, ownedCreature],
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
    careBatch: nextCareBatch,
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

  const persistResult = persistV8SaveSafe(candidate);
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
    careBatchRefreshed,
    refreshedCreatureCount,
    productionOutputs,
    totalMaterialsProduced,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

export interface CollectCreatureResultV8 {
  nextSave: ChimeraRanchSaveV8;
  creatureName: string;
  rewardAmount: number;
  returnedSeedCropId: CropId;
  returnedSeedAmount: number;
  grantedStarterSeedCropIds: CropId[];
  careBatchRefreshed: boolean;
  refreshedCreatureCount: number;
  productionOutputs: ProductionYieldEntry[];
  totalMaterialsProduced: number;
  persisted: boolean;
  warning: string | null;
}

export function collectCreatureFromV8Save(
  save: ChimeraRanchSaveV8,
  plotId: string
): CollectCreatureResultV8 | null {
  const result = executeAtomicHarvestTransactionV8(save, plotId, {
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
    careBatchRefreshed: result.careBatchRefreshed,
    refreshedCreatureCount: result.refreshedCreatureCount,
    productionOutputs: result.productionOutputs,
    totalMaterialsProduced: result.totalMaterialsProduced,
    persisted: result.persisted,
    warning: result.warning,
  };
}

export function adjustSeedCountInV8Save(
  save: ChimeraRanchSaveV8,
  cropId: CropId,
  delta: number
): PersistSaveResultV8 | null {
  if (!isCropId(cropId) || !Number.isInteger(delta)) {
    return null;
  }
  const current = save.inventory.seeds[cropId] ?? 0;
  const next = current + delta;
  if (next < 0) {
    return null;
  }
  return persistV8SaveSafe({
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

export function adjustMaterialCountInV8Save(
  save: ChimeraRanchSaveV8,
  materialId: string,
  delta: number
): PersistSaveResultV8 | null {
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
  return persistV8SaveSafe({
    ...save,
    inventory: {
      ...save.inventory,
      materials: nextMaterials,
    },
  });
}

export function getNarrativeStatusV8(save: ChimeraRanchSaveV8): NarrativeStatus {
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

export function completeMarnieGuidanceV8Safe(
  save: ChimeraRanchSaveV8
): PersistSaveResultV8 {
  if (save.narrative.marnieGuidanceCompleted) {
    return { ok: true, save, warning: null };
  }
  return persistV8SaveSafe({
    ...save,
    narrative: {
      ...save.narrative,
      marnieGuidanceCompleted: true,
    },
  });
}

export function completeRheaContactV8Safe(
  save: ChimeraRanchSaveV8
): PersistSaveResultV8 | null {
  const status = getNarrativeStatusV8(save);
  if (!status.firstCreatureCollected || !status.marnieGuidanceCompleted) {
    return null;
  }
  if (status.rheaContactCompleted) {
    return { ok: true, save, warning: null };
  }
  return persistV8SaveSafe({
    ...save,
    narrative: {
      marnieGuidanceCompleted: true,
      rheaContactCompleted: true,
    },
  });
}

// =========================================================================
// WORK STATIONS: UNLOCKS, ASSIGNMENTS, SWITCHING, UNASSIGNMENT (PHASE 3 M2)
// =========================================================================

export interface StationAssignmentOptions {
  allowInMemoryFallback?: boolean;
  nowIso?: string;
}

export interface StationSwitchOptions extends StationAssignmentOptions {
  allowReplaceOccupied?: boolean;
}

export function isWorkStationUnlockedInSave(
  save: ChimeraRanchSaveV8,
  stationId: WorkStationId
): boolean {
  if (!isWorkStationId(stationId)) {
    return false;
  }
  return isWorkStationUnlockedAtCollections(
    stationId,
    save.progression.lifetimeSuccessfulCollections
  );
}

function generateUniqueStationAssignmentId(
  existingAssignments: StableAssignmentRecordV8[],
  creatureInstanceId: string,
  saveSequence: number
): string {
  const existingIds = new Set(existingAssignments.map((entry) => entry.assignmentId));
  let seq = existingAssignments.length + 1;
  let candidate = `assign-${creatureInstanceId}-${Date.now()}-${saveSequence}-${seq}`;
  while (existingIds.has(candidate)) {
    seq += 1;
    candidate = `assign-${creatureInstanceId}-${Date.now()}-${saveSequence}-${seq}`;
  }
  return candidate;
}

/**
 * Assigns an unassigned owned creature to an available, unlocked Work Station.
 * - Rejects invalid or locked stations.
 * - Rejects unowned creatures.
 * - Rejects already-assigned creatures (use switchCreatureWorkStation explicitly to relocate).
 * - Rejects already-occupied stations (never silently displaces an existing worker).
 * - Permits any owned species at any unlocked station regardless of native affinity.
 */
export function assignCreatureToWorkStation(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  stationId: WorkStationId,
  options: StationAssignmentOptions = {}
): StationAssignmentResult {
  const fail = (
    errorReason: StationAssignmentResult['errorReason'],
    warning: string | null = null
  ): StationAssignmentResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  if (!isWorkStationId(stationId)) {
    return fail('invalid_station');
  }
  if (!isWorkStationUnlockedInSave(save, stationId)) {
    return fail('station_locked');
  }

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }

  if (
    targetOwned.assignedStationId !== null ||
    save.stableAssignments.some((a) => a.creatureInstanceId === creatureInstanceId)
  ) {
    return fail('creature_already_assigned');
  }

  const stationOccupied =
    save.ownedCreatures.some((creature) => creature.assignedStationId === stationId) ||
    save.stableAssignments.some((assignment) => assignment.stationId === stationId);
  if (stationOccupied) {
    return fail('station_occupied');
  }

  const nowIso = options.nowIso ?? new Date().toISOString();
  const assignmentId = generateUniqueStationAssignmentId(
    save.stableAssignments,
    creatureInstanceId,
    save.saveSequence
  );

  const assignment: StableAssignmentRecordV8 = {
    assignmentId,
    creatureInstanceId,
    stationId,
    assignedAt: nowIso,
  };

  const persistResult = persistV8SaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? { ...creature, assignedStationId: stationId }
        : creature
    ),
    stableAssignments: [...save.stableAssignments, assignment],
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    assignedCreatureInstanceId: creatureInstanceId,
    targetStationId: stationId,
    previousStationId: null,
    displacedCreatureInstanceId: null,
  };
}

/**
 * Unassigns an owned creature from its active Work Station cleanly without altering
 * ownership, lifetime collections, Codex records, care counters, or station unlocks.
 */
export function unassignCreatureFromWorkStation(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  options: StationAssignmentOptions = {}
): StationAssignmentResult {
  const fail = (
    errorReason: StationAssignmentResult['errorReason'],
    warning: string | null = null
  ): StationAssignmentResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }
  if (targetOwned.assignedStationId === null) {
    return fail('creature_not_assigned');
  }

  const previousStationId = targetOwned.assignedStationId;

  const persistResult = persistV8SaveSafe({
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

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    assignedCreatureInstanceId: creatureInstanceId,
    previousStationId,
    displacedCreatureInstanceId: null,
  };
}

/**
 * Atomically switches or reassigns an owned creature to an unlocked target Work Station.
 * - Moves a creature from Station A -> Station B atomically in one save transaction.
 * - Rejects moving onto an occupied station unless options.allowReplaceOccupied === true,
 *   in which case the prior worker at targetStationId is cleanly unassigned in the exact same
 *   atomic transaction (and fully rolled back if persistence fails).
 */
export function switchCreatureWorkStation(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  targetStationId: WorkStationId,
  options: StationSwitchOptions = {}
): StationAssignmentResult {
  const fail = (
    errorReason: StationAssignmentResult['errorReason'],
    warning: string | null = null
  ): StationAssignmentResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  if (!isWorkStationId(targetStationId)) {
    return fail('invalid_station');
  }
  if (!isWorkStationUnlockedInSave(save, targetStationId)) {
    return fail('station_locked');
  }

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }

  const previousStationId = targetOwned.assignedStationId;
  if (previousStationId === targetStationId) {
    return fail('no_op_same_station');
  }

  const existingOccupant =
    save.ownedCreatures.find(
      (creature) =>
        creature.assignedStationId === targetStationId &&
        creature.instanceId !== creatureInstanceId
    ) ?? null;

  if (existingOccupant !== null && options.allowReplaceOccupied !== true) {
    return fail('station_occupied');
  }

  const displacedId = existingOccupant ? existingOccupant.instanceId : null;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const assignmentId = generateUniqueStationAssignmentId(
    save.stableAssignments,
    creatureInstanceId,
    save.saveSequence
  );

  const nextOwnedCreatures: OwnedCreatureRecordV8[] = save.ownedCreatures.map(
    (creature) => {
      if (creature.instanceId === creatureInstanceId) {
        return { ...creature, assignedStationId: targetStationId };
      }
      if (displacedId && creature.instanceId === displacedId) {
        return { ...creature, assignedStationId: null };
      }
      return creature;
    }
  );

  const filteredAssignments = save.stableAssignments.filter(
    (assignment) =>
      assignment.creatureInstanceId !== creatureInstanceId &&
      assignment.stationId !== targetStationId &&
      (!displacedId || assignment.creatureInstanceId !== displacedId)
  );

  const nextAssignments: StableAssignmentRecordV8[] = [
    ...filteredAssignments,
    {
      assignmentId,
      creatureInstanceId,
      stationId: targetStationId,
      assignedAt: nowIso,
    },
  ];

  const persistResult = persistV8SaveSafe({
    ...save,
    ownedCreatures: nextOwnedCreatures,
    stableAssignments: nextAssignments,
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    assignedCreatureInstanceId: creatureInstanceId,
    targetStationId,
    previousStationId,
    displacedCreatureInstanceId: displacedId,
  };
}

// =========================================================================
// V8 INVENTORY, WORK STATIONS, AND STABLE SNAPSHOTS
// =========================================================================

function toSafeNonNegativeIntV8(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

export function getInventorySnapshotV8(save: ChimeraRanchSaveV8): InventorySnapshotV8 {
  const unlockedSet = new Set(save.progression?.unlockedCropIds ?? ['convergence_sprout']);
  const starterGrantedSet = new Set(save.progression?.starterSeedGrantedCropIds ?? []);

  const seeds: InventorySeedEntry[] = CROP_IDS.map((cropId) => {
    const cropDef = getCropDefinition(cropId);
    const quantity = toSafeNonNegativeIntV8(save.inventory?.seeds?.[cropId]);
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

  const rawMaterials = save.inventory?.materials ?? {};
  const registeredMaterials: InventoryMaterialEntry[] = MATERIAL_IDS.map((materialId) => {
    const def = MATERIAL_REGISTRY[materialId];
    return {
      materialId,
      name: def.name,
      quantity: toSafeNonNegativeIntV8(rawMaterials[materialId]),
      iconKey: def.presentation.iconKey,
      palettePrimary: def.presentation.palettePrimary,
      paletteAccent: def.presentation.paletteAccent,
      sourceStationName: WORK_STATION_REGISTRY[def.sourceStationId].name,
      isRegisteredMaterial: true,
    };
  });

  const customMaterials: InventoryMaterialEntry[] = Object.entries(rawMaterials)
    .map(([materialId, rawQuantity]) => ({
      materialId: materialId.trim(),
      name: formatMaterialDisplayNameV8(materialId),
      quantity: toSafeNonNegativeIntV8(rawQuantity),
      isRegisteredMaterial: false,
    }))
    .filter(
      (entry) =>
        entry.materialId.length > 0 &&
        !isMaterialId(entry.materialId) &&
        entry.quantity > 0
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const materials: InventoryMaterialEntry[] = [
    ...registeredMaterials,
    ...customMaterials,
  ];

  const totalMaterialCount = materials.reduce((sum, entry) => sum + entry.quantity, 0);

  const plotLabelMap = new Map<string, string>(
    (save.plots ?? []).map((plot) => [plot.id, plot.label])
  );
  const seenInstanceIds = new Set<string>();
  const creatures: InventoryCreatureEntryV8[] = [];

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
    const assignedStationId = isWorkStationId(owned.assignedStationId)
      ? owned.assignedStationId
      : null;
    const nativeAffinity = speciesDef.stableAffinity;
    const nativeAffinityName = WORK_STATION_REGISTRY[nativeAffinity].name;

    creatures.push({
      instanceId: owned.instanceId,
      speciesId: canonicalSpeciesId,
      name: owned.name?.trim() || speciesDef.name,
      speciesName: speciesDef.name,
      description: speciesDef.description,
      sourcePlotId: owned.sourcePlotId,
      sourcePlotLabel: plotLabelMap.get(owned.sourcePlotId) ?? owned.sourcePlotId,
      collectedAt: owned.collectedAt,
      assignedStationId,
      nativeAffinity,
      nativeAffinityName,
      isAffinityMatch: assignedStationId !== null && assignedStationId === nativeAffinity,
      careCount: toSafeNonNegativeIntV8(owned.careCount),
      careReady: typeof owned.careReady === 'boolean' ? owned.careReady : true,
      bondLevel: deriveBondLevelFromCareCount(toSafeNonNegativeIntV8(owned.careCount)),
      workCycleCounter: toSafeNonNegativeIntV8(owned.workCycleCounter),
      nativeBonusCycleCounter: toSafeNonNegativeIntV8(owned.nativeBonusCycleCounter),
    });
  }

  const authoritativeBalance = toSafeNonNegativeIntV8(save.ranchResourceBalance);
  const inventoryBalance = toSafeNonNegativeIntV8(save.inventory?.ranchResource);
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
      balance: isSynchronized
        ? authoritativeBalance
        : Math.max(0, Math.min(authoritativeBalance, inventoryBalance) || authoritativeBalance),
      isSynchronized,
    },
  };
}

export function getWorkStationsSnapshot(
  save: ChimeraRanchSaveV8,
  creaturesOverride?: InventoryCreatureEntryV8[]
): WorkStationStatusEntry[] {
  const creatures = creaturesOverride ?? getInventorySnapshotV8(save).creatures;
  const currentCollections = toSafeNonNegativeIntV8(
    save.progression?.lifetimeSuccessfulCollections
  );

  const assignmentByStationId = new Map<WorkStationId, StableAssignmentRecordV8>();
  for (const assignment of save.stableAssignments ?? []) {
    if (isWorkStationId(assignment.stationId)) {
      assignmentByStationId.set(assignment.stationId, assignment);
    }
  }

  return WORK_STATION_IDS.map((stationId) => {
    const station = WORK_STATION_REGISTRY[stationId];
    const material = MATERIAL_REGISTRY[station.materialId];
    const unlocked = isWorkStationUnlockedAtCollections(stationId, currentCollections);
    const worker =
      creatures.find((creature) => creature.assignedStationId === stationId) ?? null;
    const assignment = assignmentByStationId.get(stationId) ?? null;

    return {
      stationId,
      name: station.name,
      description: station.description,
      materialId: station.materialId,
      materialName: material.name,
      nativeAffinity: station.nativeAffinity,
      unlockRequirementCollections: station.unlockRequirementCollections,
      currentCollections,
      unlocked,
      occupied: worker !== null,
      worker,
      assignment,
      isAffinityMatch: worker !== null && worker.nativeAffinity === station.nativeAffinity,
      palettePrimary: station.presentation.palettePrimary,
      paletteAccent: station.presentation.paletteAccent,
      iconKey: station.presentation.iconKey,
    };
  });
}

export function getStableSnapshotV8(save: ChimeraRanchSaveV8): StableSnapshotV8 {
  const inventorySnapshot = getInventorySnapshotV8(save);
  const creatures = inventorySnapshot.creatures;
  const stations = getWorkStationsSnapshot(save, creatures);
  const assignedCreatures = creatures.filter(
    (creature) => creature.assignedStationId !== null
  );
  const unassignedCreatures = creatures.filter(
    (creature) => creature.assignedStationId === null
  );
  const unlockedStationCount = stations.filter((station) => station.unlocked).length;

  return {
    stations,
    unlockedStationCount,
    totalStationCount: WORK_STATION_IDS.length,
    creatures,
    assignedCreatures,
    unassignedCreatures,
    totalOwnedCount: creatures.length,
    assignedCount: assignedCreatures.length,
    unassignedCount: unassignedCreatures.length,
    maxActiveStations: WORK_STATION_IDS.length,
    capacityLimit: null,
  };
}

// =========================================================================
// CREATURE CARE, BOND PROGRESSION, AND NICKNAMES (PHASE 3 M3)
// =========================================================================

export interface CreatureCareActionOptions {
  allowInMemoryFallback?: boolean;
}

/**
 * Tends an owned creature when careReady === true.
 * Increments careCount by 1, sets careReady = false, persists atomically (rolling back
 * on storage failure unless allowInMemoryFallback is enabled), and never touches
 * workCycleCounter, materials, Ranch Resource, seeds, crops, or station assignments.
 */
export function tendCreatureInV8Save(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  options: CreatureCareActionOptions = {}
): CreatureTendResult {
  const fail = (
    errorReason: CreatureTendResult['errorReason'],
    warning: string | null = null
  ): CreatureTendResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }
  if (targetOwned.careReady !== true) {
    return fail('care_not_ready');
  }

  const currentCare = toSafeNonNegativeIntV8(targetOwned.careCount);
  const nextCare = currentCare + 1;
  const previousBondLevel = deriveBondLevelFromCareCount(currentCare);
  const nextBondLevel = deriveBondLevelFromCareCount(nextCare);

  const persistResult = persistV8SaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? {
            ...creature,
            careCount: nextCare,
            careReady: false,
          }
        : creature
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    creatureInstanceId,
    careCount: nextCare,
    careReady: false,
    previousBondLevel,
    bondLevel: nextBondLevel,
  };
}

/**
 * Updates an owned creature's nickname on OwnedCreatureRecordV8.name.
 * Trims surrounding whitespace, enforces CREATURE_NICKNAME_MAX_LENGTH (24 chars),
 * rejects empty/whitespace-only/control-character strings safely, and preserves
 * speciesId, ownership, and assignedStationId.
 */
export function updateCreatureNicknameInV8Save(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  rawNickname: string,
  options: CreatureCareActionOptions = {}
): CreatureNicknameResult {
  const fail = (
    errorReason: CreatureNicknameResult['errorReason'],
    warning: string | null = null
  ): CreatureNicknameResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }

  if (typeof rawNickname !== 'string') {
    return fail('invalid_nickname');
  }

  // Reject ASCII control characters / non-printable control bytes
  for (let i = 0; i < rawNickname.length; i += 1) {
    const code = rawNickname.charCodeAt(i);
    if ((code >= 0 && code <= 31) || code === 127) {
      return fail('invalid_nickname');
    }
  }

  const trimmed = rawNickname.trim();
  if (trimmed.length === 0) {
    return fail('empty_nickname');
  }
  if (trimmed.length > CREATURE_NICKNAME_MAX_LENGTH) {
    return fail('nickname_too_long');
  }

  const previousName = targetOwned.name;
  const persistResult = persistV8SaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? {
            ...creature,
            name: trimmed,
          }
        : creature
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    creatureInstanceId,
    previousName,
    name: trimmed,
  };
}

/**
 * Resets an owned creature's nickname back to its canonical species name
 * while preserving speciesId, ownership, Bond/care, and station assignment.
 */
export function resetCreatureNicknameInV8Save(
  save: ChimeraRanchSaveV8,
  creatureInstanceId: string,
  options: CreatureCareActionOptions = {}
): CreatureNicknameResult {
  const fail = (
    errorReason: CreatureNicknameResult['errorReason'],
    warning: string | null = null
  ): CreatureNicknameResult => ({
    ok: false,
    nextSave: save,
    persisted: false,
    warning,
    errorReason,
  });

  const targetOwned = save.ownedCreatures.find(
    (creature) => creature.instanceId === creatureInstanceId
  );
  if (!targetOwned) {
    return fail('creature_not_found');
  }

  const canonicalSpeciesId = normalizeCreatureSpeciesId(targetOwned.speciesId);
  const defaultSpeciesName = canonicalSpeciesId
    ? CREATURE_SPECIES_REGISTRY[canonicalSpeciesId].name
    : CREATURE_SPECIES_REGISTRY.convergence_creature.name;

  const previousName = targetOwned.name;
  const persistResult = persistV8SaveSafe({
    ...save,
    ownedCreatures: save.ownedCreatures.map((creature) =>
      creature.instanceId === creatureInstanceId
        ? {
            ...creature,
            name: defaultSpeciesName,
          }
        : creature
    ),
  });

  if (!persistResult.ok && !options.allowInMemoryFallback) {
    return fail('persistence_failed', persistResult.warning);
  }

  return {
    ok: true,
    nextSave: persistResult.save,
    persisted: persistResult.ok,
    warning: persistResult.warning,
    creatureInstanceId,
    previousName,
    name: defaultSpeciesName,
  };
}

