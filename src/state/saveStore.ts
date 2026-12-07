import type {
  ChimeraRanchSaveV3,
  CropGrowthStage,
  EmergedCreature,
  PlantedCrop,
  PlotStatus,
  RanchPlot,
} from '../types/ranch';

/**
 * Local Save Schema History & Migration Strategy:
 * - v1 ('chimera_ranch_save_v1'): Milestone 1 plots (id, code, label, col, row), selectedPlotId, audioEnabled.
 * - v2 ('chimera_ranch_save_v2'): Milestone 2 adds plot.status ('empty' | 'prepared' | 'planted' | 'growing') and plot.crop.
 * - v3 ('chimera_ranch_save_v3'): Milestone 3 adds 'emerged' status and plot.creature (EmergedCreature | null).
 *
 * Loading checks v3 -> v2 -> v1 in order and upgrades older schemas in place without wiping player state.
 */
const SAVE_STORAGE_KEY_V3 = 'chimera_ranch_save_v3';
const LEGACY_SAVE_STORAGE_KEY_V2 = 'chimera_ranch_save_v2';
const LEGACY_SAVE_STORAGE_KEY_V1 = 'chimera_ranch_save_v1';

export const STARTER_CROP_NAME = 'Convergence Sprout';
export const FIRST_CREATURE_TEMP_NAME = 'Unidentified Convergence Creature';
export const FIRST_CREATURE_DESCRIPTION =
  'A gentle, sprout-crowned ranch creature that emerged from a mature Convergence Sprout.';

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

export function createDefaultSave(): ChimeraRanchSaveV3 {
  return {
    schemaVersion: 3,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOT_TEMPLATES.map(createEmptyPlot),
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

function buildMigratedV3(raw: Record<string, unknown>): ChimeraRanchSaveV3 {
  const plots = normalizePlots(raw.plots);
  const validIds = new Set(plots.map((p) => p.id));
  const selectedPlotId =
    typeof raw.selectedPlotId === 'string' && validIds.has(raw.selectedPlotId)
      ? raw.selectedPlotId
      : null;

  return {
    schemaVersion: 3,
    ranchName:
      typeof raw.ranchName === 'string' && raw.ranchName.trim()
        ? raw.ranchName
        : 'CHIMERA RANCH CO.',
    selectedPlotId,
    plots,
    audioEnabled: typeof raw.audioEnabled === 'boolean' ? raw.audioEnabled : true,
    updatedAt:
      typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function parseAndMigrateSave(rawJson: string): ChimeraRanchSaveV3 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.schemaVersion === 3 ||
      candidate.schemaVersion === 2 ||
      candidate.schemaVersion === 1
    ) {
      return buildMigratedV3(candidate);
    }

    return null;
  } catch {
    return null;
  }
}

export function loadGameSave(): ChimeraRanchSaveV3 {
  try {
    const rawV3 = window.localStorage.getItem(SAVE_STORAGE_KEY_V3);
    if (rawV3) {
      const loadedV3 = parseAndMigrateSave(rawV3);
      if (loadedV3) {
        return loadedV3;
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

export function persistGameSave(save: ChimeraRanchSaveV3): ChimeraRanchSaveV3 {
  const nextSave: ChimeraRanchSaveV3 = {
    ...save,
    schemaVersion: 3,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY_V3, JSON.stringify(nextSave));
  } catch {
    // Graceful no-op if storage is restricted
  }

  return nextSave;
}

export function resetGameSave(): ChimeraRanchSaveV3 {
  const fresh = createDefaultSave();
  return persistGameSave(fresh);
}
