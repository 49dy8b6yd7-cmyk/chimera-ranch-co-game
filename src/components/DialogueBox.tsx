import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { DialogueSequence } from '../data/narrativeDialogues';
import { CharacterPortrait } from './CharacterPortrait';

interface DialogueBoxProps {
  sequence: DialogueSequence;
  lineIndex: number;
  onAdvance: () => void;
  onFinish: () => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({
  sequence,
  lineIndex,
  onAdvance,
  onFinish,
}) => {
  const safeIndex = Math.max(0, Math.min(lineIndex, sequence.lines.length - 1));
  const isLastLine = safeIndex >= sequence.lines.length - 1;
  const currentLine = sequence.lines[safeIndex];

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="dialogue-speaker-name"
      className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_5px_0_#271D19] p-3 sm:p-3.5 flex flex-col gap-2.5"
      >
        <div className="flex items-start gap-3">
          {/* Illustrated Character Portrait */}
          <div
            className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-2xl border-2 border-[#271D19] overflow-hidden"
            style={{ backgroundColor: sequence.portraitBg }}
          >
            <CharacterPortrait speakerId={sequence.speakerId} />
          </div>

          {/* Speaker Identification & Concise Dialogue Copy */}
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
                <h2
                  id="dialogue-speaker-name"
                  className="text-sm sm:text-base font-extrabold text-[#271D19] leading-tight"
                >
                  {sequence.speakerName}
                </h2>
                <span className="text-xs font-semibold text-[#5D4C42]">
                  {sequence.speakerRole}
                </span>
              </div>

              <span className="text-xs font-bold text-[#5D4C42] tabular-nums shrink-0">
                {safeIndex + 1}/{sequence.lines.length}
              </span>
            </div>

            <p className="text-sm font-medium text-[#271D19] leading-snug">
              {currentLine}
            </p>
          </div>
        </div>

        {/* Single Clear Continue / Finish Action */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={isLastLine ? onFinish : onAdvance}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#271D19] active:translate-y-[1px] active:shadow-none transition-transform whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
            style={{ backgroundColor: sequence.accentBg }}
          >
            {isLastLine ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>{sequence.finishLabel}</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
