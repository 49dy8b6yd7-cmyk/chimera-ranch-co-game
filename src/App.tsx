import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RanchScene } from './components/RanchScene';
import { HudOverlay, type CollectionNotice } from './components/HudOverlay';
import { CodexModal } from './components/CodexModal';
import {
  collectCreatureFromSave,
  createDefaultEmergedCreature,
  loadGameSave,
  persistGameSave,
  resetGameSave,
  STARTER_CROP_NAME,
} from './state/saveStore';
import {
  playAdvanceGrowthSound,
  playCollectCreatureSound,
  playCreatureEmergenceSound,
  playPlantCropSound,
  playPlotDeselectSound,
  playPlotSelectSound,
  playPrepareSoilSound,
} from './audio/tapFeedback';
import type { ChimeraRanchSaveV4, CropGrowthStage } from './types/ranch';

const REVEAL_DURATION_MS = 620;
const NOTICE_DURATION_MS = 3200;

export function App() {
  const [saveState, setSaveState] = useState<ChimeraRanchSaveV4>(() => loadGameSave());
  const [justReset, setJustReset] = useState(false);
  const [isCodexOpen, setIsCodexOpen] = useState(false);
  const [collectionNotice, setCollectionNotice] = useState<CollectionNotice | null>(null);
  const [revealingPlotIds, setRevealingPlotIds] = useState<Set<string>>(() => new Set());

  const resetTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const revealTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const revealTimers = revealTimersRef.current;
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      revealTimers.forEach((timerId) => window.clearTimeout(timerId));
      revealTimers.clear();
    };
  }, []);

  const selectedPlot = useMemo(
    () => saveState.plots.find((plot) => plot.id === saveState.selectedPlotId) ?? null,
    [saveState.plots, saveState.selectedPlotId]
  );

  const handleSelectPlot = useCallback(
    (plotId: string) => {
      const isTogglingOff = saveState.selectedPlotId === plotId;
      const nextSelectedId = isTogglingOff ? null : plotId;

      if (isTogglingOff) {
        playPlotDeselectSound(saveState.audioEnabled);
      } else {
        playPlotSelectSound(saveState.audioEnabled);
      }

      const nextSave = persistGameSave({
        ...saveState,
        selectedPlotId: nextSelectedId,
      });
      setSaveState(nextSave);
    },
    [saveState]
  );

  const handleClearSelection = useCallback(() => {
    if (saveState.selectedPlotId === null) {
      return;
    }
    playPlotDeselectSound(saveState.audioEnabled);
    const nextSave = persistGameSave({
      ...saveState,
      selectedPlotId: null,
    });
    setSaveState(nextSave);
  }, [saveState]);

  const handlePreparePlot = useCallback(
    (plotId: string) => {
      const target = saveState.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'empty') {
        return;
      }

      playPrepareSoilSound(saveState.audioEnabled);

      const nextSave = persistGameSave({
        ...saveState,
        plots: saveState.plots.map((plot) =>
          plot.id === plotId
            ? {
                ...plot,
                status: 'prepared',
                crop: null,
                creature: null,
              }
            : plot
        ),
      });
      setSaveState(nextSave);
    },
    [saveState]
  );

  const handlePlantCrop = useCallback(
    (plotId: string) => {
      const target = saveState.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'prepared') {
        return;
      }

      playPlantCropSound(saveState.audioEnabled);

      const nextSave = persistGameSave({
        ...saveState,
        plots: saveState.plots.map((plot) =>
          plot.id === plotId
            ? {
                ...plot,
                status: 'planted',
                crop: {
                  cropId: 'convergence_sprout',
                  name: STARTER_CROP_NAME,
                  stage: 1,
                },
                creature: null,
              }
            : plot
        ),
      });
      setSaveState(nextSave);
    },
    [saveState]
  );

  const handleAdvanceGrowth = useCallback(
    (plotId: string) => {
      const target = saveState.plots.find((plot) => plot.id === plotId);
      if (
        !target ||
        !target.crop ||
        (target.status !== 'planted' && target.status !== 'growing') ||
        target.crop.stage >= 3
      ) {
        return;
      }

      const nextStage: CropGrowthStage = target.crop.stage === 1 ? 2 : 3;
      playAdvanceGrowthSound(saveState.audioEnabled, nextStage === 3 ? 3 : 2);

      const nextSave = persistGameSave({
        ...saveState,
        plots: saveState.plots.map((plot) =>
          plot.id === plotId && plot.crop
            ? {
                ...plot,
                status: 'growing',
                crop: {
                  ...plot.crop,
                  stage: nextStage,
                },
              }
            : plot
        ),
      });
      setSaveState(nextSave);
    },
    [saveState]
  );

  const handleTriggerEmergence = useCallback(
    (plotId: string) => {
      const target = saveState.plots.find((plot) => plot.id === plotId);
      if (
        !target ||
        target.status !== 'growing' ||
        !target.crop ||
        target.crop.stage !== 3
      ) {
        return;
      }

      playCreatureEmergenceSound(saveState.audioEnabled);

      const nextSave = persistGameSave({
        ...saveState,
        plots: saveState.plots.map((plot) =>
          plot.id === plotId
            ? {
                ...plot,
                status: 'emerged',
                crop: null,
                creature: createDefaultEmergedCreature(),
              }
            : plot
        ),
      });
      setSaveState(nextSave);

      setRevealingPlotIds((prev) => {
        const next = new Set(prev);
        next.add(plotId);
        return next;
      });

      const existingTimer = revealTimersRef.current.get(plotId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }

      const timerId = window.setTimeout(() => {
        setRevealingPlotIds((prev) => {
          const next = new Set(prev);
          next.delete(plotId);
          return next;
        });
        revealTimersRef.current.delete(plotId);
      }, REVEAL_DURATION_MS);

      revealTimersRef.current.set(plotId, timerId);
    },
    [saveState]
  );

  const handleCollectCreature = useCallback(
    (plotId: string) => {
      const result = collectCreatureFromSave(saveState, plotId);
      if (!result) {
        return;
      }

      playCollectCreatureSound(saveState.audioEnabled);
      setSaveState(result.nextSave);

      setCollectionNotice({
        creatureName: result.creatureName,
        rewardAmount: result.rewardAmount,
      });

      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        setCollectionNotice(null);
      }, NOTICE_DURATION_MS);
    },
    [saveState]
  );

  const handleToggleAudio = useCallback(() => {
    const nextAudioEnabled = !saveState.audioEnabled;
    if (nextAudioEnabled) {
      playPlotSelectSound(true);
    }
    const nextSave = persistGameSave({
      ...saveState,
      audioEnabled: nextAudioEnabled,
    });
    setSaveState(nextSave);
  }, [saveState]);

  const handleResetSave = useCallback(() => {
    revealTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    revealTimersRef.current.clear();
    setRevealingPlotIds(new Set());
    setCollectionNotice(null);
    setIsCodexOpen(false);

    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }

    const fresh = resetGameSave();
    setSaveState(fresh);
    playPlotDeselectSound(fresh.audioEnabled);
    setJustReset(true);

    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setJustReset(false);
    }, 1200);
  }, []);

  const handleOpenCodex = useCallback(() => {
    playPlotSelectSound(saveState.audioEnabled);
    setIsCodexOpen(true);
  }, [saveState.audioEnabled]);

  const handleCloseCodex = useCallback(() => {
    playPlotDeselectSound(saveState.audioEnabled);
    setIsCodexOpen(false);
  }, [saveState.audioEnabled]);

  const handleDismissNotice = useCallback(() => {
    setCollectionNotice(null);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
  }, []);

  return (
    <main className="relative flex flex-col w-full h-[100dvh] overflow-hidden bg-[#1E3129]">
      <RanchScene
        plots={saveState.plots}
        selectedPlotId={saveState.selectedPlotId}
        revealingPlotIds={revealingPlotIds}
        onSelectPlot={handleSelectPlot}
        onClearSelection={handleClearSelection}
      />

      <HudOverlay
        ranchName={saveState.ranchName}
        selectedPlot={selectedPlot}
        plots={saveState.plots}
        ranchResourceBalance={saveState.ranchResourceBalance}
        codexEntry={saveState.codex.unidentified_convergence_creature}
        collectionNotice={collectionNotice}
        audioEnabled={saveState.audioEnabled}
        justReset={justReset}
        onToggleAudio={handleToggleAudio}
        onDeselectPlot={handleClearSelection}
        onResetSave={handleResetSave}
        onOpenCodex={handleOpenCodex}
        onDismissNotice={handleDismissNotice}
        onPreparePlot={handlePreparePlot}
        onPlantCrop={handlePlantCrop}
        onAdvanceGrowth={handleAdvanceGrowth}
        onTriggerEmergence={handleTriggerEmergence}
        onCollectCreature={handleCollectCreature}
      />

      <CodexModal
        isOpen={isCodexOpen}
        entry={saveState.codex.unidentified_convergence_creature}
        onClose={handleCloseCodex}
      />
    </main>
  );
}

export default App;
