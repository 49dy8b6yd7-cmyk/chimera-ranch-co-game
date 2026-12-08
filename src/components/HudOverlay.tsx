import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Check,
  CheckCircle2,
  Shovel,
  Sprout,
  Sun,
  Sunrise,
  BookOpen,
  Backpack,
  HeartHandshake,
  Home,
  Compass,
  AlertTriangle,
  Download,
  WifiOff,
  Lock,
  X,
} from 'lucide-react';
import type {
  CodexCreatureEntry,
  CreatureSpeciesId,
  CropId,
  NarrativeStatus,
  ProgressionState,
  RanchPlot,
} from '../types/ranch';
import { CREATURE_SPECIES_IDS } from '../data/creatures';
import { getAllCropDefinitions, getCropDefinition } from '../data/crops';
import {
  NEXT_OBJECTIVE_DESCRIPTION,
  NEXT_OBJECTIVE_TITLE,
  RANCH_RESOURCE_NAME,
} from '../state/saveStore';
import { useOnlineStatus, usePWAInstall } from '../offline/useOfflineAndInstall';

export interface CollectionNotice {
  creatureName: string;
  rewardAmount: number;
  returnedSeedCropName?: string;
  newlyUnlockedCropNames?: string[];
}

interface HudOverlayProps {
  ranchName: string;
  selectedPlot: RanchPlot | null;
  plots: RanchPlot[];
  ranchResourceBalance: number;
  seeds: Record<CropId, number>;
  progression: ProgressionState;
  codex: Record<CreatureSpeciesId, CodexCreatureEntry>;
  ownedCreatureCount: number;
  assignedCreatureCount: number;
  narrativeStatus: NarrativeStatus;
  isDialogueActive: boolean;
  collectionNotice: CollectionNotice | null;
  saveWarning: string | null;
  audioEnabled: boolean;
  justReset: boolean;
  onToggleAudio: () => void;
  onDeselectPlot: () => void;
  onResetSave: () => void;
  onOpenInventory: () => void;
  onOpenCollection: () => void;
  onOpenStable: () => void;
  onOpenCodex: () => void;
  onOpenRheaContact: () => void;
  onDismissNotice: () => void;
  onDismissSaveWarning: () => void;
  onPreparePlot: (plotId: string) => void;
  onPlantCrop: (plotId: string, cropId: CropId) => void;
  onAdvanceGrowth: (plotId: string) => void;
  onTriggerEmergence: (plotId: string) => void;
  onCollectCreature: (plotId: string) => void;
}

function getPlotStatusHeadline(plot: RanchPlot): string {
  if (plot.status === 'emerged' && plot.creature) {
    return plot.creature.name;
  }
  if (plot.crop) {
    return `${plot.label} · ${plot.crop.name}`;
  }
  return plot.label;
}

function getPlotStatusDetail(plot: RanchPlot): string {
  if (plot.status === 'empty') {
    return 'Empty · Untouched soil';
  }
  if (plot.status === 'prepared') {
    return 'Prepared · Choose an available crop to plant';
  }
  if (plot.status === 'emerged' && plot.creature) {
    return `${plot.label} · Creature emerged · Not yet collected`;
  }
  if (plot.crop) {
    const def = getCropDefinition(plot.crop.cropId);
    const stageMeta = def?.stages?.[plot.crop.stage - 1];
    const stageLabel = stageMeta?.label ?? `Stage ${plot.crop.stage}`;
    if (plot.crop.stage === 1) {
      return `Planted · Stage 1 of 3 · ${stageLabel}`;
    }
    if (plot.crop.stage === 2) {
      return `Growing · Stage 2 of 3 · ${stageLabel}`;
    }
    return `Ready to harvest · Stage 3 of 3 · ${stageLabel}`;
  }
  return plot.status;
}

function getBadgeBg(plot: RanchPlot): string {
  if (plot.status === 'emerged') return 'bg-[#9CE4C4]';
  if (plot.crop?.stage === 3) return 'bg-[#7CECD2]';
  if (plot.crop) return 'bg-[#95E87E]';
  if (plot.status === 'prepared') return 'bg-[#FFD15C]';
  return 'bg-[#E8DFCE]';
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  ranchName,
  selectedPlot,
  plots,
  ranchResourceBalance,
  seeds,
  progression,
  codex,
  ownedCreatureCount,
  assignedCreatureCount,
  narrativeStatus,
  isDialogueActive,
  collectionNotice,
  saveWarning,
  audioEnabled,
  justReset,
  onToggleAudio,
  onDeselectPlot,
  onResetSave,
  onOpenInventory,
  onOpenCollection,
  onOpenStable,
  onOpenCodex,
  onOpenRheaContact,
  onDismissNotice,
  onDismissSaveWarning,
  onPreparePlot,
  onPlantCrop,
  onAdvanceGrowth,
  onTriggerEmergence,
  onCollectCreature,
}) => {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState(false);

  const preparedCount = plots.filter((p) => p.status === 'prepared').length;
  const cropCount = plots.filter((p) => p.crop !== null).length;
  const emergedCount = plots.filter((p) => p.status === 'emerged').length;
  const unlockedCodexCount = CREATURE_SPECIES_IDS.filter(
    (id) => codex[id]?.unlocked
  ).length;
  const cropDefinitions = getAllCropDefinitions();

  const canPrepare = selectedPlot?.status === 'empty';
  const canPlant = selectedPlot?.status === 'prepared';
  const canAdvance =
    selectedPlot !== null &&
    (selectedPlot.status === 'planted' || selectedPlot.status === 'growing') &&
    selectedPlot.crop !== null &&
    selectedPlot.crop.stage < 3;
  const canTriggerEmergence =
    selectedPlot !== null &&
    selectedPlot.status === 'growing' &&
    selectedPlot.crop !== null &&
    selectedPlot.crop.stage === 3;
  const canCollect =
    selectedPlot !== null &&
    selectedPlot.status === 'emerged' &&
    selectedPlot.creature !== null &&
    selectedPlot.creature.collected === false;

  return (
    <>
      {/* Top Compact Header */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex justify-center px-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#FAF6EE]/95 backdrop-blur-md border-2 border-[#271D19] shadow-[0_3px_0_#271D19] px-3.5 py-1.5 flex flex-col gap-1">
          {/* Row 1: Title & Utility Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#6EAD53] border-2 border-[#271D19]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
                  <polygon
                    points="12,3 21,10 12,17 3,10"
                    fill="#7C4D36"
                    stroke="#271D19"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <polygon
                    points="3,10 12,17 12,21 3,14"
                    fill="#B3784C"
                    stroke="#271D19"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <polygon
                    points="21,10 12,17 12,21 21,14"
                    fill="#8E5933"
                    stroke="#271D19"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#271D19] truncate">
                {ranchName}
              </h1>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {(isInstallable || (isIOS && !isInstalled)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) {
                      void install();
                    } else {
                      setShowIOSInstallGuide(true);
                    }
                  }}
                  aria-label="Add ranch to Home Screen"
                  title="Add ranch to Home Screen"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-transparent hover:border-[#271D19]/20 hover:bg-[#EFE7D6] active:scale-95 transition-transform text-[#271D19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
                >
                  <Download className="h-4.5 w-4.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={audioEnabled ? 'Mute tap sound' : 'Enable tap sound'}
                title={audioEnabled ? 'Mute tap sound' : 'Enable tap sound'}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-transparent hover:border-[#271D19]/20 hover:bg-[#EFE7D6] active:scale-95 transition-transform text-[#271D19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
              >
                {audioEnabled ? (
                  <Volume2 className="h-5 w-5" />
                ) : (
                  <VolumeX className="h-5 w-5 opacity-60" />
                )}
              </button>

              <button
                type="button"
                onClick={onResetSave}
                aria-label="Reset local ranch save"
                title="Reset local ranch save"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-transparent hover:border-[#271D19]/20 hover:bg-[#EFE7D6] active:scale-95 transition-transform text-[#271D19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
              >
                {justReset ? (
                  <Check className="h-5 w-5 text-[#4B7E36]" />
                ) : (
                  <RotateCcw className="h-4.5 w-4.5" />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Ranch Resource Balance, Inventory & Codex Entry Points */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#271D19]/12">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#7CECD2] border-2 border-[#271D19]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
                  <polygon
                    points="8,1.5 14,8 8,14.5 2,8"
                    fill="#FFD15C"
                    stroke="#271D19"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="text-xs font-bold text-[#5D4C42] truncate">
                {RANCH_RESOURCE_NAME}:
              </span>
              <span className="text-sm font-extrabold text-[#271D19] tabular-nums shrink-0">
                {ranchResourceBalance}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenInventory}
                aria-label="Open Ranch Inventory"
                className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
              >
                <Backpack className="h-4 w-4 shrink-0" />
                <span>Inventory</span>
              </button>

              <button
                type="button"
                onClick={onOpenCodex}
                aria-label="Open Creature Codex"
                className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>Codex</span>
                <span aria-hidden="true">·</span>
                <span>
                  {unlockedCodexCount}/{CREATURE_SPECIES_IDS.length}
                </span>
              </button>
            </div>
          </div>

          {/* Temporary Stage 4 Access: Creature Collection & Stable */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#271D19]/12">
            <button
              type="button"
              onClick={onOpenCollection}
              aria-label="Open Creature Collection"
              className="min-h-[44px] px-2.5 rounded-xl bg-[#D7EFE1]/85 border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#C6E8D4] active:scale-95 transition-transform whitespace-nowrap inline-flex items-center justify-center gap-1.5 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
            >
              <HeartHandshake className="h-4 w-4 shrink-0" />
              <span>Collection</span>
              <span aria-hidden="true">·</span>
              <span>{ownedCreatureCount}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStable}
              aria-label="Open Ranch Stable"
              className="min-h-[44px] px-2.5 rounded-xl bg-[#FFD15C]/80 border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#F7C548] active:scale-95 transition-transform whitespace-nowrap inline-flex items-center justify-center gap-1.5 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
            >
              <Home className="h-4 w-4 shrink-0" />
              <span>Stable</span>
              <span aria-hidden="true">·</span>
              <span>{assignedCreatureCount}</span>
            </button>
          </div>

          {/* Row 3A: Gated Rhea Regulatory Contact Prompt (when available & dialogue closed) */}
          {narrativeStatus.rheaContactAvailable && !isDialogueActive && (
            <div className="pt-1.5 border-t border-[#271D19]/12">
              <button
                type="button"
                onClick={onOpenRheaContact}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#7CECD2] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#69DFC4] active:translate-y-[1px] active:shadow-none transition-all inline-flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
              >
                <span className="truncate">Regulatory Contact: Rhea Callas</span>
                <span className="underline shrink-0">Respond</span>
              </button>
            </div>
          )}

          {/* Row 3B: Persistent Next Objective Display (after Rhea's contact) */}
          {narrativeStatus.nextObjectiveDisplayed && (
            <div className="pt-1.5 border-t border-[#271D19]/12 flex items-start gap-2">
              <Compass
                className="h-4 w-4 shrink-0 text-[#4B7E36] mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#271D19] leading-tight">
                  {NEXT_OBJECTIVE_TITLE}
                </p>
                <p className="text-[11px] font-medium text-[#5D4C42] leading-snug">
                  {NEXT_OBJECTIVE_DESCRIPTION}
                </p>
              </div>
            </div>
          )}

          {/* Subtle Offline Mode Indicator (only when device is offline) */}
          {!isOnline && (
            <div className="pt-1 border-t border-[#271D19]/12 flex items-center gap-1.5 text-[11px] font-bold text-[#4B7E36]">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Offline Mode · Playing from local device save</span>
            </div>
          )}
        </div>

        {/* Non-blocking Storage Warning Banner */}
        {saveWarning && (
          <div
            role="alert"
            className="pointer-events-auto mt-2 w-full max-w-2xl rounded-2xl bg-[#FFF0D4] border-2 border-[#271D19] shadow-[0_3px_0_#271D19] px-3.5 py-2 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[#A85A17]" />
              <p className="text-xs font-bold text-[#271D19] leading-snug">
                {saveWarning}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissSaveWarning}
              aria-label="Dismiss storage warning"
              className="min-h-[44px] min-w-[44px] -my-2 -mr-1 inline-flex items-center justify-center rounded-xl text-[#271D19] hover:bg-[#F7DFB3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      {/* Optional iPhone Safari Home Screen Guide Modal */}
      {showIOSInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-3 pb-[max(14px,env(safe-area-inset-bottom))]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSInstallGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_6px_0_#271D19] p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="ios-install-title" className="text-base font-extrabold text-[#271D19]">
              Add to iPhone Home Screen
            </h2>
            <p className="text-xs font-medium text-[#43362F] leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
              <span className="text-[#5D4C42]">
                Note: Offline play also works directly in Safari after one online load.
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstallGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-sm font-bold text-[#271D19]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Bottom Thumb-Zone Plot & Creature Inspector Dock */}
      {!isDialogueActive && (
        <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-30 flex flex-col items-center gap-2 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {/* Non-blocking Collection & Reward Confirmation Banner */}
          {collectionNotice && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#D7EFE1] border-2 border-[#271D19] shadow-[0_3px_0_#271D19] px-3.5 py-2 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#3B732B]" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-[#271D19] truncate tabular-nums">
                    <span>Collected {collectionNotice.creatureName}</span>
                    <span aria-hidden="true"> · </span>
                    <span>
                      +{collectionNotice.rewardAmount} {RANCH_RESOURCE_NAME}
                    </span>
                    {collectionNotice.returnedSeedCropName && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>+1 {collectionNotice.returnedSeedCropName} Seed</span>
                      </>
                    )}
                  </p>
                  {collectionNotice.newlyUnlockedCropNames &&
                    collectionNotice.newlyUnlockedCropNames.length > 0 && (
                      <p className="text-[11px] font-bold text-[#3B732B] truncate">
                        Unlocked {collectionNotice.newlyUnlockedCropNames.join(', ')} (+1 Starter Seed)!
                      </p>
                    )}
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss collection confirmation"
                className="min-h-[44px] min-w-[44px] -my-2 -mr-1 inline-flex items-center justify-center rounded-xl text-[#271D19] hover:bg-[#C2E5D1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div
            aria-live="polite"
            className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#FAF6EE]/95 backdrop-blur-md border-2 border-[#271D19] shadow-[0_4px_0_#271D19] px-3.5 py-2.5 flex flex-col gap-2"
          >
            {selectedPlot ? (
              <>
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`h-10 w-10 shrink-0 rounded-xl ${getBadgeBg(
                        selectedPlot
                      )} border-2 border-[#271D19] flex items-center justify-center font-extrabold text-sm text-[#271D19] tabular-nums`}
                      aria-hidden="true"
                    >
                      {selectedPlot.code}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-[#271D19] truncate">
                        {getPlotStatusHeadline(selectedPlot)}
                      </p>
                      <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                        {getPlotStatusDetail(selectedPlot)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onDeselectPlot}
                    aria-label="Deselect plot"
                    className="min-h-[44px] px-3 rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-xs sm:text-sm font-bold text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
                  >
                    <X className="h-4 w-4" />
                    <span>Deselect</span>
                  </button>
                </div>

                {canCollect && selectedPlot.creature && (
                  <p className="text-xs font-medium text-[#43362F] leading-snug">
                    {selectedPlot.creature.description}
                  </p>
                )}

                {canPrepare && (
                  <button
                    type="button"
                    onClick={() => onPreparePlot(selectedPlot.id)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#271D19] hover:bg-[#F7C548] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
                  >
                    <Shovel className="h-4.5 w-4.5 shrink-0" />
                    <span>Prepare Soil</span>
                  </button>
                )}

                {canPlant && (
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Select crop to plant">
                    {cropDefinitions.map((cropDef) => {
                      const isUnlocked = progression.unlockedCropIds.includes(cropDef.id);
                      const seedCount = seeds[cropDef.id] ?? 0;
                      const canPlantCrop = isUnlocked && seedCount > 0;

                      return (
                        <button
                          key={cropDef.id}
                          type="button"
                          disabled={!canPlantCrop}
                          onClick={() => onPlantCrop(selectedPlot.id, cropDef.id)}
                          className={`min-h-[50px] px-2.5 py-1.5 rounded-xl border-2 text-left transition-all flex items-center gap-2 ${
                            canPlantCrop
                              ? 'bg-[#6EAD53] border-[#271D19] shadow-[0_2px_0_#271D19] text-[#FAF6EE] hover:bg-[#5F9D45] active:translate-y-[1px] active:shadow-none'
                              : isUnlocked
                              ? 'bg-[#EFE7D6] border-[#271D19]/35 text-[#5D4C42] opacity-80 cursor-not-allowed'
                              : 'bg-[#E8DFCE]/85 border-[#271D19]/25 text-[#7A6356] cursor-not-allowed'
                          }`}
                        >
                          <span
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#271D19]"
                            style={{
                              backgroundColor: isUnlocked
                                ? cropDef.presentation.palettePrimary
                                : '#D2C8B6',
                            }}
                            aria-hidden="true"
                          >
                            {isUnlocked ? (
                              <Sprout className="h-4 w-4 text-[#271D19]" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-[#5D4C42]" />
                            )}
                          </span>

                          <span className="min-w-0 flex-1 flex flex-col">
                            <span className="text-xs font-extrabold leading-tight truncate">
                              {cropDef.name}
                            </span>
                            <span
                              className={`text-[11px] font-bold leading-tight truncate tabular-nums ${
                                canPlantCrop ? 'text-[#FAF6EE]/95' : 'text-[#5D4C42]'
                              }`}
                            >
                              {isUnlocked
                                ? seedCount > 0
                                  ? `Plant · ${seedCount} ${seedCount === 1 ? 'seed' : 'seeds'}`
                                  : '0 seeds · Harvest to regain'
                                : `Locked · ${progression.lifetimeSuccessfulCollections}/${cropDef.unlockRequirementCollections} collected`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {canAdvance && (
                  <button
                    type="button"
                    onClick={() => onAdvanceGrowth(selectedPlot.id)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#5ECDB3] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#271D19] hover:bg-[#4DC0A5] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
                  >
                    <Sun className="h-4.5 w-4.5 shrink-0" />
                    <span>Advance Growth</span>
                  </button>
                )}

                {canTriggerEmergence && (
                  <button
                    type="button"
                    onClick={() => onTriggerEmergence(selectedPlot.id)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#271D19] hover:bg-[#F7C548] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
                  >
                    <Sunrise className="h-4.5 w-4.5 shrink-0" />
                    <span>Trigger Emergence</span>
                  </button>
                )}

                {canCollect && (
                  <button
                    type="button"
                    onClick={() => onCollectCreature(selectedPlot.id)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#6EAD53] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#FAF6EE] hover:bg-[#5F9D45] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
                    <span>Collect Creature</span>
                  </button>
                )}
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3 min-h-[44px]">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#271D19] truncate">
                    Tap a farm plot to select
                  </p>
                  <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                    <span>{plots.length} Plots</span>
                    <span aria-hidden="true"> · </span>
                    <span>{preparedCount} Prepared</span>
                    <span aria-hidden="true"> · </span>
                    <span>{cropCount} Crops</span>
                    <span aria-hidden="true"> · </span>
                    <span>{emergedCount} Emerged</span>
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#5D4C42] whitespace-nowrap shrink-0 tabular-nums">
                  {progression.lifetimeSuccessfulCollections} Collected
                </span>
              </div>
            )}
          </div>
        </footer>
      )}
    </>
  );
};
