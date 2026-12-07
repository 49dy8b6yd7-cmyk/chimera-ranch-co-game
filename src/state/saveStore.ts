import type {
  ChimeraRanchSaveV5,
  CodexCreatureEntry,
  CollectedCreatureRecord,
  CreatureId,
  CropGrowthStage,
  EmergedCreature,
  NarrativeProgress,
  NarrativeStage,
  NarrativeStatus,
  PersistSaveResult,
  PlantedCrop,
  PlotStatus,
  RanchPlot,
  SaveLoadReport,
} from '../types/ranch';

/**
 * Local Save Schema History & Migration Strategy:
 * - v1 ('chimera_ranch_save_v1'): Milestone 1 plots (id, code, label, col, row), selectedPlotId, audioEnabled.
 * - v2 ('chimera_ranch_save_v2'): Milestone 2 adds plot.status ('empty' | 'prepared' | 'planted' | 'growing') and plot.crop.
 * - v3 ('chimera_ranch_save_v3'): Milestone 3 adds 'emerged' status and plot.creature (EmergedCreature | null).
 * - v4 ('chimera_ranch_save_v4'): Milestone 4 adds ranchResourceBalance, collectedCreatures, codex; Milestone 6 adds narrative.
 * - v5 ('chimera_ranch_save_v5'): Milestone 7 adds monotonic saveSequence verification, pre-write validation,
 *   1-generation local backup ('chimera_ranch_save_backup_v5'), and damaged save preservation ('chimera_ranch_save_damaged_v5').
 */
export const SAVE_STORAGE_KEY_V5 = 'chimera_ranch_save_v5';
export const SAVE_BACKUP_KEY_V5 = 'chimera_ranch_save_backup_v5';
export const SAVE_DAMAGED_KEY_V5 = 'chimera_ranch_save_damaged_v5';

export const LEGACY_SAVE_STORAGE_KEY_V4 = 'chimera_ranch_save_v4';
export const LEGACY_SAVE_STORAGE_KEY_V3 = 'chimera_ranch_save_v3';
export const LEGACY_SAVE_STORAGE_KEY_V2 = 'chimera_ranch_save_v2';
export const LEGACY_SAVE_STORAGE_KEY_V1 = 'chimera_ranch_save_v1';

export const STARTER_CROP_NAME = 'Convergence Sprout';
export const FIRST_CREATURE_TEMP_NAME = 'Unidentified Convergence Creature';
export const FIRST_CREATURE_DESCRIPTION =
  'A gentle, sprout-crowned ranch creature that emerged from a mature Convergence Sprout.';

export const RANCH_RESOURCE_NAME = 'Ranch Resource';
export const COLLECTION_REWARD_AMOUNT = 10;

export const NEXT_OBJECTIVE_TITLE = 'Objective: Keep the Ranch Running';
export const NEXT_OBJECTIVE_DESCRIPTION =
  'Your first creature is recorded. Keep tending plots, collecting creatures, and building your ranch reserves.';

const INITIAL_PLOT_TEMPLATES: Array<Pick<RanchPlot, 'id' | 'code' | 'label' | 'col' | 'row'>> = [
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

export function createDefaultEmergedCreature(): EmergedCreature {
  return {
    creatureId: 'unidentified_convergence_creature',
    name: FIRST_CREATURE_TEMP_NAME,
    description: FIRST_CREATURE_DESCRIPTION,
    collected: false,
  };
}

export function createDefaultCodex(): Record<CreatureId, CodexCreatureEntry> {
  return {
    unidentified_convergence_creature: {
      creatureId: 'unidentified_convergence_creature',
      name: FIRST_CREATURE_TEMP_NAME,
      description: FIRST_CREATURE_DESCRIPTION,
      unlocked: false,
      timesCollected: 0,
      firstCollectedAt: null,
      lastCollectedAt: null,
    },
  };
}

export function createDefaultNarrative(): NarrativeProgress {
  return {
    marnieGuidanceCompleted: false,
    rheaContactCompleted: false,
  };
}

export function createDefaultSave(): ChimeraRanchSaveV5 {
  return {
    schemaVersion: 5,
    saveSequence: 1,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOT_TEMPLATES.map(createEmptyPlot),
    ranchResourceBalance: 0,
    collectedCreatures: [],
    codex: createDefaultCodex(),
    narrative: createDefaultNarrative(),
    audioEnabled: true,
    updatedAt: new Date().toISOString(),
  };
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
  const stage = normalizeGrowthStage(candidate.stage);
  return {
    cropId: 'convergence_sprout',
    name:
      typeof candidate.name === 'string' && candidate.name.trim()
        ? candidate.name
        : STARTER_CROP_NAME,
    stage: status === 'planted' ? 1 : stage < 2 ? 2 : stage,
  };
}

function normalizeCreature(rawCreature: unknown, status: PlotStatus): EmergedCreature | null {
  if (status !== 'emerged') {
    return null;
  }
  if (!rawCreature || typeof rawCreature !== 'object') {
    return createDefaultEmergedCreature();
  }
  const candidate = rawCreature as Partial<EmergedCreature>;
  return {
    creatureId: 'unidentified_convergence_creature',
    name:
      typeof candidate.name === 'string' && candidate.name.trim()
        ? candidate.name
        : FIRST_CREATURE_TEMP_NAME,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description
        : FIRST_CREATURE_DESCRIPTION,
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

    normalized.push({
      recordId: candidate.recordId,
      creatureId: 'unidentified_convergence_creature',
      name:
        typeof candidate.name === 'string' && candidate.name.trim()
          ? candidate.name
          : FIRST_CREATURE_TEMP_NAME,
      sourcePlotId:
        typeof candidate.sourcePlotId === 'string' ? candidate.sourcePlotId : 'plot-01',
      rewardAmount:
        typeof candidate.rewardAmount === 'number' &&
        Number.isFinite(candidate.rewardAmount) &&
        candidate.rewardAmount >= 0
          ? candidate.rewardAmount
          : COLLECTION_REWARD_AMOUNT,
      collectedAt:
        typeof candidate.collectedAt === 'string'
          ? candidate.collectedAt
          : new Date().toISOString(),
    });
  }

  return normalized;
}

function normalizeCodex(
  rawCodex: unknown,
  collectedRecords: CollectedCreatureRecord[]
): Record<CreatureId, CodexCreatureEntry> {
  const defaults = createDefaultCodex();
  const baseEntry = defaults.unidentified_convergence_creature;

  const rawEntry =
    rawCodex &&
    typeof rawCodex === 'object' &&
    (rawCodex as Record<string, unknown>).unidentified_convergence_creature &&
    typeof (rawCodex as Record<string, unknown>).unidentified_convergence_creature === 'object'
      ? ((rawCodex as Record<string, unknown>)
          .unidentified_convergence_creature as Partial<CodexCreatureEntry>)
      : null;

  const rawTimes =
    rawEntry &&
    typeof rawEntry.timesCollected === 'number' &&
    Number.isFinite(rawEntry.timesCollected) &&
    rawEntry.timesCollected >= 0
      ? Math.floor(rawEntry.timesCollected)
      : 0;

  const timesCollected = Math.max(rawTimes, collectedRecords.length);
  const unlocked = timesCollected > 0;

  return {
    unidentified_convergence_creature: {
      ...baseEntry,
      unlocked,
      timesCollected,
      firstCollectedAt: unlocked
        ? typeof rawEntry?.firstCollectedAt === 'string'
          ? rawEntry.firstCollectedAt
          : collectedRecords[0]?.collectedAt ?? null
        : null,
      lastCollectedAt: unlocked
        ? typeof rawEntry?.lastCollectedAt === 'string'
          ? rawEntry.lastCollectedAt
          : collectedRecords[collectedRecords.length - 1]?.collectedAt ?? null
        : null,
    },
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

function buildMigratedV5(raw: Record<string, unknown>): ChimeraRanchSaveV5 {
  const plots = normalizePlots(raw.plots);
  const validIds = new Set(plots.map((p) => p.id));
  const selectedPlotId =
    typeof raw.selectedPlotId === 'string' && validIds.has(raw.selectedPlotId)
      ? raw.selectedPlotId
      : null;

  const collectedCreatures = normalizeCollectedRecords(raw.collectedCreatures);
  const codex = normalizeCodex(raw.codex, collectedCreatures);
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

  const rawSeq = raw.saveSequence;
  const saveSequence =
    typeof rawSeq === 'number' && Number.isFinite(rawSeq) && rawSeq >= 1
      ? Math.floor(rawSeq)
      : 1;

  return {
    schemaVersion: 5,
    saveSequence,
    ranchName:
      typeof raw.ranchName === 'string' && raw.ranchName.trim()
        ? raw.ranchName
        : 'CHIMERA RANCH CO.',
    selectedPlotId,
    plots,
    ranchResourceBalance,
    collectedCreatures,
    codex,
    narrative,
    audioEnabled: typeof raw.audioEnabled === 'boolean' ? raw.audioEnabled : true,
    updatedAt:
      typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

/**
 * Strict structural validation run on v5 saves before persisting and during readback verification.
 */
export function validateSaveCandidate(candidate: unknown): candidate is ChimeraRanchSaveV5 {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }

  const save = candidate as Partial<ChimeraRanchSaveV5>;
  if (save.schemaVersion !== 5) return false;
  if (
    typeof save.saveSequence !== 'number' ||
    !Number.isFinite(save.saveSequence) ||
    save.saveSequence < 1
  ) {
    return false;
  }
  if (typeof save.ranchName !== 'string' || !save.ranchName.trim()) return false;
  if (typeof save.audioEnabled !== 'boolean') return false;
  if (typeof save.updatedAt !== 'string' || !save.updatedAt.trim()) return false;
  if (
    typeof save.ranchResourceBalance !== 'number' ||
    !Number.isFinite(save.ranchResourceBalance) ||
    save.ranchResourceBalance < 0
  ) {
    return false;
  }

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
        plot.crop.cropId !== 'convergence_sprout' ||
        (plot.crop.stage !== 1 && plot.crop.stage !== 2 && plot.crop.stage !== 3) ||
        plot.creature !== null
      ) {
        return false;
      }
    } else if (plot.status === 'emerged') {
      if (
        !plot.creature ||
        plot.creature.creatureId !== 'unidentified_convergence_creature' ||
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

  if (!Array.isArray(save.collectedCreatures)) {
    return false;
  }

  for (const record of save.collectedCreatures) {
    if (
      !record ||
      typeof record !== 'object' ||
      typeof record.recordId !== 'string' ||
      !record.recordId.trim() ||
      record.creatureId !== 'unidentified_convergence_creature' ||
      typeof record.name !== 'string' ||
      typeof record.sourcePlotId !== 'string' ||
      typeof record.rewardAmount !== 'number' ||
      !Number.isFinite(record.rewardAmount) ||
      record.rewardAmount < 0 ||
      typeof record.collectedAt !== 'string'
    ) {
      return false;
    }
  }

  const codexEntry = save.codex?.unidentified_convergence_creature;
  if (
    !codexEntry ||
    typeof codexEntry.unlocked !== 'boolean' ||
    typeof codexEntry.timesCollected !== 'number' ||
    !Number.isFinite(codexEntry.timesCollected) ||
    codexEntry.timesCollected < 0
  ) {
    return false;
  }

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

export function parseStrictV5Save(rawJson: string): ChimeraRanchSaveV5 | null {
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

export function parseAndMigrateSave(rawJson: string): ChimeraRanchSaveV5 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion === 5) {
      return validateSaveCandidate(candidate) ? candidate : null;
    }

    if (
      candidate.schemaVersion === 4 ||
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      if (candidate.schemaVersion !== 1 && !Array.isArray(candidate.plots)) {
        return null;
      }
      if (candidate.schemaVersion === 1 && !Array.isArray(candidate.plots)) {
        return null;
      }
      const migrated = buildMigratedV5(candidate);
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
  safeWriteStorage(storage, SAVE_DAMAGED_KEY_V5, rawDamaged);
}

/**
 * Validates, backs up the previous valid v5 primary save, writes the new v5 save,
 * and verifies readback parsing. Never discards valid data if validation or storage fails.
 */
export function persistGameSaveSafe(save: ChimeraRanchSaveV5): PersistSaveResult {
  const candidate: ChimeraRanchSaveV5 = {
    ...save,
    schemaVersion: 5,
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

  // Promote existing valid primary save into the 1-generation backup slot before replacing it.
  const previousPrimary = safeReadStorage(storage, SAVE_STORAGE_KEY_V5);
  if (previousPrimary.ok && previousPrimary.value !== null) {
    const validPrevious = parseStrictV5Save(previousPrimary.value);
    if (validPrevious) {
      safeWriteStorage(storage, SAVE_BACKUP_KEY_V5, previousPrimary.value);
    }
  }

  const wrotePrimary = safeWriteStorage(storage, SAVE_STORAGE_KEY_V5, serialized);
  if (!wrotePrimary) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'storage_write_failed',
      warning:
        'Could not write progress to device storage (storage may be full or restricted). Active session remains playable in memory.',
    };
  }

  const verifiedRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V5);
  if (!verifiedRead.ok || verifiedRead.value === null) {
    return {
      ok: false,
      save: candidate,
      errorReason: 'verification_failed',
      warning:
        'Saved data could not be verified after writing. Active session remains playable in memory.',
    };
  }

  const parsedBack = parseStrictV5Save(verifiedRead.value);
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

function findRecoverableBackup(storage: Storage): ChimeraRanchSaveV5 | null {
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V5);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV5Save(backupRead.value);
    if (parsedBackup) {
      return parsedBackup;
    }
  }

  // Also check legacy v4 if v5 primary became unreadable before backup existed
  const legacyV4Read = safeReadStorage(storage, LEGACY_SAVE_STORAGE_KEY_V4);
  if (legacyV4Read.ok && legacyV4Read.value !== null) {
    const parsedLegacy = parseAndMigrateSave(legacyV4Read.value);
    if (parsedLegacy) {
      return parsedLegacy;
    }
  }

  return null;
}

/**
 * Distinguishes fresh saves, valid loads, legacy migrations (v1-v4 -> v5),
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

  const primaryRead = safeReadStorage(storage, SAVE_STORAGE_KEY_V5);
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

  // 1. Primary v5 exists
  if (primaryRead.value !== null) {
    const parsedPrimary = parseStrictV5Save(primaryRead.value);
    if (parsedPrimary) {
      return {
        status: 'loaded',
        save: parsedPrimary,
        backupSave: null,
        warning: null,
        recoveryMessage: null,
      };
    }

    // Primary v5 exists but is malformed/unreadable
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

  // 2. Primary v5 is missing — check dedicated backup before assuming fresh player
  const backupRead = safeReadStorage(storage, SAVE_BACKUP_KEY_V5);
  if (backupRead.ok && backupRead.value !== null) {
    const parsedBackup = parseStrictV5Save(backupRead.value);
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

  // 3. Check legacy v4 -> v3 -> v2 -> v1 migrations
  const legacyKeys: Array<{ key: string; version: 4 | 3 | 2 | 1 }> = [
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

      // Legacy save existed but was malformed
      preserveDamagedSnapshot(storage, legacyRead.value);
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
  const damagedRead = safeReadStorage(storage, SAVE_DAMAGED_KEY_V5);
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

export function restoreBackupSave(backup: ChimeraRanchSaveV5): PersistSaveResult {
  const result = persistGameSaveSafe(backup);
  if (result.ok) {
    const storage = getLocalStorageSafe();
    if (storage) {
      safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V5);
    }
  }
  return result;
}

export function startNewGameAfterDamage(): PersistSaveResult {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V5);
    safeRemoveStorage(storage, SAVE_BACKUP_KEY_V5);
  }
  const fresh = createDefaultSave();
  return persistGameSaveSafe(fresh);
}

export function loadGameSave(): ChimeraRanchSaveV5 {
  return loadGameSaveWithReport().save;
}

export function persistGameSave(save: ChimeraRanchSaveV5): ChimeraRanchSaveV5 {
  return persistGameSaveSafe(save).save;
}

export function resetGameSaveSafe(): PersistSaveResult {
  const storage = getLocalStorageSafe();
  if (storage) {
    safeRemoveStorage(storage, SAVE_DAMAGED_KEY_V5);
  }
  const fresh = createDefaultSave();
  return persistGameSaveSafe(fresh);
}

export function resetGameSave(): ChimeraRanchSaveV5 {
  return resetGameSaveSafe().save;
}

export interface CollectCreatureResult {
  nextSave: ChimeraRanchSaveV5;
  creatureName: string;
  rewardAmount: number;
  persisted: boolean;
  warning: string | null;
}

/**
 * Atomically collects an emerged, uncollected creature from a plot:
 * - Resets the plot back to 'empty' so it cannot be collected twice.
 * - Awards COLLECTION_REWARD_AMOUNT exactly once.
 * - Appends a persistent CollectedCreatureRecord and updates Codex counts.
 */
export function collectCreatureFromSave(
  save: ChimeraRanchSaveV5,
  plotId: string
): CollectCreatureResult | null {
  const target = save.plots.find((plot) => plot.id === plotId);
  if (
    !target ||
    target.status !== 'emerged' ||
    !target.creature ||
    target.creature.collected !== false
  ) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const creature = target.creature;
  const currentEntry = save.codex[creature.creatureId];

  const record: CollectedCreatureRecord = {
    recordId: `${plotId}-${Date.now()}-${save.collectedCreatures.length + 1}`,
    creatureId: creature.creatureId,
    name: creature.name,
    sourcePlotId: plotId,
    rewardAmount: COLLECTION_REWARD_AMOUNT,
    collectedAt: nowIso,
  };

  const persistResult = persistGameSaveSafe({
    ...save,
    ranchResourceBalance: save.ranchResourceBalance + COLLECTION_REWARD_AMOUNT,
    collectedCreatures: [...save.collectedCreatures, record],
    codex: {
      ...save.codex,
      [creature.creatureId]: {
        ...currentEntry,
        unlocked: true,
        timesCollected: currentEntry.timesCollected + 1,
        firstCollectedAt: currentEntry.firstCollectedAt ?? nowIso,
        lastCollectedAt: nowIso,
      },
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
  });

  return {
    nextSave: persistResult.save,
    creatureName: creature.name,
    rewardAmount: COLLECTION_REWARD_AMOUNT,
    persisted: persistResult.ok,
    warning: persistResult.warning,
  };
}

export function getNarrativeStatus(save: ChimeraRanchSaveV5): NarrativeStatus {
  const firstCreatureCollected =
    save.collectedCreatures.length > 0 ||
    save.codex.unidentified_convergence_creature.timesCollected > 0;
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

export function completeMarnieGuidanceSafe(save: ChimeraRanchSaveV5): PersistSaveResult {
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

export function completeMarnieGuidanceInSave(save: ChimeraRanchSaveV5): ChimeraRanchSaveV5 {
  return completeMarnieGuidanceSafe(save).save;
}

export function completeRheaContactSafe(
  save: ChimeraRanchSaveV5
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
  save: ChimeraRanchSaveV5
): ChimeraRanchSaveV5 | null {
  const result = completeRheaContactSafe(save);
  return result ? result.save : null;
}
