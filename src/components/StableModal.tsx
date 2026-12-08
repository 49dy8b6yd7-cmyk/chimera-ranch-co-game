import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Check, Home, X } from 'lucide-react';
import type { ChimeraRanchSaveV7, InventoryCreatureEntry } from '../types/ranch';
import { formatStationDisplayName, getStableSnapshot } from '../state/saveStore';
import { CreatureVisual } from './CreatureVisual';

import type { StableSubView } from '../state/navigation';
import { CreatureCollectionModal } from './CreatureCollectionModal';

type StableFilter = 'all' | 'assigned' | 'unassigned';

interface StableModalProps {
  isOpen: boolean;
  saveState: ChimeraRanchSaveV7;
  subView?: StableSubView;
  onChangeSubView?: (view: StableSubView) => void;
  onAssignCreature: (creatureInstanceId: string) => void;
  onUnassignCreature: (creatureInstanceId: string) => void;
  onClose?: () => void;
}

export const StableModal: React.FC<StableModalProps> = ({
  isOpen,
  saveState,
  subView = 'roster',
  onChangeSubView,
  onAssignCreature,
  onUnassignCreature,
  onClose,
}) => {
  const [filter, setFilter] = useState<StableFilter>('all');

  useEffect(() => {
    if (!isOpen || !onClose) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const snapshot = useMemo(() => getStableSnapshot(saveState), [saveState]);

  if (!isOpen) {
    return null;
  }

  const showAssignedSection = filter === 'all' || filter === 'assigned';
  const showUnassignedSection = filter === 'all' || filter === 'unassigned';

  const renderCreatureCard = (creature: InventoryCreatureEntry) => {
    const isAssigned = creature.assignedStationId !== null;
    const stationLabel = formatStationDisplayName(creature.assignedStationId);

    return (
      <div
        key={creature.instanceId}
        data-stable-creature-id={creature.instanceId}
        data-assignment-status={isAssigned ? 'assigned' : 'unassigned'}
        className={`rounded-2xl border-2 p-3 flex flex-col gap-2.5 ${
          isAssigned
            ? 'bg-[#D7EFE1]/65 border-[#271D19]/30'
            : 'bg-[#EFE7D6]/75 border-[#271D19]/20'
        }`}
      >
        <div className="flex items-center gap-3">
          {/* Portrait */}
          <div className="h-16 w-16 shrink-0 rounded-2xl border-2 border-[#271D19] bg-[#FAF6EE] overflow-hidden flex items-center justify-center">
            <svg viewBox="0 0 110 92" className="w-full h-full" aria-hidden="true">
              <ellipse cx="55" cy="77" rx="36" ry="10" fill="#7BB661" />
              <CreatureVisual creatureId={creature.speciesId} cx={55} cy={75} />
            </svg>
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
            <p className="text-sm font-extrabold text-[#271D19] truncate">
              {creature.speciesName}
            </p>
            <p
              className={`text-xs font-bold truncate tabular-nums ${
                isAssigned ? 'text-[#3B732B]' : 'text-[#5D4C42]'
              }`}
            >
              {isAssigned ? `Assigned · ${stationLabel}` : 'Unassigned'}
            </p>
            <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
              <span>From {creature.sourcePlotLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>ID: {creature.instanceId}</span>
            </p>
          </div>
        </div>

        {isAssigned ? (
          <button
            type="button"
            onClick={() => onUnassignCreature(creature.instanceId)}
            aria-label={`Unassign ${creature.speciesName} (${creature.instanceId})`}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs sm:text-sm font-extrabold text-[#271D19] hover:bg-[#EFE7D6] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
          >
            <ArrowRightLeft className="h-4 w-4 shrink-0" />
            <span>Unassign</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onAssignCreature(creature.instanceId)}
            aria-label={`Assign ${creature.speciesName} (${creature.instanceId}) to ${snapshot.canonicalStationLabel}`}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs sm:text-sm font-extrabold text-[#271D19] hover:bg-[#F7C548] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>Assign to {snapshot.canonicalStationLabel}</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <section
      aria-labelledby="stable-title"
      className="w-full max-w-2xl h-full flex flex-col rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_4px_0_#271D19] overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#271D19]/15 bg-[#EFE7D6] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-[#271D19]">
            <Home className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2
              id="stable-title"
              className="text-base font-extrabold text-[#271D19] truncate"
            >
              {subView === 'collection'
                ? 'Creature Collection'
                : snapshot.canonicalStationLabel}
            </h2>
            <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
              <span>{snapshot.assignedCount} Assigned</span>
              <span aria-hidden="true"> · </span>
              <span>{snapshot.unassignedCount} Unassigned</span>
              <span aria-hidden="true"> · </span>
              <span>Unlimited Space</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onChangeSubView && (
            <div
              role="group"
              aria-label="Stable view mode"
              className="flex items-center gap-1 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] p-0.5"
            >
              <button
                type="button"
                aria-pressed={subView === 'roster'}
                onClick={() => onChangeSubView('roster')}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors ${
                  subView === 'roster'
                    ? 'bg-[#FFD15C] text-[#271D19]'
                    : 'text-[#5D4C42] hover:text-[#271D19]'
                }`}
              >
                Roster
              </button>
              <button
                type="button"
                aria-pressed={subView === 'collection'}
                onClick={() => onChangeSubView('collection')}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors ${
                  subView === 'collection'
                    ? 'bg-[#D7EFE1] text-[#271D19]'
                    : 'text-[#5D4C42] hover:text-[#271D19]'
                }`}
              >
                Collection
              </button>
            </div>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ranch Stable"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {subView === 'collection' ? (
        <CreatureCollectionModal embedded isOpen saveState={saveState} />
      ) : (
        <>
          {/* Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter stable creatures"
            className="px-4 py-2 border-b border-[#271D19]/12 bg-[#F5EFE2] flex items-center gap-1.5 overflow-x-auto shrink-0"
          >
            {(
              [
                { id: 'all', label: `All (${snapshot.totalOwnedCount})` },
                { id: 'assigned', label: `Assigned (${snapshot.assignedCount})` },
                { id: 'unassigned', label: `Unassigned (${snapshot.unassignedCount})` },
              ] as const
            ).map((tab) => {
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[44px] px-3 rounded-xl border-2 text-xs font-extrabold whitespace-nowrap shrink-0 tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942] ${
                    isActive
                      ? 'bg-[#271D19] border-[#271D19] text-[#FAF6EE]'
                      : 'bg-[#FAF6EE] border-[#271D19]/25 text-[#271D19] hover:bg-[#EFE7D6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Scrollable Stable Sections */}
          <div className="p-4 flex-1 min-h-0 flex flex-col gap-5 overflow-y-auto">
          <p className="text-xs font-medium text-[#5D4C42] leading-snug">
            Organize your owned creatures between the Ranch Stable and unassigned roster. Unassigned creatures remain fully owned.
          </p>

          {snapshot.totalOwnedCount === 0 ? (
            <div
              data-testid="stable-empty-state"
              className="rounded-2xl bg-[#EFE7D6]/65 border-2 border-[#271D19]/15 px-4 py-4 flex flex-col gap-1"
            >
              <p className="text-sm font-extrabold text-[#271D19]">
                Your Ranch Stable is empty
              </p>
              <p className="text-xs font-medium text-[#5D4C42] leading-relaxed">
                Collect emerged creatures from ranch plots to welcome them here and organize their stable assignments.
              </p>
            </div>
          ) : (
            <>
              {showAssignedSection && (
                <section
                  aria-labelledby="stable-section-assigned"
                  className="flex flex-col gap-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3
                      id="stable-section-assigned"
                      className="text-sm font-extrabold text-[#271D19]"
                    >
                      Assigned to {snapshot.canonicalStationLabel}
                    </h3>
                    <span className="text-xs font-bold text-[#4B7E36] tabular-nums">
                      {snapshot.assignedCount}
                    </span>
                  </div>

                  {snapshot.assignedCreatures.length === 0 ? (
                    <p className="text-xs font-medium text-[#5D4C42] rounded-2xl bg-[#EFE7D6]/50 border-2 border-[#271D19]/12 px-3.5 py-3">
                      No creatures are currently assigned to the Ranch Stable.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {snapshot.assignedCreatures.map(renderCreatureCard)}
                    </div>
                  )}
                </section>
              )}

              {showUnassignedSection && (
                <section
                  aria-labelledby="stable-section-unassigned"
                  className="flex flex-col gap-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3
                      id="stable-section-unassigned"
                      className="text-sm font-extrabold text-[#271D19]"
                    >
                      Unassigned Creatures
                    </h3>
                    <span className="text-xs font-bold text-[#5D4C42] tabular-nums">
                      {snapshot.unassignedCount}
                    </span>
                  </div>

                  {snapshot.unassignedCreatures.length === 0 ? (
                    <p className="text-xs font-medium text-[#5D4C42] rounded-2xl bg-[#EFE7D6]/50 border-2 border-[#271D19]/12 px-3.5 py-3">
                      All owned creatures are currently assigned to the Ranch Stable.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {snapshot.unassignedCreatures.map(renderCreatureCard)}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
          </div>
        </>
      )}
    </section>
  );
};
