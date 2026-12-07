import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RanchScene } from './components/RanchScene';
import { HudOverlay, type CollectionNotice } from './components/HudOverlay';
import { CodexModal } from './components/CodexModal';
import { DialogueBox } from './components/DialogueBox';
import { getDialogueSequence } from './data/narrativeDialogues';
import {
  collectCreatureFromSave,
  completeMarnieGuidanceInSave,
  completeRheaContactInSave,
  createDefaultEmergedCreature,
  getNarrativeStatus,
  loadGameSave,
  persistGameSave,
  resetGameSave,
  STARTER_CROP_NAME,
} from './state/saveStore';
import {
  playAdvanceGrowthSound,
  playCollectCreatureSound,
  playCreatureEmergenceSound,
  playDialogueAdvanceSound,
  playPlantCropSound,
  playPlotDeselectSound,
  playPlotSelectSound,
  playPrepareSoilSound,
  playRheaContactSound,
} from './audio/tapFeedback';
import type {
  ChimeraRanchSaveV4,
  CropGrowthStage,
  NarrativeSpeakerId,
} from './types/ranch';

const REVEAL_DURATION_MS = 620;
const NOTICE_DURATION_MS = 3200;
const RHEA_CONTACT_DELAY_MS = 850;

interface ActiveDialogueState {
  speakerId: NarrativeSpeakerId;
  lineIndex: number;
}

function getInitialDialogueState(save: ChimeraRanchSaveV4): ActiveDialogueState | null {
  const status = getNarrativeStatus(save);
  if (status.openingGuidancePending) {
    return { speakerId: 'marnie', lineIndex: 0 };
  }
  if (status.rheaContactAvailable) {
    return { speakerId: 'rhea', lineIndex: 0 };
  }
  return null;
}

export function App() {
  const [saveState, setSaveState] = useState<ChimeraRanchSaveV4>(() => loadGameSave());
  const [justReset, setJustReset] = useState(false);
  const [isCodexOpen, setIsCodexOpen] = useState(false);
  const [collectionNotice, setCollectionNotice] = useState<CollectionNotice | null>(null);
  const [revealingPlotIds, setRevealingPlotIds] = useState<Set<string>>(() => new Set());
  const [activeDialogue, setActiveDialogue] = useState<ActiveDialogueState | null>(() =>
    getInitialDialogueState(saveState)
  );

  const latestSaveRef = useRef<ChimeraRanchSaveV4>(saveState);
  const resetTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const rheaTimerRef = useRef<number | null>(null);
  const revealTimersRef = useRef<Map<string, number>>(new Map());

  const commitSave = useCallback((nextSave: ChimeraRanchSaveV4) => {
    latestSaveRef.current = nextSave;
    setSaveState(nextSave);
  }, []);

  useEffect(() => {
    const revealTimers = revealTimersRef.current;
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (rheaTimerRef.current !== null) {
        window.clearTimeout(rheaTimerRef.current);
      }
      revealTimers.forEach((timerId) => window.clearTimeout(timerId));
      revealTimers.clear();
    };
  }, []);

  const narrativeStatus = useMemo(() => getNarrativeStatus(saveState), [saveState]);

  const selectedPlot = useMemo(
    () => saveState.plots.find((plot) => plot.id === saveState.selectedPlotId) ?? null,
    [saveState.plots, saveState.selectedPlotId]
  );

  const handleSelectPlot = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const isTogglingOff = current.selectedPlotId === plotId;
      const nextSelectedId = isTogglingOff ? null : plotId;

      if (isTogglingOff) {
        playPlotDeselectSound(current.audioEnabled);
      } else {
        playPlotSelectSound(current.audioEnabled);
      }

      const nextSave = persistGameSave({
        ...current,
        selectedPlotId: nextSelectedId,
      });
      commitSave(nextSave);
    },
    [commitSave]
  );

  const handleClearSelection = useCallback(() => {
    const current = latestSaveRef.current;
    if (current.selectedPlotId === null) {
      return;
    }
    playPlotDeselectSound(current.audioEnabled);
    const nextSave = persistGameSave({
      ...current,
      selectedPlotId: null,
    });
    commitSave(nextSave);
  }, [commitSave]);

  const handlePreparePlot = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const target = current.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'empty') {
        return;
      }

      playPrepareSoilSound(current.audioEnabled);

      const nextSave = persistGameSave({
        ...current,
        plots: current.plots.map((plot) =>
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
      commitSave(nextSave);
    },
    [commitSave]
  );

  const handlePlantCrop = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const target = current.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'prepared') {
        return;
      }

      playPlantCropSound(current.audioEnabled);

      const nextSave = persistGameSave({
        ...current,
        plots: current.plots.map((plot) =>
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
      commitSave(nextSave);
    },
    [commitSave]
  );

  const handleAdvanceGrowth = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const target = current.plots.find((plot) => plot.id === plotId);
      if (
        !target ||
        !target.crop ||
        (target.status !== 'planted' && target.status !== 'growing') ||
        target.crop.stage >= 3
      ) {
        return;
      }

      const nextStage: CropGrowthStage = target.crop.stage === 1 ? 2 : 3;
      playAdvanceGrowthSound(current.audioEnabled, nextStage === 3 ? 3 : 2);

      const nextSave = persistGameSave({
        ...current,
        plots: current.plots.map((plot) =>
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
      commitSave(nextSave);
    },
    [commitSave]
  );

  const handleTriggerEmergence = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const target = current.plots.find((plot) => plot.id === plotId);
      if (
        !target ||
        target.status !== 'growing' ||
        !target.crop ||
        target.crop.stage !== 3
      ) {
        return;
      }

      playCreatureEmergenceSound(current.audioEnabled);

      const nextSave = persistGameSave({
        ...current,
        plots: current.plots.map((plot) =>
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
      commitSave(nextSave);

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
    [commitSave]
  );

  const handleCollectCreature = useCallback(
    (plotId: string) => {
      const current = latestSaveRef.current;
      const result = collectCreatureFromSave(current, plotId);
      if (!result) {
        return;
      }

      playCollectCreatureSound(current.audioEnabled);
      commitSave(result.nextSave);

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

      const nextStatus = getNarrativeStatus(result.nextSave);
      if (nextStatus.rheaContactAvailable) {
        if (rheaTimerRef.current !== null) {
          window.clearTimeout(rheaTimerRef.current);
        }
        rheaTimerRef.current = window.setTimeout(() => {
          const latest = latestSaveRef.current;
          if (getNarrativeStatus(latest).rheaContactAvailable) {
            playRheaContactSound(latest.audioEnabled);
            setActiveDialogue({ speakerId: 'rhea', lineIndex: 0 });
          }
        }, RHEA_CONTACT_DELAY_MS);
      }
    },
    [commitSave]
  );

  const handleAdvanceDialogue = useCallback(() => {
    setActiveDialogue((prev) => {
      if (!prev) return null;
      const sequence = getDialogueSequence(prev.speakerId);
      if (prev.lineIndex >= sequence.lines.length - 1) {
        return prev;
      }
      playDialogueAdvanceSound(latestSaveRef.current.audioEnabled);
      return {
        ...prev,
        lineIndex: prev.lineIndex + 1,
      };
    });
  }, []);

  const handleFinishDialogue = useCallback(() => {
    if (!activeDialogue) return;

    const current = latestSaveRef.current;
    if (activeDialogue.speakerId === 'marnie') {
      const nextSave = completeMarnieGuidanceInSave(current);
      commitSave(nextSave);

      const nextStatus = getNarrativeStatus(nextSave);
      if (nextStatus.rheaContactAvailable) {
        playRheaContactSound(nextSave.audioEnabled);
        setActiveDialogue({ speakerId: 'rhea', lineIndex: 0 });
      } else {
        playPlotSelectSound(nextSave.audioEnabled);
        setActiveDialogue(null);
      }
      return;
    }

    const nextSave = completeRheaContactInSave(current);
    if (!nextSave) {
      return;
    }
    commitSave(nextSave);
    playPlotSelectSound(nextSave.audioEnabled);
    setActiveDialogue(null);
  }, [activeDialogue, commitSave]);

  const handleOpenRheaContact = useCallback(() => {
    const current = latestSaveRef.current;
    if (!getNarrativeStatus(current).rheaContactAvailable) {
      return;
    }
    if (rheaTimerRef.current !== null) {
      window.clearTimeout(rheaTimerRef.current);
      rheaTimerRef.current = null;
    }
    playRheaContactSound(current.audioEnabled);
    setActiveDialogue({ speakerId: 'rhea', lineIndex: 0 });
  }, []);

  const handleToggleAudio = useCallback(() => {
    const current = latestSaveRef.current;
    const nextAudioEnabled = !current.audioEnabled;
    if (nextAudioEnabled) {
      playPlotSelectSound(true);
    }
    const nextSave = persistGameSave({
      ...current,
      audioEnabled: nextAudioEnabled,
    });
    commitSave(nextSave);
  }, [commitSave]);

  const handleResetSave = useCallback(() => {
    revealTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    revealTimersRef.current.clear();
    setRevealingPlotIds(new Set());
    setCollectionNotice(null);
    setIsCodexOpen(false);

    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    if (rheaTimerRef.current !== null) {
      window.clearTimeout(rheaTimerRef.current);
      rheaTimerRef.current = null;
    }

    const fresh = resetGameSave();
    commitSave(fresh);
    setActiveDialogue(getInitialDialogueState(fresh));
    playPlotDeselectSound(fresh.audioEnabled);
    setJustReset(true);

    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setJustReset(false);
    }, 1200);
  }, [commitSave]);

  const handleOpenCodex = useCallback(() => {
    playPlotSelectSound(latestSaveRef.current.audioEnabled);
    setIsCodexOpen(true);
  }, []);

  const handleCloseCodex = useCallback(() => {
    playPlotDeselectSound(latestSaveRef.current.audioEnabled);
    setIsCodexOpen(false);
  }, []);

  const handleDismissNotice = useCallback(() => {
    setCollectionNotice(null);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
  }, []);

  const activeSequence = activeDialogue
    ? getDialogueSequence(activeDialogue.speakerId)
    : null;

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
        narrativeStatus={narrativeStatus}
        isDialogueActive={activeSequence !== null}
        collectionNotice={collectionNotice}
        audioEnabled={saveState.audioEnabled}
        justReset={justReset}
        onToggleAudio={handleToggleAudio}
        onDeselectPlot={handleClearSelection}
        onResetSave={handleResetSave}
        onOpenCodex={handleOpenCodex}
        onOpenRheaContact={handleOpenRheaContact}
        onDismissNotice={handleDismissNotice}
        onPreparePlot={handlePreparePlot}
        onPlantCrop={handlePlantCrop}
        onAdvanceGrowth={handleAdvanceGrowth}
        onTriggerEmergence={handleTriggerEmergence}
        onCollectCreature={handleCollectCreature}
      />

      {activeSequence && activeDialogue && (
        <DialogueBox
          sequence={activeSequence}
          lineIndex={activeDialogue.lineIndex}
          onAdvance={handleAdvanceDialogue}
          onFinish={handleFinishDialogue}
        />
      )}

      <CodexModal
        isOpen={isCodexOpen}
        entry={saveState.codex.unidentified_convergence_creature}
        onClose={handleCloseCodex}
      />
    </main>
  );
}

export default App;
