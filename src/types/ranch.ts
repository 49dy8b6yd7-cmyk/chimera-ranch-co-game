export type PlotStatus = 'empty' | 'prepared' | 'planted' | 'growing';

export type CropId = 'convergence_sprout';

export type CropGrowthStage = 1 | 2 | 3;

export interface PlantedCrop {
  cropId: CropId;
  name: string;
  stage: CropGrowthStage;
}

export interface RanchPlot {
  id: string;
  code: string;
  label: string;
  col: number;
  row: number;
  status: PlotStatus;
  crop: PlantedCrop | null;
}

export interface ChimeraRanchSaveV2 {
  schemaVersion: 2;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  audioEnabled: boolean;
  updatedAt: string;
}

export type ChimeraRanchSave = ChimeraRanchSaveV2;
