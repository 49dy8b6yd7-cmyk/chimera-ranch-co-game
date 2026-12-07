import React from 'react';
import { Volume2, VolumeX, RotateCcw, Check } from 'lucide-react';
import type { RanchPlot } from '../types/ranch';

interface HudOverlayProps {
  ranchName: string;
  selectedPlot: RanchPlot | null;
  totalPlots: number;
  audioEnabled: boolean;
  justReset: boolean;
  onToggleAudio: () => void;
  onDeselectPlot: () => void;
  onResetSave: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  ranchName,
  selectedPlot,
  totalPlots,
  audioEnabled,
  justReset,
  onToggleAudio,
  onDeselectPlot,
  onResetSave,
}) => {
  return (
    <>
      {/* Top Compact Header (Safe-Area Aware for iPhone Notch / Dynamic Island) */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex justify-center px-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="pointer-events-auto w-full max-w-2xl flex items-center justify-between gap-3 rounded-2xl bg-[#FAF6EE]/95 backdrop-blur-md border-2 border-[#271D19] shadow-[0_3px_0_#271D19] px-3.5 py-1.5">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleAudio}
              aria-label={audioEnabled ? 'Mute tap sound' : 'Enable tap sound'}
              title={audioEnabled ? 'Mute tap sound' : 'Enable tap sound'}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-transparent hover:border-[#271D19]/20 hover:bg-[#EFE7D6] active:scale-95 transition-transform text-[#271D19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
            >
              {audioEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 opacity-60" />}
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
      </header>

      {/* Bottom Thumb-Zone Plot Inspector Dock */}
      <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-30 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div
          aria-live="polite"
          className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#FAF6EE]/95 backdrop-blur-md border-2 border-[#271D19] shadow-[0_4px_0_#271D19] px-4 py-2.5 flex items-center justify-between gap-3"
        >
          {selectedPlot ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="h-10 w-10 shrink-0 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] flex items-center justify-center font-extrabold text-sm text-[#271D19] tabular-nums"
                  aria-hidden="true"
                >
                  {selectedPlot.code}
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-extrabold text-[#271D19] truncate">
                    {selectedPlot.label}
                  </p>
                  <p className="text-xs font-medium text-[#5D4C42] truncate">
                    <span>Tilled Soil</span>
                    <span aria-hidden="true"> · </span>
                    <span>Selected</span>
                    <span aria-hidden="true"> · </span>
                    <span>Saved Locally</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onDeselectPlot}
                className="min-h-[44px] px-4 rounded-xl bg-[#271D19] text-[#FAF6EE] text-sm font-bold hover:bg-[#3A2D27] active:scale-95 transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
              >
                Deselect
              </button>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-3 min-h-[44px]">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#271D19] truncate">
                  Tap a farm plot to select
                </p>
                <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                  <span>{totalPlots} Plots Available</span>
                  <span aria-hidden="true"> · </span>
                  <span>Offline Save Active</span>
                </p>
              </div>
              <span className="text-xs font-semibold text-[#5D4C42] whitespace-nowrap shrink-0">
                Isometric View
              </span>
            </div>
          )}
        </div>
      </footer>
    </>
  );
};
