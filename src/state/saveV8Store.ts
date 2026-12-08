import {
  CREATURE_SPECIES_IDS,
  CREATURE_SPECIES_REGISTRY,
  isCreatureSpeciesId,
} from '../data/creatures';
import {
  CROP_IDS,
  computeUnlockedCropIds,
  isCropId,
} from '../data/crops';
import { formatCanonicalMaterialName } from '../data/materials';
import {
  WORK_STATION_REGISTRY,
  isWorkStationId,
} from '../data/stations';
import type {
  ChimeraRanchSaveV7,
  ChimeraRanchSaveV8,
  CreatureBondLevel,
  CreatureSpeciesId,
  CropId,
  OwnedCreatureRecordV8,
  PersistSaveResultV8,
  SaveLoadReportV8,
  StableAssignmentRecordV8,
  WorkStationId,
} from '../types/ranch';
import {
  CANONICAL_STABLE_STATION_ID,
  INITIAL_PLOT_TEMPLATES,
  LEGACY_SAVE_BACKUP_KEY_V5,
  LEGACY_SAVE_BACKUP_KEY_V6,
  LEGACY_SAVE_STORAGE_KEY_V1,
  LEGACY_SAVE_STORAGE_KEY_V2,
  LEGACY_SAVE_STORAGE_KEY_V3,
  LEGACY_SAVE_STORAGE_KEY_V4,
  LEGACY_SAVE_STORAGE_KEY_V5,
  LEGACY_SAVE_STORAGE_KEY_V6,
  SAVE_BACKUP_KEY_V7,
  SAVE_STORAGE_KEY_V7,
  createDefaultCodex,
  createDefaultInventory,
  createDefaultNarrative,
  createDefaultProgression,
  formatStationDisplayName,
  parseAndMigrateSave,
  validateSaveCandidate,
} from './saveStore';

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

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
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
      !isNonNegativeInteger(owned.workCycleCounter)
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
      return validateV8SaveCandidate(candidate) ? candidate : null;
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
