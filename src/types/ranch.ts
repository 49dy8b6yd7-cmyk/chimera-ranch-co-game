export type PlotSoilState = 'tilled';

export interface RanchPlot {
  id: string;
  code: string;
  label: string;
  col: number;
  row: number;
  soilState: PlotSoilState;
  description: string;
}

export interface ChimeraRanchSaveV1 {
  schemaVersion: 1;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  audioEnabled: boolean;
  updatedAt: string;
}
