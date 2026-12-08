import {
  CREATURE_SPECIES_IDS,
  isCreatureSpeciesId,
} from '../data/creatures';
import {
  CROP_IDS,
  computeUnlockedCropIds,
  isCropId,
} from '../data/crops';
import {
  BUILDING_IDS,
  isBuildingId,
} from '../data/buildings';
import { isWorkStationId } from '../data/stations';
import type {
  BuildingId,
  ChimeraRanchSaveV8,
  ChimeraRanchSaveV9,
  CreatureSpeciesId,
  CropId,
  OwnedBuildingRecord,
  OwnedCreatureRecordV8,
  PersistSaveResultV9,
  RanchPlot,
  SaveLoadReportV9,
  WorkStationId,
} from '../types/ranch';
import {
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
  createDefaultInventory,
  createDefaultNarrative,
  createDefaultProgression,
} from './saveStore';
import {
  SAVE_BACKUP_KEY_V8,
  SAVE_STORAGE_KEY_V8,
  createEmptyCareBatchState,
  deriveInitialCareBatchFromPlots,
  migrateV7ToV8,
  parseAndMigrateToV8Save,
  validateCareBatchCandidate,
  validateV8SaveCandidate,
} from './saveV8Store';

export {
  COLLECTION_REWARD_AMOUNT,
  FIRST_CREATURE_TEMP_NAME,
  NEXT_OBJECTIVE_DESCRIPTION,
  NEXT_OBJECTIVE_TITLE,
  RANCH_RESOURCE_NAME,
  STARTER_CROP_NAME,
};

/**
 * Local Save Schema v9 Foundation (Phase 4 M1 — Buildings & Economy Foundation):
 * - v9 ('chimera_ranch_save_v9'): Adds persistent `buildings` ownership records and
 *   prepares plot templates to support 4 original plots when Garden Expansion is unbuilt
 *   or 6 plots (including plot-05 and plot-06) when Garden Expansion is built.
 * - Preserves complete v1 -> ... -> v7 -> v8 -> v9 migration chain without modifying
 *   or deleting earlier source keys or backups.
 */
export const SAVE_STORAGE_KEY_V9 = 'chimera_ranch_save_v9';
export const SAVE_BACKUP_KEY_V9 = 'chimera_ranch_save_backup_v9';
export const SAVE_DAMAGED_KEY_V9 = 'chimera_ranch_save_damaged_v9';

export type PlotTemplate = Pick<RanchPlot, 'id' | 'code' | 'label' | 'col' | 'row'>;

export const EXPANSION_PLOT_TEMPLATES: readonly PlotTemplate[] = [
  { id: 'plot-05', code: '05', label: 'Plot 05', col: 2, row: 0 },
  { id: 'plot-06', code: '06', label: 'Plot 06', col: 2, row: 1 },
];

export const ALL_PLOT_TEMPLATES_V9: readonly PlotTemplate[] = [
  ...INITIAL_PLOT_TEMPLATES,
  ...EXPANSION_PLOT_TEMPLATES,
];

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function cloneJsonValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function hasBuiltBuildingInRecords(
  buildings: readonly OwnedBuildingRecord[] | undefined,
  buildingId: BuildingId
): boolean {
  if (!Array.isArray(buildings)) {
    return false;
  }
  return buildings.some((record) => record.buildingId === buildingId);
}

export function hasBuiltBuilding(
  save: Pick<ChimeraRanchSaveV9, 'buildings'>,
  buildingId: BuildingId
): boolean {
  return hasBuiltBuildingInRecords(save.buildings, buildingId);
}

export function getOwnedBuildingIds(
  save: Pick<ChimeraRanchSaveV9, 'buildings'>
): BuildingId[] {
  const owned = new Set(save.buildings.map((record) => record.buildingId));
  return BUILDING_IDS.filter((id) => owned.has(id));
}

export function getExpectedPlotTemplatesForBuildings(
  buildings: readonly OwnedBuildingRecord[] | undefined
): readonly PlotTemplate[] {
  return hasBuiltBuildingInRecords(buildings, 'south_plot_expansion')
    ? ALL_PLOT_TEMPLATES_V9
    : INITIAL_PLOT_TEMPLATES;
}

export function createEmptyPlotFromTemplate(template: PlotTemplate): RanchPlot {
  return {
    ...template,
    status: 'empty',
    crop: null,
    creature: null,
  };
}

export function createDefaultV9Save(): ChimeraRanchSaveV9 {
  return {
    schemaVersion: 9,
    saveSequence: 1,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOT_TEMPLATES.map(createEmptyPlotFromTemplate),
    ranchResourceBalance: 0,
    inventory: createDefaultInventory(0),
    collectedCreatures: [],
    ownedCreatures: [],
    stableAssignments: [],
    buildings: [],
    codex: createDefaultCodex(),
    progression: createDefaultProgression(0, ['convergence_sprout']),
    narrative: createDefaultNarrative(),
    careBatch: createEmptyCareBatchState(),
    audioEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Strict structural & domain validation run on v9 saves before persisting and during readback verification.
 * Validates:
 * - Only the 4 approved BuildingId entries with non-empty builtAt timestamps and no duplicates.
 * - Plot IDs and exact plot counts matching Garden Expansion ownership (4 when unbuilt, 6 when built).
 * - All v8 creature, station assignment, inventory, Ranch Resource parity, care/work counter,
 *   Codex, progression, narrative, and careBatch invariants.
 */
export function validateV9SaveCandidate(
  candidate: unknown
): candidate is ChimeraRanchSaveV9 {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }

  const save = candidate as Partial<ChimeraRanchSaveV9>;
  if (save.schemaVersion !== 9) return false;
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

  // Validate buildings (only 4 approved IDs, no duplicates)
  if (!Array.isArray(save.buildings)) {
    return false;
  }
  const seenBuildingIds = new Set<BuildingId>();
  for (const record of save.buildings) {
    if (
      !record ||
      typeof record !== 'object' ||
      Array.isArray(record) ||
      !isBuildingId((record as Partial<OwnedBuildingRecord>).buildingId) ||
      typeof (record as Partial<OwnedBuildingRecord>).builtAt !== 'string' ||
      !(record as Partial<OwnedBuildingRecord>).builtAt!.trim()
    ) {
      return false;
    }
    const buildingId = (record as OwnedBuildingRecord).buildingId;
    if (seenBuildingIds.has(buildingId)) {
      return false;
    }
    seenBuildingIds.add(buildingId);
  }

  // Validate plots match building ownership (4 original plots or 6 with south_plot_expansion)
  const expectedTemplates = seenBuildingIds.has('south_plot_expansion')
    ? ALL_PLOT_TEMPLATES_V9
    : INITIAL_PLOT_TEMPLATES;

  if (!Array.isArray(save.plots) || save.plots.length !== expectedTemplates.length) {
    return false;
  }

  const plotIds = new Set<string>();
  for (const plot of save.plots) {
    if (!plot || typeof plot !== 'object' || typeof plot.id !== 'string' || !plot.id.trim()) {
      return false;
    }
    if (plotIds.has(plot.id)) {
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

  for (const template of expectedTemplates) {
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

  // Validate stable assignments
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

  // Validate progression counters, unlocked crops & starter seed claims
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

/**
 * Non-destructive, deterministic v8 -> v9 migration.
 * - Never mutates source v8Save.
 * - Preserves all 4 original plots, crops, creatures, nicknames, Care/Bond, Work Stations,
 *   work-cycle counters, careBatch, seeds, materials, Ranch Resource, Codex, progression,
 *   narrative, and any extra fields.
 * - Initializes `buildings: []` (no buildings constructed).
 */
export function migrateV8ToV9(v8Save: ChimeraRanchSaveV8): ChimeraRanchSaveV9 | null {
  if (!validateV8SaveCandidate(v8Save)) {
    return null;
  }

  const clonedSource = cloneJsonValue(v8Save) as ChimeraRanchSaveV8 &
    Record<string, unknown>;

  const migrated: ChimeraRanchSaveV9 = {
    ...clonedSource,
    schemaVersion: 9,
    saveSequence: clonedSource.saveSequence,
    ranchName: clonedSource.ranchName,
    selectedPlotId: clonedSource.selectedPlotId,
    plots: clonedSource.plots,
    ranchResourceBalance: clonedSource.ranchResourceBalance,
    inventory: clonedSource.inventory,
    collectedCreatures: clonedSource.collectedCreatures,
    ownedCreatures: clonedSource.ownedCreatures,
    stableAssignments: clonedSource.stableAssignments,
    buildings: [],
    codex: clonedSource.codex,
    progression: clonedSource.progression,
    narrative: clonedSource.narrative,
    careBatch:
      clonedSource.careBatch ?? deriveInitialCareBatchFromPlots(clonedSource.plots),
    audioEnabled: clonedSource.audioEnabled,
    updatedAt: clonedSource.updatedAt,
  };

  return validateV9SaveCandidate(migrated) ? migrated : null;
}

export function parseStrictV9Save(rawJson: string): ChimeraRanchSaveV9 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!validateV9SaveCandidate(parsed)) {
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
 * Parses a v9 save strictly, or migrates v8 -> v9 directly,
 * or chains v1..v7 -> v8 (via parseAndMigrateToV8Save / migrateV7ToV8) -> v9.
 */
export function parseAndMigrateToV9Save(rawJson: string): ChimeraRanchSaveV9 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion === 9) {
      if (!validateV9SaveCandidate(candidate)) {
        return null;
      }
      return candidate.careBatch === undefined
        ? {
            ...candidate,
            careBatch: deriveInitialCareBatchFromPlots(candidate.plots),
          }
        : candidate;
    }

    if (candidate.schemaVersion === 8) {
      if (!validateV8SaveCandidate(candidate)) {
        return null;
      }
      return migrateV8ToV9(candidate);
    }

    if (
      candidate.schemaVersion === 7 ||
      candidate.schemaVersion === 6 ||
      candidate.schemaVersion === 5 ||
      candidate.schemaVersion === 4 ||
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      const migratedV8 = parseAndMigrateToV8Save(rawJson);
      if (!migratedV8) {
        return null;
      }
      return migrateV8ToV9(migratedV8);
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

function preserveDamagedV9Snapshot(storage: Storage, rawDamaged: string): void {
  safeWriteStorage(storage, SAVE_DAMAGED_KEY_V9, rawDamaged);
}

/**
 * Validates, backs up the previous valid v9 primary save, writes the new v9 save,
 * and verifies readback parsing. Never overwrites v8 or earlier keys.
 */
export function persistV9SaveSafe(save: ChimeraRanchSaveV9): PersistSaveResultV9 {
  const candidate: ChimeraRanchSaveV9 = {
    ...save,
    careBatch: save.careBatch ?? deriveInitialCareBatchFromPlots(save.plots ?? []),
    schemaVersion: 9,
    saveSequence: Math.max(1, Math.floor((save.saveSequence || 0) + 1)),
    updatedAt: new Date().toISOString(),
  };

  if (!validateV9SaveCandidate(candidate)) {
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

  const previousPrimary = safeReadStorage(storage, SAVE_STORAGE_KEY_V9);
  if (previousPrimary.ok && previousPrimary.value !== null) {
    const validPrevious = parseStrictV9Save(previousPrimary.value);
    if (validPrevious) {
      safeWriteStorage(storage, SAVE_BACKUP_KEY_V9, previousPrimary.value);
    }
  }

  const wrotePrimary = safeWriteStorage(storage, SAVE_STORAGE_KEY_V9, serialized);
  if (!wrotePrimary) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'storage_write_failed',
      warning:
        'Could not write progress to device storage (storage may be full or restricted). Active session remains playable in memory.',
    };
  }

  const verifiedRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V9);
  if (!verifiedRead.ok || verifiedRead.value === null) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'verification_failed',
      warning:
        'Saved data could not be verified after writing. Active session remains playable in memory.',
    };
  }

  const parsedBack = parseStrictV9Save(verifiedRead.value);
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

function findRecoverableV9Backup(storage: Storage): ChimeraRanchSaveV9 | null {
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V9);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV9Save(backupRead.value);
    if (parsedBackup) {
      return parsedBackup;
    }
  }

  const legacyKeysToRecover = [
    SAVE_STORAGE_KEY_V8,
    SAVE_BACKUP_KEY_V8,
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
      const migratedBackup = parseAndMigrateToV9Save(legacyRead.value);
      if (migratedBackup) {
        return migratedBackup;
      }
    }
  }

  return null;
}

/**
 * Distinguishes fresh v9 saves, valid v9 loads, legacy migrations (v8 & v1-v7 -> v8 -> v9),
 * damaged primary saves with valid backup recovery, unreadable saves with no backup,
 * and unavailable browser storage. Never overwrites or deletes v1-v8 source keys or backups.
 */
export function loadV9SaveWithReport(): SaveLoadReportV9 {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      status: 'storage_unavailable',
      save: createDefaultV9Save(),
      backupSave: null,
      warning:
        'Browser storage is unavailable. Progress will stay active during this session but may not persist after closing.',
      recoveryMessage: null,
    };
  }

  const primaryRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V9);
  if (!primaryRead.ok) {
    return {
      status: 'storage_unavailable',
      save: createDefaultV9Save(),
      backupSave: null,
      warning:
        'Could not read device storage. Progress will stay active in memory during this session.',
      recoveryMessage: null,
    };
  }

  // 1. Primary v9 exists
  if (primaryRead.value !== null) {
    const parsedPrimary = parseStrictV9Save(primaryRead.value);
    if (parsedPrimary) {
      return {
        status: 'loaded',
        save: parsedPrimary,
        backupSave: null,
        warning: null,
        recoveryMessage: null,
      };
    }

    preserveDamagedV9Snapshot(storage, primaryRead.value);
    const backup = findRecoverableV9Backup(storage);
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
      save: createDefaultV9Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your saved ranch progress could not be read, and no valid backup was found.',
    };
  }

  // 2. Primary v9 missing — check dedicated v9 backup before migrating v8..v1
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V9);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV9Save(backupRead.value);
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

    preserveDamagedV9Snapshot(storage, backupRead.value);
    const fallbackBackup = findRecoverableV9Backup(storage);
    if (fallbackBackup) {
      return {
        status: 'recoverable_from_backup',
        save: fallbackBackup,
        backupSave: fallbackBackup,
        warning: null,
        recoveryMessage:
          'Your backup v9 save could not be read, but an earlier recoverable save was found.',
      };
    }
    return {
      status: 'corrupted_no_backup',
      save: createDefaultV9Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Your backup ranch save could not be read, and no primary save was found.',
    };
  }

  // 3. Migrate v8 -> v7 -> v6 -> v5 -> v4 -> v3 -> v2 -> v1 cleanly without altering source keys
  const legacyKeys: Array<{
    key: string;
    version: 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1;
    backupKey?: string;
  }> = [
    { key: SAVE_STORAGE_KEY_V8, version: 8, backupKey: SAVE_BACKUP_KEY_V8 },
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
      const migrated = parseAndMigrateToV9Save(legacyRead.value);
      if (migrated) {
        const persisted = persistV9SaveSafe(migrated);
        return {
          status: 'migrated',
          save: persisted.save,
          backupSave: null,
          warning: persisted.warning,
          recoveryMessage: null,
          migratedFromVersion: legacy.version,
        };
      }

      preserveDamagedV9Snapshot(storage, legacyRead.value);
      if (legacy.backupKey) {
        const legacyBackupRead = safeReadStorage(storage, legacy.backupKey);
        if (legacyBackupRead.ok && legacyBackupRead.value !== null) {
          const migratedBackup = parseAndMigrateToV9Save(legacyBackupRead.value);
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
        save: createDefaultV9Save(),
        backupSave: null,
        warning: null,
        recoveryMessage:
          'An earlier ranch save was found, but its data could not be read.',
      };
    }
  }

  // 4. Check previously preserved v9 damaged marker
  const damagedRead = safeReadStorage(storage, SAVE_DAMAGED_KEY_V9);
  if (damagedRead.ok && damagedRead.value !== null) {
    return {
      status: 'corrupted_no_backup',
      save: createDefaultV9Save(),
      backupSave: null,
      warning: null,
      recoveryMessage:
        'Saved ranch progress could not be loaded previously and remains unreadable.',
    };
  }

  // 5. Genuine brand-new player
  const fresh = createDefaultV9Save();
  const persisted = persistV9SaveSafe(fresh);
  return {
    status: persisted.ok ? 'fresh' : 'storage_unavailable',
    save: persisted.save,
    backupSave: null,
    warning: persisted.warning,
    recoveryMessage: null,
  };
}

export function restoreV9BackupSave(backup: ChimeraRanchSaveV9): PersistSaveResultV9 {
  const result = persistV9SaveSafe(backup);
  if (result.ok) {
    const storage = getLocalStorageSafe();
    if (storage) {
      safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V9);
    }
  }
  return result;
}

export function startNewV9GameAfterDamage(): PersistSaveResultV9 {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V9);
    safeRemoveStorage(storage, SAVE_BACKUP_KEY_V9);
  }
  const fresh = createDefaultV9Save();
  return persistV9SaveSafe(fresh);
}

export function resetV9GameSaveSafe(): PersistSaveResultV9 {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V9);
  }
  const fresh = createDefaultV9Save();
  return persistV9SaveSafe(fresh);
}

export function loadV9GameSave(): ChimeraRanchSaveV9 {
  return loadV9SaveWithReport().save;
}

export function persistV9GameSave(save: ChimeraRanchSaveV9): ChimeraRanchSaveV9 {
  return persistV9SaveSafe(save).save;
}

export { migrateV7ToV8 };
