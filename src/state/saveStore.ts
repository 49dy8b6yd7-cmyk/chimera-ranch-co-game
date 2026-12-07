import type {
  ChimeraRanchSaveV2,
  CropGrowthStage,
  PlantedCrop,
  PlotStatus,
  RanchPlot,
} from '../types/ranch';

const SAVE_STORAGE_KEY_V2 = 'chimera_ranch_save_v2';
const LEGACY_SAVE_STORAGE_KEY_V1 = 'chimera_ranch_save_v1';

export const STARTER_CROP_NAME = 'Convergence Sprout';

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
  };
}

export function createDefaultSave(): ChimeraRanchSaveV2 {
  return {
    schemaVersion: 2,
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
    name: typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name : STARTER_CROP_NAME,
    stage: status === 'planted' ? 1 : stage < 2 ? 2 : stage,
  };
}

function normalizePlotStatus(rawStatus: unknown, hasCrop: boolean): PlotStatus {
  if (rawStatus === 'empty' || rawStatus === 'prepared' || rawStatus === 'planted' || rawStatus === 'growing') {
    return rawStatus;
  }
  return hasCrop ? 'planted' : 'empty';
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
    const status = normalizePlotStatus(saved.status, hasCropObject);
    const crop = normalizeCrop(saved.crop, status);

    return {
      ...template,
      status: crop ? (crop.stage === 1 ? 'planted' : 'growing') : status === 'prepared' ? 'prepared' : 'empty',
      crop,
    };
  });
}

function migrateLegacyV1(rawV1: Record<string, unknown>): ChimeraRanchSaveV2 {
  const plots = normalizePlots(rawV1.plots);
  const validIds = new Set(plots.map((p) => p.id));
  const selectedPlotId =
    typeof rawV1.selectedPlotId === 'string' && validIds.has(rawV1.selectedPlotId)
      ? rawV1.selectedPlotId
      : null;

  return {
    schemaVersion: 2,
    ranchName:
      typeof rawV1.ranchName === 'string' && rawV1.ranchName.trim()
        ? rawV1.ranchName
        : 'CHIMERA RANCH CO.',
    selectedPlotId,
    plots,
    audioEnabled: typeof rawV1.audioEnabled === 'boolean' ? rawV1.audioEnabled : true,
    updatedAt: new Date().toISOString(),
  };
}

function parseAndMigrateSave(rawJson: string): ChimeraRanchSaveV2 | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (candidate.schemaVersion === 2) {
      const plots = normalizePlots(candidate.plots);
      const validIds = new Set(plots.map((p) => p.id));
      const selectedPlotId =
        typeof candidate.selectedPlotId === 'string' && validIds.has(candidate.selectedPlotId)
          ? candidate.selectedPlotId
          : null;

      return {
        schemaVersion: 2,
        ranchName:
          typeof candidate.ranchName === 'string' && candidate.ranchName.trim()
            ? candidate.ranchName
            : 'CHIMERA RANCH CO.',
        selectedPlotId,
        plots,
        audioEnabled: typeof candidate.audioEnabled === 'boolean' ? candidate.audioEnabled : true,
        updatedAt:
          typeof candidate.updatedAt === 'string'
            ? candidate.updatedAt
            : new Date().toISOString(),
      };
    }

    if (candidate.schemaVersion === 1) {
      return migrateLegacyV1(candidate);
    }

    return null;
  } catch {
    return null;
  }
}

export function loadGameSave(): ChimeraRanchSaveV2 {
  try {
    const rawV2 = window.localStorage.getItem(SAVE_STORAGE_KEY_V2);
    if (rawV2) {
      const migrated = parseAndMigrateSave(rawV2);
      if (migrated) {
        return migrated;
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

export function persistGameSave(save: ChimeraRanchSaveV2): ChimeraRanchSaveV2 {
  const nextSave: ChimeraRanchSaveV2 = {
    ...save,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY_V2, JSON.stringify(nextSave));
  } catch {
    // Graceful no-op if storage is restricted
  }

  return nextSave;
}

export function resetGameSave(): ChimeraRanchSaveV2 {
  const fresh = createDefaultSave();
  return persistGameSave(fresh);
}
