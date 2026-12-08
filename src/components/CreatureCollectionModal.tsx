import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, HeartHandshake, X } from 'lucide-react';
import type { ChimeraRanchSaveV8 } from '../types/ranch';
import { formatWorkStationDisplayName, getStableSnapshotV8 } from '../state/saveV8Store';
import { CreatureVisual } from './CreatureVisual';

type CollectionFilter = 'all' | 'assigned' | 'unassigned';

interface CreatureCollectionModalProps {
  isOpen: boolean;
  saveState: ChimeraRanchSaveV8;
  embedded?: boolean;
  onClose?: () => void;
}

function formatCollectedDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return 'Recorded';
  }
  try {
    return new Date(parsed).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recorded';
  }
}

export const CreatureCollectionModal: React.FC<CreatureCollectionModalProps> = ({
  isOpen,
  saveState,
  embedded = false,
  onClose,
}) => {
  const [filter, setFilter] = useState<CollectionFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen || !onClose || embedded) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, embedded]);

  const snapshot = useMemo(() => getStableSnapshotV8(saveState), [saveState]);

  if (!isOpen) {
    return null;
  }

  const visibleCreatures =
    filter === 'assigned'
      ? snapshot.assignedCreatures
      : filter === 'unassigned'
      ? snapshot.unassignedCreatures
      : snapshot.creatures;

  const toggleDetails = (instanceId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [instanceId]: !prev[instanceId],
    }));
  };

  const content = (
    <>
      {!embedded && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#271D19]/15 bg-[#EFE7D6] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D7EFE1] border-2 border-[#271D19] text-[#271D19]">
              <HeartHandshake className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="creature-collection-title"
                className="text-base font-extrabold text-[#271D19] truncate"
              >
                Creature Collection
              </h2>
              <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                <span>{snapshot.totalOwnedCount} Owned</span>
                <span aria-hidden="true"> · </span>
                <span>{snapshot.assignedCount} Assigned</span>
                <span aria-hidden="true"> · </span>
                <span>{snapshot.unassignedCount} Unassigned</span>
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Creature Collection"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter owned creatures"
        className="px-3 sm:px-4 py-2 border-b border-[#271D19]/12 bg-[#F5EFE2] flex items-center gap-1.5 overflow-x-auto shrink-0"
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

      {/* Owned Creature List */}
      <div className="p-3 sm:p-4 flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto">
          <p className="text-xs font-medium text-[#5D4C42] leading-snug">
            Every individually owned creature on your ranch. Codex entries track species discovery separately.
          </p>

          {snapshot.totalOwnedCount === 0 ? (
            <div
              data-testid="collection-empty-state"
              className="rounded-2xl bg-[#EFE7D6]/65 border-2 border-[#271D19]/15 px-4 py-4 flex flex-col gap-1"
            >
              <p className="text-sm font-extrabold text-[#271D19]">
                No owned creatures yet
              </p>
              <p className="text-xs font-medium text-[#5D4C42] leading-relaxed">
                Grow a crop until a creature emerges on a ranch plot, then collect it to add that individual creature here.
              </p>
            </div>
          ) : visibleCreatures.length === 0 ? (
            <div className="rounded-2xl bg-[#EFE7D6]/65 border-2 border-[#271D19]/15 px-4 py-4">
              <p className="text-xs font-bold text-[#5D4C42]">
                No creatures match this filter.
              </p>
            </div>
          ) : (
            visibleCreatures.map((creature) => {
              const isAssigned = creature.assignedStationId !== null;
              const isExpanded = Boolean(expandedIds[creature.instanceId]);
              const locationLabel = formatWorkStationDisplayName(creature.assignedStationId);

              return (
                <article
                  key={creature.instanceId}
                  data-collection-creature-id={creature.instanceId}
                  className="rounded-2xl bg-[#EFE7D6]/75 border-2 border-[#271D19]/20 p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    {/* Portrait */}
                    <div className="h-14 w-14 sm:h-18 sm:w-18 shrink-0 rounded-2xl border-2 border-[#271D19] bg-[#D7EFE1] overflow-hidden flex items-center justify-center">
                      <svg viewBox="0 0 110 92" className="w-full h-full" aria-hidden="true">
                        <ellipse cx="55" cy="77" rx="36" ry="10" fill="#7BB661" />
                        <CreatureVisual creatureId={creature.speciesId} cx={55} cy={75} />
                      </svg>
                    </div>

                    {/* Individual Details */}
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <p className="text-sm sm:text-base font-extrabold text-[#271D19] leading-tight truncate">
                        {creature.name}
                      </p>

                      <p className="text-xs font-bold text-[#4B7E36] tabular-nums leading-snug">
                        <span>Species: {creature.speciesName}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Bond Lv{creature.bondLevel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {creature.careReady ? 'Care Ready' : 'Refreshes Next Batch'}
                        </span>
                      </p>

                      <p
                        className={`text-xs font-bold tabular-nums ${
                          isAssigned ? 'text-[#3B732B]' : 'text-[#5D4C42]'
                        }`}
                      >
                        {isAssigned ? (
                          <>
                            <span>Assigned</span>
                            <span aria-hidden="true"> · </span>
                            <span>{locationLabel}</span>
                            <span aria-hidden="true"> · </span>
                            <span>
                              {creature.isAffinityMatch ? 'Matches affinity' : 'Off-affinity'}
                            </span>
                          </>
                        ) : (
                          <span>Unassigned</span>
                        )}
                      </p>

                      <p className="text-xs font-medium text-[#5D4C42] tabular-nums">
                        <span>Source: {creature.sourcePlotLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Affinity: {creature.nativeAffinityName}</span>
                      </p>

                      <p className="text-xs font-medium text-[#43362F] leading-relaxed">
                        {creature.description}
                      </p>
                    </div>
                  </div>

                  {/* Secondary Details Toggle for Instance ID & Collection Timestamp */}
                  <div className="pt-2 border-t border-[#271D19]/12 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDetails(creature.instanceId)}
                      aria-expanded={isExpanded}
                      className="min-h-[44px] px-3 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/25 text-xs font-bold text-[#271D19] hover:bg-[#E5DAC3] whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <span className="text-[11px] font-semibold text-[#5D4C42] truncate tabular-nums">
                      {isExpanded ? '' : `ID: ${creature.instanceId}`}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-[#FAF6EE]/90 border border-[#271D19]/15 px-3 py-2 text-xs text-[#43362F] flex flex-col gap-0.5 tabular-nums">
                      <p className="font-bold text-[#271D19] break-all">
                        Instance ID: {creature.instanceId}
                      </p>
                      <p className="font-medium text-[#5D4C42]">
                        Collected: {formatCollectedDate(creature.collectedAt)}
                      </p>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
    </>
  );

  if (embedded) {
    return <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{content}</div>;
  }

  return (
    <section
      aria-labelledby="creature-collection-title"
      className="w-full max-w-2xl h-full flex flex-col rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_4px_0_#271D19] overflow-hidden"
    >
      {content}
    </section>
  );
};
