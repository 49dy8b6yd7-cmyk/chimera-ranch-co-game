import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Compass,
  Flame,
  Heart,
  Home,
  Lamp,
  Lock,
  Pencil,
  RotateCcw,
  Shovel,
  Users,
  X,
} from 'lucide-react';
import type {
  ChimeraRanchSaveV8,
  CreatureBondLevel,
  CreatureNicknameResult,
  CreatureTendResult,
  InventoryCreatureEntryV8,
  WorkStationId,
  WorkStationStatusEntry,
} from '../types/ranch';
import {
  CREATURE_NICKNAME_MAX_LENGTH,
  formatWorkStationDisplayName,
  getStableSnapshotV8,
} from '../state/saveV8Store';
import { CreatureVisual } from './CreatureVisual';
import type { StableSubView } from '../state/navigation';
import { CreatureCollectionModal } from './CreatureCollectionModal';

type StableFilter = 'all' | 'assigned' | 'unassigned';

interface RecentTendFeedback {
  creatureInstanceId: string;
  creatureName: string;
  careCount: number;
  bondLevel: CreatureBondLevel;
  leveledUp: boolean;
}

interface StableModalProps {
  isOpen: boolean;
  saveState: ChimeraRanchSaveV8;
  subView?: StableSubView;
  onChangeSubView?: (view: StableSubView) => void;
  onAssignCreature: (creatureInstanceId: string, stationId: WorkStationId) => void;
  onSwitchCreatureStation: (
    creatureInstanceId: string,
    targetStationId: WorkStationId,
    options?: { allowReplaceOccupied?: boolean }
  ) => void;
  onUnassignCreature: (creatureInstanceId: string) => void;
  onTendCreature: (creatureInstanceId: string) => CreatureTendResult;
  onUpdateCreatureNickname: (
    creatureInstanceId: string,
    nickname: string
  ) => CreatureNicknameResult;
  onResetCreatureNickname: (creatureInstanceId: string) => CreatureNicknameResult;
  onClose?: () => void;
}

function renderStationIcon(iconKey: string, className = 'h-4 w-4') {
  switch (iconKey) {
    case 'compass':
      return <Compass className={className} />;
    case 'shovel':
      return <Shovel className={className} />;
    case 'lamp':
      return <Lamp className={className} />;
    case 'flame':
      return <Flame className={className} />;
    default:
      return <Home className={className} />;
  }
}

export const StableModal: React.FC<StableModalProps> = ({
  isOpen,
  saveState,
  subView = 'roster',
  onChangeSubView,
  onAssignCreature,
  onSwitchCreatureStation,
  onUnassignCreature,
  onTendCreature,
  onUpdateCreatureNickname,
  onResetCreatureNickname,
  onClose,
}) => {
  const [filter, setFilter] = useState<StableFilter>('all');
  const [activeStationPickerId, setActiveStationPickerId] =
    useState<WorkStationId | null>(null);
  const [activeCreaturePickerId, setActiveCreaturePickerId] = useState<string | null>(
    null
  );
  const [editingNicknameId, setEditingNicknameId] = useState<string | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [recentTend, setRecentTend] = useState<RecentTendFeedback | null>(null);
  const tendTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tendTimerRef.current !== null) {
        window.clearTimeout(tendTimerRef.current);
      }
    };
  }, []);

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

  const snapshot = useMemo(() => getStableSnapshotV8(saveState), [saveState]);

  if (!isOpen) {
    return null;
  }

  const showAssignedSection = filter === 'all' || filter === 'assigned';
  const showUnassignedSection = filter === 'all' || filter === 'unassigned';

  const handleToggleStationPicker = (stationId: WorkStationId) => {
    setActiveCreaturePickerId(null);
    setEditingNicknameId(null);
    setNicknameError(null);
    setActiveStationPickerId((prev) => (prev === stationId ? null : stationId));
  };

  const handleToggleCreaturePicker = (creatureInstanceId: string) => {
    setActiveStationPickerId(null);
    setEditingNicknameId(null);
    setNicknameError(null);
    setActiveCreaturePickerId((prev) =>
      prev === creatureInstanceId ? null : creatureInstanceId
    );
  };

  const handleToggleNicknameEditor = (creature: InventoryCreatureEntryV8) => {
    setActiveStationPickerId(null);
    setActiveCreaturePickerId(null);
    setNicknameError(null);
    if (editingNicknameId === creature.instanceId) {
      setEditingNicknameId(null);
      setNicknameDraft('');
      return;
    }
    setEditingNicknameId(creature.instanceId);
    setNicknameDraft(creature.name);
  };

  const handleTend = (creature: InventoryCreatureEntryV8) => {
    if (!creature.careReady) {
      return;
    }
    const result = onTendCreature(creature.instanceId);
    if (!result.ok || result.bondLevel === undefined || result.careCount === undefined) {
      return;
    }
    const leveledUp =
      result.previousBondLevel !== undefined &&
      result.bondLevel > result.previousBondLevel;

    setRecentTend({
      creatureInstanceId: creature.instanceId,
      creatureName: creature.name,
      careCount: result.careCount,
      bondLevel: result.bondLevel,
      leveledUp,
    });

    if (tendTimerRef.current !== null) {
      window.clearTimeout(tendTimerRef.current);
    }
    tendTimerRef.current = window.setTimeout(() => {
      setRecentTend(null);
    }, 3500);
  };

  const handleSubmitNickname = (
    event: React.FormEvent,
    creature: InventoryCreatureEntryV8
  ) => {
    event.preventDefault();
    const result = onUpdateCreatureNickname(creature.instanceId, nicknameDraft);
    if (!result.ok) {
      if (result.errorReason === 'empty_nickname') {
        setNicknameError('Enter at least 1 character.');
      } else if (result.errorReason === 'nickname_too_long') {
        setNicknameError(
          `Keep nicknames within ${CREATURE_NICKNAME_MAX_LENGTH} characters.`
        );
      } else if (result.errorReason === 'invalid_nickname') {
        setNicknameError('Remove unsupported control characters.');
      } else {
        setNicknameError(result.warning ?? 'Could not save nickname.');
      }
      return;
    }
    setNicknameError(null);
    setEditingNicknameId(null);
    setNicknameDraft('');
  };

  const handleResetNickname = (creature: InventoryCreatureEntryV8) => {
    const result = onResetCreatureNickname(creature.instanceId);
    if (!result.ok) {
      setNicknameError(result.warning ?? 'Could not reset nickname.');
      return;
    }
    setNicknameError(null);
    setEditingNicknameId(null);
    setNicknameDraft('');
  };

  const handleSelectWorkerForStation = (
    creature: InventoryCreatureEntryV8,
    station: WorkStationStatusEntry
  ) => {
    if (!station.unlocked || creature.assignedStationId === station.stationId) {
      return;
    }
    if (station.occupied) {
      onSwitchCreatureStation(creature.instanceId, station.stationId, {
        allowReplaceOccupied: true,
      });
    } else if (creature.assignedStationId !== null) {
      onSwitchCreatureStation(creature.instanceId, station.stationId);
    } else {
      onAssignCreature(creature.instanceId, station.stationId);
    }
    setActiveStationPickerId(null);
  };

  const handleSelectStationForCreature = (
    creature: InventoryCreatureEntryV8,
    station: WorkStationStatusEntry
  ) => {
    if (!station.unlocked || creature.assignedStationId === station.stationId) {
      return;
    }
    if (station.occupied) {
      onSwitchCreatureStation(creature.instanceId, station.stationId, {
        allowReplaceOccupied: true,
      });
    } else if (creature.assignedStationId !== null) {
      onSwitchCreatureStation(creature.instanceId, station.stationId);
    } else {
      onAssignCreature(creature.instanceId, station.stationId);
    }
    setActiveCreaturePickerId(null);
  };

  const renderWorkStationCard = (station: WorkStationStatusEntry) => {
    const isPickerOpen = activeStationPickerId === station.stationId;
    const eligibleWorkers = snapshot.creatures.filter(
      (creature) => creature.assignedStationId !== station.stationId
    );

    return (
      <article
        key={station.stationId}
        data-work-station-id={station.stationId}
        data-station-unlocked={station.unlocked ? 'true' : 'false'}
        data-station-occupied={station.occupied ? 'true' : 'false'}
        className={`rounded-2xl border-2 p-3 flex flex-col gap-2.5 ${
          !station.unlocked
            ? 'bg-[#E8DFCE]/55 border-[#271D19]/15'
            : station.occupied
            ? 'bg-[#D7EFE1]/65 border-[#271D19]/30'
            : 'bg-[#EFE7D6]/80 border-[#271D19]/25'
        }`}
      >
        {/* Station Top Row */}
        <div className="flex items-start gap-3">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#271D19] text-[#271D19]"
            style={{
              backgroundColor: station.unlocked ? station.palettePrimary : '#D2C8B6',
            }}
            aria-hidden="true"
          >
            {station.unlocked ? (
              renderStationIcon(station.iconKey, 'h-5 w-5')
            ) : (
              <Lock className="h-4.5 w-4.5 text-[#5D4C42]" />
            )}
          </span>

          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
            <p className="text-sm font-extrabold text-[#271D19] truncate">
              {station.name}
            </p>
            <p
              className={`text-xs font-bold tabular-nums truncate ${
                !station.unlocked
                  ? 'text-[#5D4C42]'
                  : station.occupied
                  ? 'text-[#3B732B]'
                  : 'text-[#6A574A]'
              }`}
            >
              {!station.unlocked ? (
                <span>
                  Locked · Requires {station.unlockRequirementCollections}{' '}
                  {station.unlockRequirementCollections === 1
                    ? 'collection'
                    : 'collections'}{' '}
                  ({station.currentCollections}/{station.unlockRequirementCollections})
                </span>
              ) : station.occupied && station.worker ? (
                <span>
                  Active · {station.worker.name} ·{' '}
                  {station.isAffinityMatch ? 'Matches affinity' : 'Off-affinity'}
                </span>
              ) : (
                <span>Unlocked · Empty slot</span>
              )}
            </p>
            <p className="text-xs font-medium text-[#43362F] leading-snug">
              {station.description}
            </p>
          </div>
        </div>

        {/* Occupied Worker Summary */}
        {station.unlocked && station.worker && (
          <div className="rounded-xl bg-[#FAF6EE]/90 border border-[#271D19]/18 p-2.5 flex items-center gap-2.5">
            <div className="h-12 w-12 shrink-0 rounded-xl border-2 border-[#271D19] bg-[#D7EFE1] overflow-hidden flex items-center justify-center">
              <svg viewBox="0 0 110 92" className="w-full h-full" aria-hidden="true">
                <ellipse cx="55" cy="77" rx="36" ry="10" fill="#7BB661" />
                <CreatureVisual creatureId={station.worker.speciesId} cx={55} cy={75} />
              </svg>
            </div>
            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
              <p className="text-xs font-extrabold text-[#271D19] truncate">
                {station.worker.name}
                {station.worker.name !== station.worker.speciesName && (
                  <span className="font-semibold text-[#5D4C42]">
                    {' '}
                    ({station.worker.speciesName})
                  </span>
                )}
              </p>
              <p className="text-[11px] font-semibold text-[#5D4C42] truncate tabular-nums">
                <span>Bond Lv{station.worker.bondLevel}</span>
                <span aria-hidden="true"> · </span>
                <span>
                  {station.worker.careReady ? 'Care Ready' : 'Refreshes Next Batch'}
                </span>
                <span aria-hidden="true"> · </span>
                <span>Native: {station.worker.nativeAffinityName}</span>
              </p>
            </div>
          </div>
        )}

        {/* Station Actions */}
        {station.unlocked && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleStationPicker(station.stationId)}
              aria-expanded={isPickerOpen}
              aria-label={
                station.occupied
                  ? `Switch worker at ${station.name}`
                  : `Assign worker to ${station.name}`
              }
              className={`flex-1 min-w-[140px] min-h-[44px] px-3 rounded-xl border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1.5 active:translate-y-[1px] active:shadow-none transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19] ${
                station.occupied
                  ? 'bg-[#FAF6EE] text-[#271D19] hover:bg-[#EFE7D6]'
                  : 'bg-[#FFD15C] text-[#271D19] hover:bg-[#F7C548]'
              }`}
            >
              {station.occupied ? (
                <>
                  <ArrowRightLeft className="h-4 w-4 shrink-0" />
                  <span>{isPickerOpen ? 'Close Picker' : 'Switch Worker'}</span>
                </>
              ) : (
                <>
                  <Users className="h-4 w-4 shrink-0" />
                  <span>{isPickerOpen ? 'Close Picker' : 'Assign Worker'}</span>
                </>
              )}
            </button>

            {station.occupied && station.worker && (
              <button
                type="button"
                onClick={() => {
                  onUnassignCreature(station.worker!.instanceId);
                  setActiveStationPickerId(null);
                }}
                aria-label={`Unassign ${station.worker.speciesName} from ${station.name}`}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#EFE7D6] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
              >
                Unassign
              </button>
            )}
          </div>
        )}

        {/* Inline Worker Selector inside Station Card */}
        {station.unlocked && isPickerOpen && (
          <div
            data-station-picker={station.stationId}
            className="rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/25 p-2.5 flex flex-col gap-2"
          >
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#5D4C42]">
              {station.occupied && station.worker
                ? `Select replacement for ${station.worker.name}`
                : `Choose a creature for ${station.name}`}
            </p>

            {snapshot.totalOwnedCount === 0 ? (
              <p className="text-xs font-medium text-[#5D4C42] py-1">
                Collect a creature from a ranch plot first to assign it here.
              </p>
            ) : eligibleWorkers.length === 0 ? (
              <p className="text-xs font-medium text-[#5D4C42] py-1">
                All owned creatures are already assigned to this station.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {eligibleWorkers.map((candidate) => {
                  const candidateMatchesStation =
                    candidate.nativeAffinity === station.nativeAffinity;
                  const fromLabel =
                    candidate.assignedStationId !== null
                      ? `Currently at ${formatWorkStationDisplayName(candidate.assignedStationId)}`
                      : 'Unassigned';

                  return (
                    <div
                      key={candidate.instanceId}
                      className="rounded-xl bg-[#EFE7D6]/75 border border-[#271D19]/20 px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[#271D19] truncate">
                          {candidate.name}
                          {candidate.name !== candidate.speciesName && (
                            <span className="font-semibold text-[#5D4C42]">
                              {' '}
                              ({candidate.speciesName})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] font-medium text-[#5D4C42] truncate tabular-nums">
                          <span>Bond Lv{candidate.bondLevel}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{fromLabel}</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {candidateMatchesStation
                              ? 'Matches affinity'
                              : `Native: ${candidate.nativeAffinityName}`}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectWorkerForStation(candidate, station)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#F7C548] active:scale-[0.98] whitespace-nowrap shrink-0"
                      >
                        {station.occupied
                          ? 'Replace'
                          : candidate.assignedStationId !== null
                          ? 'Move here'
                          : 'Assign'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  const renderCreatureCard = (creature: InventoryCreatureEntryV8) => {
    const isAssigned = creature.assignedStationId !== null;
    const stationLabel = formatWorkStationDisplayName(creature.assignedStationId);
    const isPickerOpen = activeCreaturePickerId === creature.instanceId;
    const isEditingNickname = editingNicknameId === creature.instanceId;
    const hasCustomNickname = creature.name !== creature.speciesName;
    const tendFeedback =
      recentTend?.creatureInstanceId === creature.instanceId ? recentTend : null;

    const targetStations = snapshot.stations.filter(
      (station) => station.stationId !== creature.assignedStationId
    );

    return (
      <div
        key={creature.instanceId}
        data-stable-creature-id={creature.instanceId}
        data-assignment-status={isAssigned ? 'assigned' : 'unassigned'}
        data-care-ready={creature.careReady ? 'true' : 'false'}
        className={`rounded-2xl border-2 p-3 flex flex-col gap-2.5 ${
          isAssigned
            ? 'bg-[#D7EFE1]/65 border-[#271D19]/30'
            : 'bg-[#EFE7D6]/75 border-[#271D19]/20'
        }`}
      >
        <div className="flex items-start gap-3">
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
              {creature.name}
            </p>
            <p className="text-xs font-bold text-[#5D4C42] truncate">
              <span>Species: {creature.speciesName}</span>
              <span aria-hidden="true"> · </span>
              <span>Affinity: {creature.nativeAffinityName}</span>
            </p>
            <p
              data-creature-care-status={creature.instanceId}
              className="text-xs font-bold text-[#2F6A62] truncate tabular-nums"
            >
              <span>Bond Lv{creature.bondLevel}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {creature.careCount} {creature.careCount === 1 ? 'Care' : 'Cares'}
              </span>
              <span aria-hidden="true"> · </span>
              <span className={creature.careReady ? 'text-[#2F6A62]' : 'text-[#6A574A]'}>
                {creature.careReady ? 'Care Ready' : 'Refreshes Next Batch'}
              </span>
            </p>
            <p
              className={`text-xs font-bold truncate tabular-nums ${
                isAssigned ? 'text-[#3B732B]' : 'text-[#5D4C42]'
              }`}
            >
              {isAssigned
                ? `Working · ${stationLabel} · ${
                    creature.isAffinityMatch ? 'Matches affinity' : 'Off-affinity'
                  }`
                : `Unassigned · From ${creature.sourcePlotLabel}`}
            </p>
          </div>
        </div>

        {/* Immediate Tend Confirmation */}
        {tendFeedback && (
          <div
            role="status"
            aria-live="polite"
            data-tend-feedback={creature.instanceId}
            className="rounded-xl bg-[#D7EFE1] border-2 border-[#271D19]/35 px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-[#271D19] tabular-nums"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3B732B]" />
            <span className="min-w-0 truncate">
              Tended {tendFeedback.creatureName} · Care {tendFeedback.careCount} · Bond Lv
              {tendFeedback.bondLevel}
              {tendFeedback.leveledUp ? ' · Bond Level Up!' : ''}
            </span>
          </div>
        )}

        {/* Action Row: Care, Rename, Station Assignment */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!creature.careReady}
            onClick={() => handleTend(creature)}
            data-tend-button={creature.instanceId}
            aria-label={
              creature.careReady
                ? `Tend ${creature.name} (${creature.speciesName})`
                : `${creature.name} care refreshes after completing the next harvest batch`
            }
            className={`min-h-[44px] px-3.5 rounded-xl border-2 text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19] ${
              creature.careReady
                ? 'bg-[#7CECD2] border-[#271D19] shadow-[0_2px_0_#271D19] text-[#271D19] hover:bg-[#69DFC4] active:translate-y-[1px] active:shadow-none'
                : 'bg-[#E8DFCE] border-[#271D19]/25 text-[#5D4C42] opacity-85 cursor-not-allowed'
            }`}
          >
            <Heart className="h-4 w-4 shrink-0" />
            <span>{creature.careReady ? 'Tend' : 'Tended · Next Batch'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleNicknameEditor(creature)}
            aria-expanded={isEditingNickname}
            data-rename-button={creature.instanceId}
            aria-label={`Rename ${creature.name} (${creature.speciesName})`}
            className="min-h-[44px] px-3 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#EFE7D6] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>{isEditingNickname ? 'Close Rename' : 'Rename'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleCreaturePicker(creature.instanceId)}
            aria-expanded={isPickerOpen}
            aria-label={
              isAssigned
                ? `Switch station for ${creature.name} (${creature.instanceId})`
                : `Assign ${creature.name} (${creature.instanceId}) to a Work Station`
            }
            className={`flex-1 min-w-[140px] min-h-[44px] px-3.5 rounded-xl border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold whitespace-nowrap inline-flex items-center justify-center gap-1.5 active:translate-y-[1px] active:shadow-none transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19] ${
              isAssigned
                ? 'bg-[#FAF6EE] text-[#271D19] hover:bg-[#EFE7D6]'
                : 'bg-[#FFD15C] text-[#271D19] hover:bg-[#F7C548]'
            }`}
          >
            {isAssigned ? (
              <>
                <ArrowRightLeft className="h-4 w-4 shrink-0" />
                <span>{isPickerOpen ? 'Close Stations' : 'Switch Station'}</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>{isPickerOpen ? 'Close Stations' : 'Assign to Station'}</span>
              </>
            )}
          </button>

          {isAssigned && (
            <button
              type="button"
              onClick={() => {
                onUnassignCreature(creature.instanceId);
                setActiveCreaturePickerId(null);
              }}
              aria-label={`Unassign ${creature.name} (${creature.instanceId})`}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#EFE7D6] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#271D19]"
            >
              Unassign
            </button>
          )}
        </div>

        {/* Inline Nickname Editor inside Creature Card */}
        {isEditingNickname && (
          <form
            onSubmit={(event) => handleSubmitNickname(event, creature)}
            data-nickname-editor={creature.instanceId}
            className="rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/25 p-2.5 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`nickname-input-${creature.instanceId}`}
                className="text-[11px] font-extrabold uppercase tracking-wide text-[#5D4C42]"
              >
                Creature Nickname
              </label>
              <span className="text-[11px] font-bold text-[#5D4C42] tabular-nums">
                {nicknameDraft.trim().length}/{CREATURE_NICKNAME_MAX_LENGTH}
              </span>
            </div>

            <input
              id={`nickname-input-${creature.instanceId}`}
              type="text"
              value={nicknameDraft}
              maxLength={CREATURE_NICKNAME_MAX_LENGTH}
              onChange={(event) => {
                setNicknameDraft(event.target.value);
                if (nicknameError) {
                  setNicknameError(null);
                }
              }}
              placeholder={creature.speciesName}
              className="w-full min-h-[44px] px-3 rounded-xl bg-white border-2 border-[#271D19]/35 text-sm font-bold text-[#271D19] placeholder:text-[#7A6356] focus:border-[#271D19] focus:outline-none"
            />

            {nicknameError && (
              <p role="alert" className="text-xs font-bold text-[#9C3328]">
                {nicknameError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="min-h-[44px] px-3.5 rounded-xl bg-[#6EAD53] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#FAF6EE] hover:bg-[#5F9D45] active:translate-y-[1px] active:shadow-none whitespace-nowrap"
              >
                Save Name
              </button>

              {hasCustomNickname && (
                <button
                  type="button"
                  onClick={() => handleResetNickname(creature)}
                  data-reset-nickname-button={creature.instanceId}
                  className="min-h-[44px] px-3 rounded-xl bg-[#EFE7D6] border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#E5DAC3] whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span>Reset to Species</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setEditingNicknameId(null);
                  setNicknameDraft('');
                  setNicknameError(null);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/35 text-xs font-bold text-[#5D4C42] hover:bg-[#EFE7D6] whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Inline Station Picker inside Creature Card */}
        {isPickerOpen && (
          <div
            data-creature-station-picker={creature.instanceId}
            className="rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/25 p-2.5 flex flex-col gap-1.5"
          >
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#5D4C42]">
              Select Work Station
            </p>
            {targetStations.map((station) => {
              const matchesAffinity =
                creature.nativeAffinity === station.nativeAffinity;
              return (
                <div
                  key={station.stationId}
                  className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                    station.unlocked
                      ? 'bg-[#EFE7D6]/75 border-[#271D19]/20'
                      : 'bg-[#E8DFCE]/55 border-[#271D19]/12'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#271D19] truncate">
                      {station.name}
                    </p>
                    <p className="text-[11px] font-medium text-[#5D4C42] truncate tabular-nums">
                      {!station.unlocked ? (
                        <span>
                          Locked · {station.currentCollections}/
                          {station.unlockRequirementCollections} collected
                        </span>
                      ) : station.occupied && station.worker ? (
                        <span>
                          Occupied by {station.worker.name} ·{' '}
                          {matchesAffinity ? 'Matches affinity' : 'Off-affinity'}
                        </span>
                      ) : (
                        <span>
                          Empty ·{' '}
                          {matchesAffinity ? 'Matches affinity' : 'Off-affinity'}
                        </span>
                      )}
                    </p>
                  </div>

                  {station.unlocked ? (
                    <button
                      type="button"
                      onClick={() => handleSelectStationForCreature(creature, station)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-xs font-extrabold text-[#271D19] hover:bg-[#F7C548] active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      {station.occupied
                        ? 'Replace'
                        : isAssigned
                        ? 'Move here'
                        : 'Assign'}
                    </button>
                  ) : (
                    <span className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#5D4C42] whitespace-nowrap shrink-0">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Locked</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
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
              {subView === 'collection' ? 'Creature Collection' : 'Ranch Stable'}
            </h2>
            <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
              <span>
                {snapshot.unlockedStationCount}/{snapshot.totalStationCount} Stations
              </span>
              <span aria-hidden="true"> · </span>
              <span>{snapshot.assignedCount} Working</span>
              <span aria-hidden="true"> · </span>
              <span>{snapshot.unassignedCount} Resting</span>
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
                className={`min-h-[44px] px-2.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors ${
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
                className={`min-h-[44px] px-2.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors ${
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

          {/* Scrollable Work Stations + Stable Roster */}
          <div className="p-4 flex-1 min-h-0 flex flex-col gap-5 overflow-y-auto">
            {/* Work Stations Section */}
            <section
              aria-labelledby="stable-section-work-stations"
              className="flex flex-col gap-2.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id="stable-section-work-stations"
                  className="text-sm font-extrabold text-[#271D19]"
                >
                  Work Stations
                </h3>
                <span className="text-xs font-bold text-[#4B7E36] tabular-nums">
                  {snapshot.unlockedStationCount}/{snapshot.totalStationCount} Unlocked
                </span>
              </div>

              <p className="text-xs font-medium text-[#5D4C42] leading-snug">
                Assign one creature per unlocked station. Any species may work at any unlocked station, and total Stable capacity remains unlimited.
              </p>

              <div className="flex flex-col gap-2.5">
                {snapshot.stations.map(renderWorkStationCard)}
              </div>
            </section>

            {/* Owned Roster Sections */}
            {snapshot.totalOwnedCount === 0 ? (
              <div
                data-testid="stable-empty-state"
                className="rounded-2xl bg-[#EFE7D6]/65 border-2 border-[#271D19]/15 px-4 py-4 flex flex-col gap-1"
              >
                <p className="text-sm font-extrabold text-[#271D19]">
                  No creatures in your roster yet
                </p>
                <p className="text-xs font-medium text-[#5D4C42] leading-relaxed">
                  Collect emerged creatures from ranch plots to welcome them here and assign them to unlocked Work Stations.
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
                        Assigned Workers
                      </h3>
                      <span className="text-xs font-bold text-[#4B7E36] tabular-nums">
                        {snapshot.assignedCount}
                      </span>
                    </div>

                    {snapshot.assignedCreatures.length === 0 ? (
                      <p className="text-xs font-medium text-[#5D4C42] rounded-2xl bg-[#EFE7D6]/50 border-2 border-[#271D19]/12 px-3.5 py-3">
                        No creatures are currently assigned to a Work Station.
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
                        All owned creatures are currently working at stations.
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
