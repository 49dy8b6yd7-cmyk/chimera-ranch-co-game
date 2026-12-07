import type {
  ChimeraRanchSaveV4,
  CodexCreatureEntry,
  CollectedCreatureRecord,
  CreatureId,
  CropGrowthStage,
  EmergedCreature,
  NarrativeProgress,
  NarrativeStage,
  NarrativeStatus,
  PlantedCrop,
  PlotStatus,
  RanchPlot,
} from '../types/ranch';

/**
 * Local Save Schema History & Migration Strategy:
 * - v1 ('chimera_ranch_save_v1'): Milestone 1 plots (id, code, label, col, row), selectedPlotId, audioEnabled.
 * - v2 ('chimera_ranch_save_v2'): Milestone 2 adds plot.status ('empty' | 'prepared' | 'planted' | 'growing') and plot.crop.
 * - v3 ('chimera_ranch_save_v3'): Milestone 3 adds 'emerged' status and plot.creature (EmergedCreature | null).
 * - v4 ('chimera_ranch_save_v4'): Milestone 4 adds ranchResourceBalance, collectedCreatures records, and persistent codex entries.
 *
 * Loading checks v4 -> v3 -> v2 -> v1 in order and upgrades older schemas safely without losing progress.
 */
const SAVE_STORAGE_KEY_V4 = 'chimera_ranch_save_v4';
const LEGACY_SAVE_STORAGE_KEY_V3 = 'chimera_ranch_save_v3';
const LEGACY_SAVE_STORAGE_KEY_V2 = 'chimera_ranch_save_v2';
const LEGACY_SAVE_STORAGE_KEY_V1 = 'chimera_ranch_save_v1';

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

export function createDefaultSave(): ChimeraRanchSaveV4 {
  return {
    schemaVersion: 4,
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

function buildMigratedV4(raw: Record<string, unknown>): ChimeraRanchSaveV4 {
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

  return {
    schemaVersion: 4,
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

export function parseAndMigrateSave(rawJson: string): ChimeraRanchSaveV4 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.schemaVersion === 4 ||
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      return buildMigratedV4(candidate);
    }

    return null;
  } catch {
    return null;
  }
}

export function loadGameSave(): ChimeraRanchSaveV4 {
  try {
    const rawV4 = window.localStorage.getItem(SAVE_STORAGE_KEY_V4);
    if (rawV4) {
      const loadedV4 = parseAndMigrateSave(rawV4);
      if (loadedV4) {
        return loadedV4;
      }
    }

    const rawV3 = window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY_V3);
    if (rawV3) {
      const migratedFromV3 = parseAndMigrateSave(rawV3);
      if (migratedFromV3) {
        return persistGameSave(migratedFromV3);
      }
    }

    const rawV2 = window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY_V2);
    if (rawV2) {
      const migratedFromV2 = parseAndMigrateSave(rawV2);
      if (migratedFromV2) {
        return persistGameSave(migratedFromV2);
      }
    }

    const rawV1 = window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY_V1);
    if (rawV1) {
      const migratedFromV1 = parseAndMigrateSave(rawV1);
      if (migratedFromV1) {
        return persistGameSave(migratedFromV1);
      }
    }

    const fresh = createDefaultSave();
    return persistGameSave(fresh);
  } catch {
    return createDefaultSave();
  }
}

export function persistGameSave(save: ChimeraRanchSaveV4): ChimeraRanchSaveV4 {
  const nextSave: ChimeraRanchSaveV4 = {
    ...save,
    schemaVersion: 4,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY_V4, JSON.stringify(nextSave));
  } catch {
    // Graceful no-op if storage is restricted
  }

  return nextSave;
}

export function resetGameSave(): ChimeraRanchSaveV4 {
  const fresh = createDefaultSave();
  return persistGameSave(fresh);
}

export interface CollectCreatureResult {
  nextSave: ChimeraRanchSaveV4;
  creatureName: string;
  rewardAmount: number;
}

/**
 * Atomically collects an emerged, uncollected creature from a plot:
 * - Resets the plot back to 'empty' so it cannot be collected twice.
 * - Awards COLLECTION_REWARD_AMOUNT exactly once.
 * - Appends a persistent CollectedCreatureRecord and updates Codex counts.
 */
export function collectCreatureFromSave(
  save: ChimeraRanchSaveV4,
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

  const nextSave = persistGameSave({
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
    nextSave,
    creatureName: creature.name,
    rewardAmount: COLLECTION_REWARD_AMOUNT,
  };
}

export function getNarrativeStatus(save: ChimeraRanchSaveV4): NarrativeStatus {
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

export function completeMarnieGuidanceInSave(save: ChimeraRanchSaveV4): ChimeraRanchSaveV4 {
  if (save.narrative.marnieGuidanceCompleted) {
    return save;
  }
  return persistGameSave({
    ...save,
    narrative: {
      ...save.narrative,
      marnieGuidanceCompleted: true,
    },
  });
}

export function completeRheaContactInSave(
  save: ChimeraRanchSaveV4
): ChimeraRanchSaveV4 | null {
  const status = getNarrativeStatus(save);
  if (!status.firstCreatureCollected || !status.marnieGuidanceCompleted) {
    return null;
  }
  if (status.rheaContactCompleted) {
    return save;
  }
  return persistGameSave({
    ...save,
    narrative: {
      marnieGuidanceCompleted: true,
      rheaContactCompleted: true,
    },
  });
}
