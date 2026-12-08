export type PlotStatus = 'empty' | 'prepared' | 'planted' | 'growing' | 'emerged';

export type CropId =
  | 'convergence_sprout'
  | 'mandrake_root'
  | 'hearthgrain'
  | 'cinderbud';

export type CropGrowthStage = 1 | 2 | 3;

export interface CropStageMetadata {
  stage: CropGrowthStage;
  label: string;
  presentationKey: string;
}

export type CreatureSpeciesId =
  | 'convergence_creature'
  | 'mandrake_grunt'
  | 'domovoi_caretaker'
  | 'imp_sprout';

export type LegacyCreatureId = 'unidentified_convergence_creature';

export type CreatureId = CreatureSpeciesId | LegacyCreatureId;

export interface CropDefinition {
  id: CropId;
  name: string;
  creatureSpeciesId: CreatureSpeciesId;
  unlockRequirementCollections: number;
  stages: readonly [CropStageMetadata, CropStageMetadata, CropStageMetadata];
  description: string;
  seedLabel: string;
  presentation: {
    palettePrimary: string;
    paletteAccent: string;
    visualVariant: string;
  };
}

export type WorkStationId =
  | 'convergence_anchor'
  | 'earthwork'
  | 'hearthkeeping'
  | 'embercraft';

export type LegacyStableStationId = 'ranch_stable';

export type MaterialId =
  | 'aether_dust'
  | 'rich_loam'
  | 'woven_charm'
  | 'ember_spark';

export type CreatureBondLevel = 1 | 2 | 3 | 4 | 5;

export interface WorkStationDefinition {
  id: WorkStationId;
  name: string;
  nativeAffinity: WorkStationId;
  materialId: MaterialId;
  unlockRequirementCollections: number;
  description: string;
  presentation: {
    palettePrimary: string;
    paletteAccent: string;
    iconKey: string;
  };
}

export interface MaterialDefinition {
  id: MaterialId;
  name: string;
  description: string;
  sourceStationId: WorkStationId;
  presentation: {
    palettePrimary: string;
    paletteAccent: string;
    iconKey: string;
  };
}

export interface CreatureSpeciesDefinition {
  id: CreatureSpeciesId;
  name: string;
  legacyIds: readonly LegacyCreatureId[];
  sourceCropId: CropId;
  description: string;
  stableAffinity: WorkStationId;
  presentation: {
    palettePrimary: string;
    paletteAccent: string;
    visualVariant: string;
  };
}

export interface PlantedCrop {
  cropId: CropId;
  name: string;
  stage: CropGrowthStage;
}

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

export interface OwnedCreatureRecord {
  instanceId: string;
  speciesId: CreatureSpeciesId;
  name: string;
  sourcePlotId: string;
  collectedAt: string;
  assignedStationId: string | null;
}

export interface OwnedCreatureRecordV8 {
  instanceId: string;
  speciesId: CreatureSpeciesId;
  name: string;
  sourcePlotId: string;
  collectedAt: string;
  assignedStationId: WorkStationId | null;
  careCount: number;
  careReady: boolean;
  workCycleCounter: number;
  nativeBonusCycleCounter?: number;
}

export interface StableAssignmentRecord {
  assignmentId: string;
  creatureInstanceId: string;
  stationId: string;
  assignedAt: string;
}

export interface StableAssignmentRecordV8 {
  assignmentId: string;
  creatureInstanceId: string;
  stationId: WorkStationId;
  assignedAt: string;
}

export interface InventoryState {
  seeds: Record<CropId, number>;
  materials: Record<string, number>;
  ranchResource: number;
}

export interface ProgressionState {
  lifetimeSuccessfulCollections: number;
  unlockedCropIds: CropId[];
  starterSeedGrantedCropIds: CropId[];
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

export type NarrativeSpeakerId = 'marnie' | 'rhea';

export type NarrativeStage =
  | 'opening_guidance_pending'
  | 'marnie_guidance_completed'
  | 'first_creature_collected'
  | 'rhea_contact_available'
  | 'rhea_contact_completed'
  | 'next_objective_active';

export interface NarrativeProgress {
  marnieGuidanceCompleted: boolean;
  rheaContactCompleted: boolean;
}

export interface NarrativeStatus {
  openingGuidancePending: boolean;
  marnieGuidanceCompleted: boolean;
  firstCreatureCollected: boolean;
  rheaContactAvailable: boolean;
  rheaContactCompleted: boolean;
  nextObjectiveDisplayed: boolean;
  stage: NarrativeStage;
}

export interface ChimeraRanchSaveV7 {
  schemaVersion: 7;
  saveSequence: number;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  ranchResourceBalance: number;
  inventory: InventoryState;
  collectedCreatures: CollectedCreatureRecord[];
  ownedCreatures: OwnedCreatureRecord[];
  stableAssignments: StableAssignmentRecord[];
  codex: Record<CreatureSpeciesId, CodexCreatureEntry>;
  progression: ProgressionState;
  narrative: NarrativeProgress;
  audioEnabled: boolean;
  updatedAt: string;
}

export interface HarvestCareBatchMember {
  token: string;
  plotId: string;
}

export interface HarvestCareBatchState {
  batchSequence: number;
  activeBatchId: string | null;
  activeBatchMembers: HarvestCareBatchMember[];
  collectedTokens: string[];
  refreshed: boolean;
  nextBatchMembers: HarvestCareBatchMember[];
  nextBatchCollectedTokens: string[];
  plotActiveTokens: Record<string, string>;
  nextPlantSeq: number;
}

export interface ChimeraRanchSaveV8 {
  schemaVersion: 8;
  saveSequence: number;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  ranchResourceBalance: number;
  inventory: InventoryState;
  collectedCreatures: CollectedCreatureRecord[];
  ownedCreatures: OwnedCreatureRecordV8[];
  stableAssignments: StableAssignmentRecordV8[];
  codex: Record<CreatureSpeciesId, CodexCreatureEntry>;
  progression: ProgressionState;
  narrative: NarrativeProgress;
  careBatch?: HarvestCareBatchState;
  audioEnabled: boolean;
  updatedAt: string;
}

export type ChimeraRanchSave = ChimeraRanchSaveV8;

export type SaveLoadStatus =
  | 'fresh'
  | 'loaded'
  | 'migrated'
  | 'recoverable_from_backup'
  | 'backup_only_available'
  | 'corrupted_no_backup'
  | 'storage_unavailable';

export interface PersistSaveResult {
  ok: boolean;
  save: ChimeraRanchSaveV7;
  warning: string | null;
  errorReason?: 'validation_failed' | 'storage_write_failed' | 'verification_failed';
}

export interface PersistSaveResultV8 {
  ok: boolean;
  save: ChimeraRanchSaveV8;
  warning: string | null;
  errorReason?: 'validation_failed' | 'storage_write_failed' | 'verification_failed';
}

export interface SaveLoadReport {
  status: SaveLoadStatus;
  save: ChimeraRanchSaveV7;
  backupSave: ChimeraRanchSaveV7 | null;
  warning: string | null;
  recoveryMessage: string | null;
  migratedFromVersion?: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface SaveLoadReportV8 {
  status: SaveLoadStatus;
  save: ChimeraRanchSaveV8;
  backupSave: ChimeraRanchSaveV8 | null;
  warning: string | null;
  recoveryMessage: string | null;
  migratedFromVersion?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export interface PlotMutationResult {
  ok: boolean;
  nextSave: ChimeraRanchSaveV7;
  persisted: boolean;
  warning: string | null;
  errorReason?:
    | 'plot_not_found'
    | 'invalid_plot_state'
    | 'invalid_crop'
    | 'crop_locked'
    | 'insufficient_seeds'
    | 'persistence_failed';
}

export interface PlotMutationResultV8 {
  ok: boolean;
  nextSave: ChimeraRanchSaveV8;
  persisted: boolean;
  warning: string | null;
  errorReason?:
    | 'plot_not_found'
    | 'invalid_plot_state'
    | 'invalid_crop'
    | 'crop_locked'
    | 'insufficient_seeds'
    | 'persistence_failed';
}

export interface AtomicHarvestResult {
  ok: boolean;
  nextSave: ChimeraRanchSaveV7;
  ownedCreature: OwnedCreatureRecord | null;
  returnedSeedCropId: CropId | null;
  returnedSeedAmount: number;
  grantedStarterSeedCropIds: CropId[];
  newlyUnlockedSpecies: boolean;
  newlyUnlockedCropIds: CropId[];
  rewardAmount: number;
  persisted: boolean;
  warning: string | null;
  errorReason?:
    | 'plot_not_found'
    | 'plot_not_ready'
    | 'invalid_crop_or_creature'
    | 'persistence_failed';
}

export interface ProductionYieldEntry {
  creatureInstanceId: string;
  creatureName: string;
  speciesId: CreatureSpeciesId;
  stationId: WorkStationId;
  stationName: string;
  materialId: MaterialId;
  materialName: string;
  quantity: number;
  isNativeAffinity: boolean;
  bondLevel: CreatureBondLevel;
  alternatingBonusAwarded: boolean;
  workCycleNumber: number;
}

export interface AtomicHarvestResultV8 {
  ok: boolean;
  nextSave: ChimeraRanchSaveV8;
  ownedCreature: OwnedCreatureRecordV8 | null;
  returnedSeedCropId: CropId | null;
  returnedSeedAmount: number;
  grantedStarterSeedCropIds: CropId[];
  newlyUnlockedSpecies: boolean;
  newlyUnlockedCropIds: CropId[];
  rewardAmount: number;
  careBatchRefreshed: boolean;
  refreshedCreatureCount: number;
  productionOutputs: ProductionYieldEntry[];
  totalMaterialsProduced: number;
  persisted: boolean;
  warning: string | null;
  errorReason?:
    | 'plot_not_found'
    | 'plot_not_ready'
    | 'invalid_crop_or_creature'
    | 'persistence_failed';
}

export interface InventorySeedEntry {
  cropId: CropId;
  name: string;
  seedLabel: string;
  quantity: number;
  unlocked: boolean;
  unlockRequirementCollections: number;
  starterSeedGranted: boolean;
  palettePrimary: string;
  paletteAccent: string;
}

export interface InventoryMaterialEntry {
  materialId: string;
  name: string;
  quantity: number;
  iconKey?: string;
  palettePrimary?: string;
  paletteAccent?: string;
  sourceStationName?: string;
  isRegisteredMaterial?: boolean;
}

export interface InventoryCreatureEntry {
  instanceId: string;
  speciesId: CreatureSpeciesId;
  name: string;
  speciesName: string;
  description: string;
  sourcePlotId: string;
  sourcePlotLabel: string;
  collectedAt: string;
  assignedStationId: string | null;
}

export interface InventoryCreatureEntryV8 {
  instanceId: string;
  speciesId: CreatureSpeciesId;
  name: string;
  speciesName: string;
  description: string;
  sourcePlotId: string;
  sourcePlotLabel: string;
  collectedAt: string;
  assignedStationId: WorkStationId | null;
  nativeAffinity: WorkStationId;
  nativeAffinityName: string;
  isAffinityMatch: boolean;
  careCount: number;
  careReady: boolean;
  bondLevel: CreatureBondLevel;
  workCycleCounter: number;
  nativeBonusCycleCounter: number;
}

export interface InventoryResourceSummary {
  name: string;
  balance: number;
  isSynchronized: boolean;
}

export interface InventorySnapshot {
  seeds: InventorySeedEntry[];
  totalSeedCount: number;
  materials: InventoryMaterialEntry[];
  totalMaterialCount: number;
  creatures: InventoryCreatureEntry[];
  totalOwnedCreatures: number;
  resources: InventoryResourceSummary;
}

export interface InventorySnapshotV8 {
  seeds: InventorySeedEntry[];
  totalSeedCount: number;
  materials: InventoryMaterialEntry[];
  totalMaterialCount: number;
  creatures: InventoryCreatureEntryV8[];
  totalOwnedCreatures: number;
  resources: InventoryResourceSummary;
}

export interface WorkStationStatusEntry {
  stationId: WorkStationId;
  name: string;
  description: string;
  materialId: MaterialId;
  materialName: string;
  nativeAffinity: WorkStationId;
  unlockRequirementCollections: number;
  currentCollections: number;
  unlocked: boolean;
  occupied: boolean;
  worker: InventoryCreatureEntryV8 | null;
  assignment: StableAssignmentRecordV8 | null;
  isAffinityMatch: boolean;
  palettePrimary: string;
  paletteAccent: string;
  iconKey: string;
}

export interface StableSnapshot {
  creatures: InventoryCreatureEntry[];
  assignedCreatures: InventoryCreatureEntry[];
  unassignedCreatures: InventoryCreatureEntry[];
  totalOwnedCount: number;
  assignedCount: number;
  unassignedCount: number;
  canonicalStationId: string;
  canonicalStationLabel: string;
  capacityLimit: null;
}

export interface StableSnapshotV8 {
  stations: WorkStationStatusEntry[];
  unlockedStationCount: number;
  totalStationCount: number;
  creatures: InventoryCreatureEntryV8[];
  assignedCreatures: InventoryCreatureEntryV8[];
  unassignedCreatures: InventoryCreatureEntryV8[];
  totalOwnedCount: number;
  assignedCount: number;
  unassignedCount: number;
  maxActiveStations: number;
  capacityLimit: null;
}

export type StationAssignmentErrorReason =
  | 'invalid_station'
  | 'station_locked'
  | 'creature_not_found'
  | 'creature_already_assigned'
  | 'creature_not_assigned'
  | 'station_occupied'
  | 'no_op_same_station'
  | 'persistence_failed';

export interface StationAssignmentResult {
  ok: boolean;
  nextSave: ChimeraRanchSaveV8;
  persisted: boolean;
  warning: string | null;
  errorReason?: StationAssignmentErrorReason;
  assignedCreatureInstanceId?: string;
  targetStationId?: WorkStationId;
  previousStationId?: WorkStationId | null;
  displacedCreatureInstanceId?: string | null;
}

export type CreatureCareErrorReason =
  | 'creature_not_found'
  | 'care_not_ready'
  | 'persistence_failed';

export interface CreatureTendResult {
  ok: boolean;
  nextSave: ChimeraRanchSaveV8;
  persisted: boolean;
  warning: string | null;
  errorReason?: CreatureCareErrorReason;
  creatureInstanceId?: string;
  careCount?: number;
  careReady?: boolean;
  previousBondLevel?: CreatureBondLevel;
  bondLevel?: CreatureBondLevel;
}

export type CreatureNicknameErrorReason =
  | 'creature_not_found'
  | 'empty_nickname'
  | 'nickname_too_long'
  | 'invalid_nickname'
  | 'persistence_failed';

export interface CreatureNicknameResult {
  ok: boolean;
  nextSave: ChimeraRanchSaveV8;
  persisted: boolean;
  warning: string | null;
  errorReason?: CreatureNicknameErrorReason;
  creatureInstanceId?: string;
  previousName?: string;
  name?: string;
}

export type BuildingId =
  | 'south_plot_expansion'
  | 'grooming_post'
  | 'rainwater_cistern'
  | 'tinker_shed';

export interface BuildingMaterialRequirement {
  materialId: MaterialId;
  quantity: number;
}

export interface BuildingDefinition {
  id: BuildingId;
  name: string;
  unlockRequirementCollections: number;
  ranchResourceCost: number;
  materialCosts: readonly BuildingMaterialRequirement[];
  benefitSummary: string;
  description: string;
  presentation: {
    palettePrimary: string;
    paletteAccent: string;
    iconKey: string;
  };
}

export interface OwnedBuildingRecord {
  buildingId: BuildingId;
  builtAt: string;
}

export interface ChimeraRanchSaveV9 {
  schemaVersion: 9;
  saveSequence: number;
  ranchName: string;
  selectedPlotId: string | null;
  plots: RanchPlot[];
  ranchResourceBalance: number;
  inventory: InventoryState;
  collectedCreatures: CollectedCreatureRecord[];
  ownedCreatures: OwnedCreatureRecordV8[];
  stableAssignments: StableAssignmentRecordV8[];
  buildings: OwnedBuildingRecord[];
  codex: Record<CreatureSpeciesId, CodexCreatureEntry>;
  progression: ProgressionState;
  narrative: NarrativeProgress;
  careBatch?: HarvestCareBatchState;
  audioEnabled: boolean;
  updatedAt: string;
}

export interface PersistSaveResultV9 {
  ok: boolean;
  save: ChimeraRanchSaveV9;
  warning: string | null;
  errorReason?: 'validation_failed' | 'storage_write_failed' | 'verification_failed';
}

export interface SaveLoadReportV9 {
  status: SaveLoadStatus;
  save: ChimeraRanchSaveV9;
  backupSave: ChimeraRanchSaveV9 | null;
  warning: string | null;
  recoveryMessage: string | null;
  migratedFromVersion?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}

