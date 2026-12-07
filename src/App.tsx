import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RanchScene } from './components/RanchScene';
import { HudOverlay } from './components/HudOverlay';
import {
  loadGameSave,
  persistGameSave,
  resetGameSave,
  STARTER_CROP_NAME,
} from './state/saveStore';
import {
  playAdvanceGrowthSound,
  playPlantCropSound,
  playPlotDeselectSound,
  playPlotSelectSound,
  playPrepareSoilSound,
} from './audio/tapFeedback';
import type { ChimeraRanchSaveV2, CropGrowthStage } from './types/ranch';

export function App() {
  const [saveState, setSaveState] = useState<ChimeraRanchSaveV2>(() => loadGameSave());
  const [justReset, setJustReset] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const selectedPlot = useMemo(
    () => saveState.plots.find((plot) => plot.id === saveState.selectedPlotId) ?? null,
    [saveState.plots, saveState.selectedPlotId]
  );

  const handleSelectPlot = useCallback((plotId: string) => {
    setSaveState((prev) => {
      const isTogglingOff = prev.selectedPlotId === plotId;
      const nextSelectedId = isTogglingOff ? null : plotId;

      if (isTogglingOff) {
        playPlotDeselectSound(prev.audioEnabled);
      } else {
        playPlotSelectSound(prev.audioEnabled);
      }

      return persistGameSave({
        ...prev,
        selectedPlotId: nextSelectedId,
      });
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setSaveState((prev) => {
      if (prev.selectedPlotId === null) {
        return prev;
      }
      playPlotDeselectSound(prev.audioEnabled);
      return persistGameSave({
        ...prev,
        selectedPlotId: null,
      });
    });
  }, []);

  const handlePreparePlot = useCallback((plotId: string) => {
    setSaveState((prev) => {
      const target = prev.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'empty') {
        return prev;
      }

      playPrepareSoilSound(prev.audioEnabled);

      return persistGameSave({
        ...prev,
        plots: prev.plots.map((plot) =>
          plot.id === plotId
            ? {
                ...plot,
                status: 'prepared',
                crop: null,
              }
            : plot
        ),
      });
    });
  }, []);

  const handlePlantCrop = useCallback((plotId: string) => {
    setSaveState((prev) => {
      const target = prev.plots.find((plot) => plot.id === plotId);
      if (!target || target.status !== 'prepared') {
        return prev;
      }

      playPlantCropSound(prev.audioEnabled);

      return persistGameSave({
        ...prev,
        plots: prev.plots.map((plot) =>
          plot.id === plotId
            ? {
                ...plot,
                status: 'planted',
                crop: {
                  cropId: 'convergence_sprout',
                  name: STARTER_CROP_NAME,
                  stage: 1,
                },
              }
            : plot
        ),
      });
    });
  }, []);

  const handleAdvanceGrowth = useCallback((plotId: string) => {
    setSaveState((prev) => {
      const target = prev.plots.find((plot) => plot.id === plotId);
      if (
        !target ||
        !target.crop ||
        (target.status !== 'planted' && target.status !== 'growing') ||
        target.crop.stage >= 3
      ) {
        return prev;
      }

      const nextStage: CropGrowthStage = target.crop.stage === 1 ? 2 : 3;
      playAdvanceGrowthSound(prev.audioEnabled, nextStage === 3 ? 3 : 2);

      return persistGameSave({
        ...prev,
        plots: prev.plots.map((plot) =>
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
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    setSaveState((prev) => {
      const nextAudioEnabled = !prev.audioEnabled;
      if (nextAudioEnabled) {
        playPlotSelectSound(true);
      }
      return persistGameSave({
        ...prev,
        audioEnabled: nextAudioEnabled,
      });
    });
  }, []);

  const handleResetSave = useCallback(() => {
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

  return (
    <main className="relative flex flex-col w-full h-[100dvh] overflow-hidden bg-[#1E3129]">
      <RanchScene
        plots={saveState.plots}
        selectedPlotId={saveState.selectedPlotId}
        onSelectPlot={handleSelectPlot}
        onClearSelection={handleClearSelection}
      />

      <HudOverlay
        ranchName={saveState.ranchName}
        selectedPlot={selectedPlot}
        plots={saveState.plots}
        audioEnabled={saveState.audioEnabled}
        justReset={justReset}
        onToggleAudio={handleToggleAudio}
        onDeselectPlot={handleClearSelection}
        onResetSave={handleResetSave}
        onPreparePlot={handlePreparePlot}
        onPlantCrop={handlePlantCrop}
        onAdvanceGrowth={handleAdvanceGrowth}
      />
    </main>
  );
}

export default App;
