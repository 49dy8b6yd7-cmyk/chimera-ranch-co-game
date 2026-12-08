import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage4-test-'));

function transpileTsFile(relPath, outSubPath, rewrites = []) {
  const sourcePath = path.join(repoRoot, relPath);
  const sourceText = fs.readFileSync(sourcePath, 'utf8');
  let { outputText } = ts.transpileModule(sourceText, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      esModuleInterop: true,
    },
  });
  for (const [pattern, replacement] of rewrites) {
    outputText = outputText.replace(pattern, replacement);
  }
  const destPath = path.join(tmpDir, outSubPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, outputText, 'utf8');
  return destPath;
}

transpileTsFile('src/data/creatures.ts', 'data/creatures.mjs');
transpileTsFile('src/data/crops.ts', 'data/crops.mjs');
const saveStorePath = transpileTsFile('src/state/saveStore.ts', 'state/saveStore.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
]);

const store = await import(pathToFileURL(saveStorePath).href);

class MockStorage {
  constructor() {
    this.map = new Map();
    this.throwOnGet = false;
    this.throwOnSet = false;
  }
  getItem(key) {
    if (this.throwOnGet) throw new Error('storage read failed');
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    if (this.throwOnSet) throw new Error('QuotaExceededError');
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

const mockStorage = new MockStorage();
globalThis.window = { localStorage: mockStorage };

function resetMockStorage(initial = {}) {
  mockStorage.clear();
  mockStorage.throwOnGet = false;
  mockStorage.throwOnSet = false;
  for (const [key, value] of Object.entries(initial)) {
    mockStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
}

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (error) {
    console.error(`FAIL: ${name}`);
    console.error(error);
    failed += 1;
  }
}

function runCropCycle(save, plotId, cropId) {
  let current = store.preparePlotInSave(save, plotId).nextSave;
  current = store.plantCropInSave(current, plotId, cropId).nextSave;
  current = store.advancePlotGrowthInSave(current, plotId).nextSave;
  current = store.advancePlotGrowthInSave(current, plotId).nextSave;
  current = store.triggerPlotEmergenceInSave(current, plotId).nextSave;
  return store.executeAtomicHarvestTransaction(current, plotId);
}

// 1. Empty Creature Collection & Empty Stable State
runTest('Empty Creature Collection and Stable states reflect zero owned creatures cleanly', () => {
  resetMockStorage();
  const report = store.loadGameSaveWithReport();
  const snap = store.getStableSnapshot(report.save);

  assert.equal(snap.totalOwnedCount, 0);
  assert.equal(snap.assignedCount, 0);
  assert.equal(snap.unassignedCount, 0);
  assert.deepEqual(snap.creatures, []);
  assert.deepEqual(snap.assignedCreatures, []);
  assert.deepEqual(snap.unassignedCreatures, []);
  assert.equal(snap.canonicalStationId, 'ranch_stable');
  assert.equal(snap.canonicalStationLabel, 'Ranch Stable');
  assert.equal(snap.capacityLimit, null);
});

// 2. Individually Owned Creatures, Multiple of Same Species & Codex Separation
runTest('Tracks individual owned creatures across multiple of same species separately from Codex discovery', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runCropCycle(save, 'plot-02', 'convergence_sprout').nextSave;
  save = runCropCycle(save, 'plot-03', 'mandrake_root').nextSave;

  const snap = store.getStableSnapshot(save);
  assert.equal(snap.totalOwnedCount, 3);
  assert.equal(snap.unassignedCount, 3);
  assert.equal(snap.assignedCount, 0);

  const convergenceOwned = snap.creatures.filter((c) => c.speciesId === 'convergence_creature');
  assert.equal(convergenceOwned.length, 2);
  assert.notEqual(convergenceOwned[0].instanceId, convergenceOwned[1].instanceId);
  assert.equal(convergenceOwned[0].sourcePlotLabel, 'Plot 01');
  assert.equal(convergenceOwned[1].sourcePlotLabel, 'Plot 02');
  assert.equal(save.codex.convergence_creature.unlocked, true);
  assert.equal(save.codex.convergence_creature.timesCollected, 2);

  // Discovering a species in Codex alone never creates an owned creature
  const codexOnly = {
    ...save,
    ownedCreatures: [],
    stableAssignments: [],
  };
  const codexOnlySnap = store.getStableSnapshot(codexOnly);
  assert.equal(codexOnly.codex.convergence_creature.unlocked, true);
  assert.equal(codexOnly.codex.mandrake_grunt.unlocked, true);
  assert.equal(codexOnlySnap.totalOwnedCount, 0);
  assert.deepEqual(codexOnlySnap.creatures, []);
});

// 3. Assign, Unassign, Preserve Ownership & Persist Across Reload
runTest('Assigning and unassigning creatures updates Stable immediately, preserves ownership, and persists across reload', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runCropCycle(save, 'plot-02', 'mandrake_root').nextSave;

  const firstId = save.ownedCreatures[0].instanceId;
  const secondId = save.ownedCreatures[1].instanceId;
  const preAssignBalance = save.ranchResourceBalance;
  const preAssignSeeds = { ...save.inventory.seeds };
  const preAssignPlots = JSON.stringify(save.plots);

  // Assign first creature to canonical Ranch Stable
  const assignRes = store.assignOwnedCreatureToStation(
    save,
    firstId,
    store.CANONICAL_STABLE_STATION_ID
  );
  assert.ok(assignRes?.ok);
  save = assignRes.save;

  let snap = store.getStableSnapshot(save);
  assert.equal(snap.assignedCount, 1);
  assert.equal(snap.unassignedCount, 1);
  assert.equal(snap.totalOwnedCount, 2);
  assert.equal(snap.assignedCreatures[0].instanceId, firstId);
  assert.equal(snap.assignedCreatures[0].assignedStationId, 'ranch_stable');
  assert.equal(store.formatStationDisplayName('ranch_stable'), 'Ranch Stable');
  assert.equal(snap.unassignedCreatures[0].instanceId, secondId);

  // Organizational-only guarantee: resource balance, seeds, and plots remain untouched
  assert.equal(save.ranchResourceBalance, preAssignBalance);
  assert.deepEqual(save.inventory.seeds, preAssignSeeds);
  assert.equal(JSON.stringify(save.plots), preAssignPlots);

  // Reload persistence preserves assignment
  const reloadedAssigned = store.loadGameSaveWithReport();
  assert.equal(reloadedAssigned.status, 'loaded');
  assert.equal(reloadedAssigned.save.stableAssignments.length, 1);
  assert.equal(reloadedAssigned.save.ownedCreatures[0].assignedStationId, 'ranch_stable');

  // Unassign first creature -> ownership fully preserved
  const unassignRes = store.unassignOwnedCreatureFromStation(reloadedAssigned.save, firstId);
  assert.ok(unassignRes?.ok);
  save = unassignRes.save;

  snap = store.getStableSnapshot(save);
  assert.equal(snap.assignedCount, 0);
  assert.equal(snap.unassignedCount, 2);
  assert.equal(snap.totalOwnedCount, 2);
  assert.ok(snap.creatures.some((c) => c.instanceId === firstId && c.assignedStationId === null));

  // Reload persistence preserves unassignment & ownership
  const reloadedUnassigned = store.loadGameSaveWithReport();
  assert.equal(reloadedUnassigned.status, 'loaded');
  assert.equal(reloadedUnassigned.save.stableAssignments.length, 0);
  assert.equal(reloadedUnassigned.save.ownedCreatures.length, 2);
});

// 4. Reject Duplicate, Unowned & Simultaneous Multi-Location Assignments
runTest('Rejects duplicate assignments, unowned creature assignments, and simultaneous multiple assignments', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  const ownedId = save.ownedCreatures[0].instanceId;

  // Reject unowned creature
  assert.equal(
    store.assignOwnedCreatureToStation(save, 'non-existent-creature', store.CANONICAL_STABLE_STATION_ID),
    null
  );
  // Reject blank station
  assert.equal(store.assignOwnedCreatureToStation(save, ownedId, '   '), null);

  // Valid assignment
  const assign1 = store.assignOwnedCreatureToStation(save, ownedId, store.CANONICAL_STABLE_STATION_ID);
  assert.ok(assign1?.ok);
  save = assign1.save;

  // Reject duplicate or simultaneous second location assignment
  assert.equal(
    store.assignOwnedCreatureToStation(save, ownedId, store.CANONICAL_STABLE_STATION_ID),
    null
  );
  assert.equal(store.assignOwnedCreatureToStation(save, ownedId, 'other_station'), null);
  assert.equal(save.stableAssignments.length, 1);

  // Validation rejects manually constructed duplicate/simultaneous assignments
  const corruptedDual = {
    ...save,
    stableAssignments: [
      ...save.stableAssignments,
      {
        assignmentId: 'dup-assign-2',
        creatureInstanceId: ownedId,
        stationId: 'other_station',
        assignedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  };
  assert.equal(store.validateSaveCandidate(corruptedDual), false);
});

// 5. Unlimited Stable Capacity (Large Collection Support)
runTest('Stable supports large collections with no restrictive capacity limit', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  for (let i = 0; i < 25; i += 1) {
    save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
    const latestOwned = save.ownedCreatures[save.ownedCreatures.length - 1];
    const assignRes = store.assignOwnedCreatureToStation(
      save,
      latestOwned.instanceId,
      store.CANONICAL_STABLE_STATION_ID
    );
    assert.ok(assignRes?.ok);
    save = assignRes.save;
  }

  const snap = store.getStableSnapshot(save);
  assert.equal(snap.capacityLimit, null);
  assert.equal(snap.totalOwnedCount, 25);
  assert.equal(snap.assignedCount, 25);
  assert.equal(snap.unassignedCount, 0);
  assert.equal(store.validateSaveCandidate(save), true);
});

// 6. Legacy Migrations & Damaged-Save Recovery Compatibility
runTest('Preserves ownership and stable assignments across migrations and damaged-save recovery', () => {
  const base = store.createDefaultSave();
  const v6WithAssigned = {
    ...base,
    schemaVersion: 6,
    ranchResourceBalance: 10,
    inventory: {
      ...base.inventory,
      ranchResource: 10,
    },
    collectedCreatures: [
      {
        recordId: 'rec-v6',
        creatureId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        rewardAmount: 10,
        collectedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    ownedCreatures: [
      {
        instanceId: 'owned-v6-1',
        speciesId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      {
        assignmentId: 'assign-v6-1',
        creatureInstanceId: 'owned-v6-1',
        stationId: 'ranch_stable',
        assignedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    codex: {
      ...base.codex,
      convergence_creature: {
        ...base.codex.convergence_creature,
        unlocked: true,
        timesCollected: 1,
        firstCollectedAt: '2026-01-01T00:00:00.000Z',
        lastCollectedAt: '2026-01-01T00:00:00.000Z',
      },
    },
    progression: {
      lifetimeSuccessfulCollections: 1,
      unlockedCropIds: ['convergence_sprout', 'mandrake_root'],
    },
  };

  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V6]: v6WithAssigned });
  const migrated = store.loadGameSaveWithReport();
  assert.equal(migrated.status, 'migrated');
  const snap = store.getStableSnapshot(migrated.save);
  assert.equal(snap.assignedCount, 1);
  assert.equal(snap.assignedCreatures[0].instanceId, 'owned-v6-1');

  // Corrupt primary v7 save recovers cleanly to backup with assignment intact
  resetMockStorage({
    [store.SAVE_STORAGE_KEY_V7]: '{corrupted-json',
    [store.SAVE_BACKUP_KEY_V7]: migrated.save,
  });
  const recovery = store.loadGameSaveWithReport();
  assert.equal(recovery.status, 'recoverable_from_backup');
  assert.ok(recovery.backupSave);
  assert.equal(store.getStableSnapshot(recovery.backupSave).assignedCount, 1);
});

console.log(`\nStage 4 Test Summary: ${passed} passed, ${failed} failed`);
fs.rmSync(tmpDir, { recursive: true, force: true });
if (failed > 0) {
  process.exit(1);
}
