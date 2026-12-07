import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { CodexCreatureEntry } from '../types/ranch';
import { ConvergenceCreature } from './ConvergenceCreature';

interface CodexModalProps {
  isOpen: boolean;
  entry: CodexCreatureEntry;
  onClose: () => void;
}

export const CodexModal: React.FC<CodexModalProps> = ({ isOpen, entry, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isCollected = entry.unlocked && entry.timesCollected > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-3 pb-[max(14px,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="codex-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_6px_0_#271D19] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Codex Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#271D19]/15 bg-[#EFE7D6]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-[#271D19]">
              <BookOpen className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="codex-title" className="text-base font-extrabold text-[#271D19] truncate">
                Creature Codex
              </h2>
              <p className="text-xs font-medium text-[#5D4C42] tabular-nums">
                {isCollected ? '1 of 1 Recorded' : '0 of 1 Recorded'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Creature Codex"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Codex Entry Card */}
        <div className="p-4 flex flex-col gap-3">
          <div className="flex items-center gap-3.5 rounded-2xl bg-[#EFE7D6]/75 border-2 border-[#271D19]/20 p-3">
            {/* Creature Portrait Frame */}
            <div
              className={`relative h-24 w-24 shrink-0 rounded-2xl border-2 border-[#271D19] overflow-hidden flex items-center justify-center ${
                isCollected ? 'bg-[#D7EFE1]' : 'bg-[#DDD5C4]'
              }`}
            >
              <svg
                viewBox="0 0 110 92"
                className={`w-full h-full ${isCollected ? '' : 'opacity-30 grayscale'}`}
                aria-hidden="true"
              >
                <ellipse cx="55" cy="77" rx="36" ry="10" fill={isCollected ? '#7BB661' : '#B5AA96'} />
                <ConvergenceCreature cx={55} cy={75} />
              </svg>
            </div>

            {/* Entry Details */}
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <p className="text-sm sm:text-base font-extrabold text-[#271D19] leading-snug">
                {entry.name}
              </p>

              <p className="text-xs font-bold text-[#4B7E36] tabular-nums">
                {isCollected ? (
                  <>
                    <span>Collected</span>
                    <span aria-hidden="true"> · </span>
                    <span>
                      Times Collected: {entry.timesCollected}
                    </span>
                  </>
                ) : (
                  <span className="text-[#7A6356]">
                    Not Yet Collected · Times Collected: 0
                  </span>
                )}
              </p>

              <p className="text-xs font-medium text-[#43362F] leading-relaxed">
                {entry.description}
              </p>
            </div>
          </div>

          {!isCollected && (
            <p className="text-xs font-medium text-[#5D4C42] text-center px-2">
              Emerge and collect this creature on a ranch plot to record it in your Codex.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
