import type { ChimeraRanchSaveV1, RanchPlot } from '../types/ranch';

const SAVE_STORAGE_KEY = 'chimera_ranch_save_v1';

const INITIAL_PLOTS: RanchPlot[] = [
  {
    id: 'plot-01',
    code: '01',
    label: 'Plot 01',
    col: 0,
    row: 0,
    soilState: 'tilled',
    description: 'Cleared supernatural loam bed',
  },
  {
    id: 'plot-02',
    code: '02',
    label: 'Plot 02',
    col: 1,
    row: 0,
    soilState: 'tilled',
    description: 'Cleared supernatural loam bed',
  },
  {
    id: 'plot-03',
    code: '03',
    label: 'Plot 03',
    col: 0,
    row: 1,
    soilState: 'tilled',
    description: 'Cleared supernatural loam bed',
  },
  {
    id: 'plot-04',
    code: '04',
    label: 'Plot 04',
    col: 1,
    row: 1,
    soilState: 'tilled',
    description: 'Cleared supernatural loam bed',
  },
];

export function createDefaultSave(): ChimeraRanchSaveV1 {
  return {
    schemaVersion: 1,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: INITIAL_PLOTS.map((plot) => ({ ...plot })),
    audioEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

function isValidSaveShape(data: unknown): data is ChimeraRanchSaveV1 {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const candidate = data as Partial<ChimeraRanchSaveV1>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.ranchName === 'string' &&
    Array.isArray(candidate.plots) &&
    candidate.plots.length > 0 &&
    (candidate.selectedPlotId === null || typeof candidate.selectedPlotId === 'string') &&
    typeof candidate.audioEnabled === 'boolean'
  );
}

export function loadGameSave(): ChimeraRanchSaveV1 {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultSave();
      persistGameSave(fresh);
      return fresh;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isValidSaveShape(parsed)) {
      const fresh = createDefaultSave();
      persistGameSave(fresh);
      return fresh;
    }

    const validIds = new Set(parsed.plots.map((plot) => plot.id));
    const safeSelectedId =
      parsed.selectedPlotId && validIds.has(parsed.selectedPlotId)
        ? parsed.selectedPlotId
        : null;

    return {
      ...parsed,
      selectedPlotId: safeSelectedId,
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistGameSave(save: ChimeraRanchSaveV1): ChimeraRanchSaveV1 {
  const nextSave: ChimeraRanchSaveV1 = {
    ...save,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(nextSave));
  } catch {
    // Graceful no-op if storage is restricted in private browsing mode
  }

  return nextSave;
}

export function resetGameSave(): ChimeraRanchSaveV1 {
  const fresh = createDefaultSave();
  return persistGameSave(fresh);
}
