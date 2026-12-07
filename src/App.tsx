import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RanchScene } from './components/RanchScene';
import { HudOverlay } from './components/HudOverlay';
import { loadGameSave, persistGameSave, resetGameSave } from './state/saveStore';
import { playPlotDeselectSound, playPlotSelectSound } from './audio/tapFeedback';
import type { ChimeraRanchSaveV1 } from './types/ranch';

export function App() {
  const [saveState, setSaveState] = useState<ChimeraRanchSaveV1>(() => loadGameSave());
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
        totalPlots={saveState.plots.length}
        audioEnabled={saveState.audioEnabled}
        justReset={justReset}
        onToggleAudio={handleToggleAudio}
        onDeselectPlot={handleClearSelection}
        onResetSave={handleResetSave}
      />
    </main>
  );
}

export default App;
