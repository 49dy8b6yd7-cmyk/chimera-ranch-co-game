export type PlotStatus = 'empty' | 'prepared' | 'planted' | 'growing' | 'emerged';

export type CropId = 'convergence_sprout';

export type CropGrowthStage = 1 | 2 | 3;

export interface PlantedCrop {
  cropId: CropId;
  name: string;
  stage: CropGrowthStage;
}

export type CreatureId = 'unidentified_convergence_creature';

export interface EmergedCreature {
  creatureId: CreatureId;
  name: string;
  description: string;
  collected: false;
}

export interface CollectedCreatureRecord {
  recordId: string;
  creatureId: CreatureId;
  name: string;
  sourcePlotId: string;
  rewardAmount: number;
  collectedAt: string;
}

export interface CodexCreatureEntry {
  creatureId: CreatureId;
  name: string;
  description: string;
  unlocked: boolean;
  timesCollected: number;
  firstCollectedAt: string | null;
  lastCollectedAt: string | null;
}

export interface RanchPlot {
  id: string;
  code: string;
  label: string;
  col: number;
  row: number;
  status: PlotStatus;
  crop: PlantedCrop | null;
  creature: EmergedCreature | null;
}

export interface ChimeraRanchSaveV4 {
  schemaVersion: 4;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  ranchResourceBalance: number;
  collectedCreatures: CollectedCreatureRecord[];
  codex: Record<CreatureId, CodexCreatureEntry>;
  audioEnabled: boolean;
  updatedAt: string;
}

export type ChimeraRanchSave = ChimeraRanchSaveV4;
