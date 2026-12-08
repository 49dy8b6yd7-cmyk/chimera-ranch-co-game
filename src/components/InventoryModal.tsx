import React, { useEffect, useMemo, useState } from 'react';
import {
  Backpack,
  Flame,
  Lock,
  Mountain,
  PackageOpen,
  Shield,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import type { ChimeraRanchSaveV8 } from '../types/ranch';
import { formatWorkStationDisplayName, getInventorySnapshotV8 } from '../state/saveV8Store';
import { CreatureVisual } from './CreatureVisual';

function renderMaterialIcon(iconKey?: string) {
  switch (iconKey) {
    case 'sparkles':
      return <Sparkles className="h-4.5 w-4.5 text-[#271D19]" />;
    case 'mountain':
      return <Mountain className="h-4.5 w-4.5 text-[#271D19]" />;
    case 'shield':
      return <Shield className="h-4.5 w-4.5 text-[#271D19]" />;
    case 'flame':
      return <Flame className="h-4.5 w-4.5 text-[#271D19]" />;
    default:
      return <PackageOpen className="h-4.5 w-4.5 text-[#271D19]" />;
  }
}

type InventoryCategoryFilter = 'all' | 'seeds' | 'materials' | 'creatures' | 'resources';

interface InventoryModalProps {
  isOpen: boolean;
  saveState: ChimeraRanchSaveV8;
  onClose?: () => void;
}

const FILTER_TABS: ReadonlyArray<{ id: InventoryCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'seeds', label: 'Seeds' },
  { id: 'materials', label: 'Materials' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'resources', label: 'Resources' },
];

export const InventoryModal: React.FC<InventoryModalProps> = ({
  isOpen,
  saveState,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<InventoryCategoryFilter>('all');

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

  const snapshot = useMemo(() => getInventorySnapshotV8(saveState), [saveState]);

  if (!isOpen) {
    return null;
  }

  const showSeeds = activeCategory === 'all' || activeCategory === 'seeds';
  const showMaterials = activeCategory === 'all' || activeCategory === 'materials';
  const showCreatures = activeCategory === 'all' || activeCategory === 'creatures';
  const showResources = activeCategory === 'all' || activeCategory === 'resources';

  return (
    <section
      aria-labelledby="inventory-title"
      className="w-full max-w-2xl h-full flex flex-col rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_4px_0_#271D19] overflow-hidden"
    >
      {/* Inventory Header */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-[#271D19]/15 bg-[#EFE7D6] shrink-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9CE4C4] border-2 border-[#271D19] text-[#271D19]">
            <Backpack className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2
              id="inventory-title"
              className="text-sm sm:text-base font-extrabold text-[#271D19] truncate"
            >
              Ranch Inventory
            </h2>
            <p className="text-[11px] sm:text-xs font-medium text-[#5D4C42] truncate tabular-nums">
              <span>{snapshot.totalSeedCount} Seeds</span>
              <span aria-hidden="true"> · </span>
              <span>{snapshot.totalMaterialCount} Materials</span>
              <span aria-hidden="true"> · </span>
              <span>{snapshot.totalOwnedCreatures} Creatures</span>
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ranch Inventory"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] text-[#271D19] hover:bg-[#E5DAC3] active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Inventory categories"
          className="px-3 sm:px-4 py-2 border-b border-[#271D19]/12 bg-[#F5EFE2] flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(tab.id)}
                className={`min-h-[44px] px-3 rounded-xl border-2 text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942] ${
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

        {/* Scrollable Category Sections */}
        <div className="p-3 sm:p-4 flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto">
          {/* 1. Seeds */}
          {showSeeds && (
            <section aria-labelledby="inventory-section-seeds" className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id="inventory-section-seeds"
                  className="text-sm font-extrabold text-[#271D19]"
                >
                  Seeds
                </h3>
                <span className="text-xs font-bold text-[#5D4C42] tabular-nums">
                  {snapshot.totalSeedCount} total
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {snapshot.seeds.map((seed) => (
                  <div
                    key={seed.cropId}
                    data-inventory-seed={seed.cropId}
                    className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-3 py-2.5 ${
                      seed.unlocked
                        ? 'bg-[#EFE7D6]/75 border-[#271D19]/20'
                        : 'bg-[#E8DFCE]/55 border-[#271D19]/15'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#271D19]"
                        style={{
                          backgroundColor: seed.unlocked ? seed.palettePrimary : '#D2C8B6',
                        }}
                        aria-hidden="true"
                      >
                        {seed.unlocked ? (
                          <Sprout className="h-4.5 w-4.5 text-[#271D19]" />
                        ) : (
                          <Lock className="h-4 w-4 text-[#5D4C42]" />
                        )}
                      </span>

                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#271D19] truncate">
                          {seed.name}
                        </p>
                        <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                          {seed.unlocked ? (
                            <>
                              <span>Unlocked</span>
                              {seed.starterSeedGranted && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>Starter seed claimed</span>
                                </>
                              )}
                            </>
                          ) : (
                            <span>
                              Locked · Unlocks at {seed.unlockRequirementCollections}{' '}
                              {seed.unlockRequirementCollections === 1 ? 'collection' : 'collections'}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className="text-base font-extrabold text-[#271D19] tabular-nums leading-tight"
                        aria-label={`${seed.name} seed count: ${seed.quantity}`}
                      >
                        {seed.quantity}
                      </p>
                      <p className="text-[11px] font-semibold text-[#5D4C42]">
                        {seed.quantity === 1 ? 'seed' : 'seeds'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. Materials */}
          {showMaterials && (
            <section
              aria-labelledby="inventory-section-materials"
              className="flex flex-col gap-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id="inventory-section-materials"
                  className="text-sm font-extrabold text-[#271D19]"
                >
                  Materials
                </h3>
                <span className="text-xs font-bold text-[#5D4C42] tabular-nums">
                  {snapshot.totalMaterialCount} stored
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {snapshot.materials.map((material) => {
                  const hasStock = material.quantity > 0;
                  return (
                    <div
                      key={material.materialId}
                      data-inventory-material={material.materialId}
                      className={`flex items-center justify-between gap-2.5 rounded-2xl border-2 px-3 py-2.5 ${
                        hasStock
                          ? 'bg-[#EFE7D6]/85 border-[#271D19]/25'
                          : 'bg-[#E8DFCE]/55 border-[#271D19]/15'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#271D19]"
                          style={{
                            backgroundColor: hasStock
                              ? material.palettePrimary ?? '#EFE7D6'
                              : '#D2C8B6',
                          }}
                          aria-hidden="true"
                        >
                          {renderMaterialIcon(material.iconKey)}
                        </span>

                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#271D19] truncate">
                            {material.name}
                          </p>
                          <p className="text-[11px] font-medium text-[#5D4C42] truncate">
                            {material.sourceStationName ?? 'Stored material'}
                          </p>
                        </div>
                      </div>

                      <p
                        className="text-base font-extrabold text-[#271D19] tabular-nums shrink-0"
                        aria-label={`${material.name} count: ${material.quantity}`}
                      >
                        {material.quantity}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Creatures (Individually Owned Instances — Separate from Codex Discoveries) */}
          {showCreatures && (
            <section
              aria-labelledby="inventory-section-creatures"
              className="flex flex-col gap-2.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id="inventory-section-creatures"
                  className="text-sm font-extrabold text-[#271D19]"
                >
                  Creatures
                </h3>
                <span className="text-xs font-bold text-[#5D4C42] tabular-nums">
                  {snapshot.totalOwnedCreatures} owned
                </span>
              </div>

              <p className="text-xs font-medium text-[#5D4C42] leading-snug">
                Individual companions owned by your ranch. Codex entries record species discovery separately.
              </p>

              {snapshot.creatures.length === 0 ? (
                <div className="rounded-2xl bg-[#EFE7D6]/55 border-2 border-[#271D19]/15 px-3.5 py-3">
                  <p className="text-xs font-extrabold text-[#271D19]">
                    No creatures owned yet
                  </p>
                  <p className="text-xs font-medium text-[#5D4C42] leading-relaxed mt-0.5">
                    Tend a ranch plot until a creature emerges and collect it to record an individual companion here.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {snapshot.creatures.map((creature) => (
                    <div
                      key={creature.instanceId}
                      data-owned-creature-id={creature.instanceId}
                      className="flex items-center gap-3 rounded-2xl bg-[#EFE7D6]/75 border-2 border-[#271D19]/20 p-3"
                    >
                      <div className="h-16 w-16 shrink-0 rounded-2xl border-2 border-[#271D19] bg-[#D7EFE1] overflow-hidden flex items-center justify-center">
                        <svg viewBox="0 0 110 92" className="w-full h-full" aria-hidden="true">
                          <ellipse cx="55" cy="77" rx="36" ry="10" fill="#7BB661" />
                          <CreatureVisual creatureId={creature.speciesId} cx={55} cy={75} />
                        </svg>
                      </div>

                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <p className="text-sm font-extrabold text-[#271D19] truncate">
                          {creature.name}
                        </p>
                        <p className="text-xs font-bold text-[#4B7E36] truncate tabular-nums">
                          <span>Species: {creature.speciesName}</span>
                          <span aria-hidden="true"> · </span>
                          <span>Bond Lv{creature.bondLevel}</span>
                        </p>
                        <p className="text-xs font-medium text-[#5D4C42] truncate tabular-nums">
                          <span>From {creature.sourcePlotLabel}</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {creature.assignedStationId
                              ? `Assigned: ${formatWorkStationDisplayName(creature.assignedStationId)}`
                              : 'Unassigned'}
                          </span>
                        </p>
                        <p className="text-xs font-medium text-[#43362F] leading-snug mt-0.5">
                          {creature.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. Resources */}
          {showResources && (
            <section
              aria-labelledby="inventory-section-resources"
              className="flex flex-col gap-2.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  id="inventory-section-resources"
                  className="text-sm font-extrabold text-[#271D19]"
                >
                  Resources
                </h3>
                <span className="text-xs font-bold text-[#5D4C42] tabular-nums">
                  {snapshot.resources.balance} {snapshot.resources.name}
                </span>
              </div>

              <div
                data-inventory-resource="ranch_resource"
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#D7EFE1]/65 border-2 border-[#271D19]/25 px-3.5 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7CECD2] border-2 border-[#271D19]"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 16 16" className="h-4.5 w-4.5" fill="none">
                      <polygon
                        points="8,1.5 14,8 8,14.5 2,8"
                        fill="#FFD15C"
                        stroke="#271D19"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#271D19] truncate">
                      {snapshot.resources.name}
                    </p>
                    <p className="text-xs font-medium text-[#5D4C42] leading-snug">
                      Awarded +10 on each successful creature collection.
                    </p>
                  </div>
                </div>

                <p
                  className="text-lg font-extrabold text-[#271D19] tabular-nums shrink-0"
                  aria-label={`${snapshot.resources.name} balance: ${snapshot.resources.balance}`}
                >
                  {snapshot.resources.balance}
                </p>
              </div>
            </section>
          )}
        </div>
    </section>
  );
};
