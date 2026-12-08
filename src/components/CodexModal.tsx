import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { CodexCreatureEntry, CreatureSpeciesId } from '../types/ranch';
import { CREATURE_SPECIES_IDS } from '../data/creatures';
import { CreatureVisual } from './CreatureVisual';

interface CodexModalProps {
  isOpen: boolean;
  codex: Record<CreatureSpeciesId, CodexCreatureEntry>;
  onClose: () => void;
}

export const CodexModal: React.FC<CodexModalProps> = ({ isOpen, codex, onClose }) => {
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

  const entries = CREATURE_SPECIES_IDS.map((id) => codex[id]).filter(
    (entry): entry is CodexCreatureEntry => Boolean(entry)
  );
  const unlockedCount = entries.filter(
    (entry) => entry.unlocked && entry.timesCollected > 0
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-3 pb-[max(14px,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="codex-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[82dvh] flex flex-col rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_6px_0_#271D19] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Codex Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#271D19]/15 bg-[#EFE7D6] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-[#271D19]">
              <BookOpen className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="codex-title" className="text-base font-extrabold text-[#271D19] truncate">
                Creature Codex
              </h2>
              <p className="text-xs font-medium text-[#5D4C42] tabular-nums">
                {unlockedCount} of {entries.length} Recorded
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

        {/* Codex Entry Cards */}
        <div className="p-4 flex flex-col gap-3 overflow-y-auto">
          {entries.map((entry) => {
            const isCollected = entry.unlocked && entry.timesCollected > 0;
            return (
              <div
                key={entry.creatureId}
                className="flex items-center gap-3.5 rounded-2xl bg-[#EFE7D6]/75 border-2 border-[#271D19]/20 p-3"
              >
                {/* Creature Portrait Frame */}
                <div
                  className={`relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl border-2 border-[#271D19] overflow-hidden flex items-center justify-center ${
                    isCollected ? 'bg-[#D7EFE1]' : 'bg-[#DDD5C4]'
                  }`}
                >
                  <svg
                    viewBox="0 0 110 92"
                    className={`w-full h-full ${isCollected ? '' : 'opacity-30 grayscale'}`}
                    aria-hidden="true"
                  >
                    <ellipse
                      cx="55"
                      cy="77"
                      rx="36"
                      ry="10"
                      fill={isCollected ? '#7BB661' : '#B5AA96'}
                    />
                    <CreatureVisual creatureId={entry.creatureId} cx={55} cy={75} />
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
                        <span>Times Collected: {entry.timesCollected}</span>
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
            );
          })}

          {unlockedCount === 0 && (
            <p className="text-xs font-medium text-[#5D4C42] text-center px-2">
              Emerge and collect creatures on ranch plots to record them in your Codex.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
