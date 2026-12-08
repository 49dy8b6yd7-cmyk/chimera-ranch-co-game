import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase3-m2-test-'));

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
transpileTsFile('src/data/materials.ts', 'data/materials.mjs');
transpileTsFile('src/data/stations.ts', 'data/stations.mjs');
transpileTsFile('src/state/saveStore.ts', 'state/saveStore.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
]);
const saveV8Path = transpileTsFile('src/state/saveV8Store.ts', 'state/saveV8Store.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
  [/from ['"]\.\.\/data\/materials['"]/g, "from '../data/materials.mjs'"],
  [/from ['"]\.\.\/data\/stations['"]/g, "from '../data/stations.mjs'"],
  [/from ['"]\.\/saveStore['"]/g, "from './saveStore.mjs'"],
]);

const storeV7 = await import(pathToFileURL(path.join(tmpDir, 'state/saveStore.mjs')).href);
const storeV8 = await import(pathToFileURL(saveV8Path).href);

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
  mockStorage.throwOnGet = false;
  mockStorage.throwOnSet = false;
  mockStorage.clear();
  for (const [k, v] of Object.entries(initial)) {
    mockStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
}

function runV8HarvestCycle(save, plotId, cropId) {
  const prep = storeV8.preparePlotInV8Save(save, plotId);
  assert.equal(prep.ok, true);
  const plant = storeV8.plantCropInV8Save(prep.nextSave, plotId, cropId);
  assert.equal(plant.ok, true);
  const g1 = storeV8.advancePlotGrowthInV8Save(plant.nextSave, plotId);
  assert.equal(g1.ok, true);
  const g2 = storeV8.advancePlotGrowthInV8Save(g1.nextSave, plotId);
  assert.equal(g2.ok, true);
  const emerge = storeV8.triggerPlotEmergenceInV8Save(g2.nextSave, plotId);
  assert.equal(emerge.ok, true);
  const harvest = storeV8.executeAtomicHarvestTransactionV8(emerge.nextSave, plotId);
  assert.equal(harvest.ok, true);
  return harvest;
}

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

// =========================================================================
// 1. STATION UNLOCK PROGRESSION (0 / 1 / 3 / 6) & PERMANENCE
// =========================================================================

runTest('Work Stations unlock deterministically at lifetime collection thresholds 0, 1, 3, and 6', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  assert.equal(save.schemaVersion, 8);

  // At 0 collections: Convergence Anchor unlocked; Earthwork (1), Hearthkeeping (3), Embercraft (6) locked
  let snap = storeV8.getStableSnapshotV8(save);
  assert.equal(snap.stations.length, 4);
  assert.equal(snap.unlockedStationCount, 1);
  assert.deepEqual(
    snap.stations.map((s) => [s.stationId, s.unlocked, s.unlockRequirementCollections]),
    [
      ['convergence_anchor', true, 0],
      ['earthwork', false, 1],
      ['hearthkeeping', false, 3],
      ['embercraft', false, 6],
    ]
  );

  // Collection #1 -> Earthwork Terrace unlocks
  save = runV8HarvestCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  snap = storeV8.getStableSnapshotV8(save);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 1);
  assert.equal(snap.unlockedStationCount, 2);
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'earthwork'), true);
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'hearthkeeping'), false);

  // Collection #2 & #3 -> Hearthkeeping Nook unlocks at 3
  save = runV8HarvestCycle(save, 'plot-02', 'mandrake_root').nextSave;
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'hearthkeeping'), false);
  save = runV8HarvestCycle(save, 'plot-03', 'mandrake_root').nextSave;
  snap = storeV8.getStableSnapshotV8(save);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 3);
  assert.equal(snap.unlockedStationCount, 3);
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'hearthkeeping'), true);
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'embercraft'), false);

  // Collections #4, #5, #6 -> Embercraft Forge unlocks at 6
  save = runV8HarvestCycle(save, 'plot-04', 'hearthgrain').nextSave;
  save = runV8HarvestCycle(save, 'plot-01', 'hearthgrain').nextSave;
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'embercraft'), false);
  save = runV8HarvestCycle(save, 'plot-02', 'hearthgrain').nextSave;

  snap = storeV8.getStableSnapshotV8(save);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 6);
  assert.equal(snap.unlockedStationCount, 4);
  assert.equal(snap.stations.every((s) => s.unlocked), true);

  // Permanent unlock persists across reload
  const reloaded = storeV8.loadV8SaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.equal(storeV8.getStableSnapshotV8(reloaded.save).unlockedStationCount, 4);
});

// =========================================================================
// 2. ASSIGNMENT, SPECIES FLEXIBILITY, LOCKED/OCCUPIED GUARDS, UNLIMITED ROSTER
// =========================================================================

runTest('Assigns native and non-native species to unlocked stations, rejects locked/occupied/unowned, and keeps unlimited roster', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;

  // Harvest 6 creatures across all unlocked tiers plus 1 Imp Sprout = 7 owned creatures
  save = runV8HarvestCycle(save, 'plot-01', 'convergence_sprout').nextSave; // #1 conv
  const conv1 = save.ownedCreatures[0].instanceId;

  // Before 3 collections: hearthkeeping is still locked -> reject assignment
  assert.equal(storeV8.isWorkStationUnlockedInSave(save, 'hearthkeeping'), false);
  const lockedAttempt = storeV8.assignCreatureToWorkStation(save, conv1, 'hearthkeeping');
  assert.equal(lockedAttempt.ok, false);
  assert.equal(lockedAttempt.errorReason, 'station_locked');
  assert.equal(lockedAttempt.nextSave.ownedCreatures[0].assignedStationId, null);

  // Unowned creature rejection
  const unownedAttempt = storeV8.assignCreatureToWorkStation(save, 'missing-id', 'convergence_anchor');
  assert.equal(unownedAttempt.ok, false);
  assert.equal(unownedAttempt.errorReason, 'creature_not_found');

  // Invalid station rejection
  const badStationAttempt = storeV8.assignCreatureToWorkStation(save, conv1, 'ranch_stable');
  assert.equal(badStationAttempt.ok, false);
  assert.equal(badStationAttempt.errorReason, 'invalid_station');

  // Unlock all 4 stations and gather 5 creatures (more than 4 station slots!)
  save = runV8HarvestCycle(save, 'plot-02', 'mandrake_root').nextSave; // #2 mandrake
  const mand1 = save.ownedCreatures[1].instanceId;
  save = runV8HarvestCycle(save, 'plot-03', 'mandrake_root').nextSave; // #3 mandrake
  const mand2 = save.ownedCreatures[2].instanceId;
  save = runV8HarvestCycle(save, 'plot-04', 'hearthgrain').nextSave; // #4 domovoi
  const dom1 = save.ownedCreatures[3].instanceId;
  save = runV8HarvestCycle(save, 'plot-01', 'hearthgrain').nextSave; // #5 domovoi
  save = runV8HarvestCycle(save, 'plot-02', 'hearthgrain').nextSave; // #6 domovoi
  save = runV8HarvestCycle(save, 'plot-03', 'cinderbud').nextSave; // #7 imp
  const imp1 = save.ownedCreatures[6].instanceId;

  // Non-native assignment allowed: assign mandrake_grunt (earthwork native) to convergence_anchor!
  const nonNativeRes = storeV8.assignCreatureToWorkStation(save, mand1, 'convergence_anchor');
  assert.equal(nonNativeRes.ok, true);
  save = nonNativeRes.nextSave;

  // Reject silent displacement when another creature tries assignCreatureToWorkStation on occupied convergence_anchor
  const occupiedReject = storeV8.assignCreatureToWorkStation(save, conv1, 'convergence_anchor');
  assert.equal(occupiedReject.ok, false);
  assert.equal(occupiedReject.errorReason, 'station_occupied');
  assert.equal(
    occupiedReject.nextSave.ownedCreatures.find((c) => c.instanceId === mand1)?.assignedStationId,
    'convergence_anchor'
  );

  // Reject assigning an already-assigned creature to a second station without explicit switch
  const doubleAssignReject = storeV8.assignCreatureToWorkStation(save, mand1, 'earthwork');
  assert.equal(doubleAssignReject.ok, false);
  assert.equal(doubleAssignReject.errorReason, 'creature_already_assigned');

  // Fill all 4 stations simultaneously (mixed native & off-affinity)
  save = storeV8.assignCreatureToWorkStation(save, conv1, 'earthwork').nextSave;
  save = storeV8.assignCreatureToWorkStation(save, dom1, 'hearthkeeping').nextSave;
  save = storeV8.assignCreatureToWorkStation(save, imp1, 'embercraft').nextSave;

  const snap = storeV8.getStableSnapshotV8(save);
  assert.equal(snap.totalOwnedCount, 7);
  assert.equal(snap.assignedCount, 4);
  assert.equal(snap.unassignedCount, 3);
  assert.equal(snap.capacityLimit, null);
  assert.equal(snap.maxActiveStations, 4);

  const anchorEntry = snap.stations.find((s) => s.stationId === 'convergence_anchor');
  const hearthEntry = snap.stations.find((s) => s.stationId === 'hearthkeeping');
  assert.equal(anchorEntry?.worker?.instanceId, mand1);
  assert.equal(anchorEntry?.isAffinityMatch, false);
  assert.equal(hearthEntry?.worker?.instanceId, dom1);
  assert.equal(hearthEntry?.isAffinityMatch, true);

  // Inventory snapshot reflects typed station display names cleanly
  const invSnap = storeV8.getInventorySnapshotV8(save);
  assert.equal(invSnap.totalOwnedCreatures, 7);
  assert.equal(
    storeV8.formatWorkStationDisplayName(
      invSnap.creatures.find((c) => c.instanceId === mand1)?.assignedStationId ?? null
    ),
    'Convergence Anchor'
  );
  assert.equal(
    invSnap.creatures.find((c) => c.instanceId === mand2)?.assignedStationId,
    null
  );
});

// =========================================================================
// 3. UNASSIGNMENT, ATOMIC SWITCHING, OCCUPIED SWAP, & ROLLBACK ON WRITE FAILURE
// =========================================================================

runTest('Unassigns cleanly, switches stations atomically (empty & explicit swap), and rolls back cleanly on write failure', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runV8HarvestCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runV8HarvestCycle(save, 'plot-02', 'mandrake_root').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;
  const c2 = save.ownedCreatures[1].instanceId;

  // Assign c1 -> convergence_anchor
  save = storeV8.assignCreatureToWorkStation(save, c1, 'convergence_anchor').nextSave;
  assert.equal(save.stableAssignments.length, 1);

  // Switch c1 from convergence_anchor -> empty earthwork atomically
  const switchEmpty = storeV8.switchCreatureWorkStation(save, c1, 'earthwork');
  assert.equal(switchEmpty.ok, true);
  assert.equal(switchEmpty.previousStationId, 'convergence_anchor');
  assert.equal(switchEmpty.targetStationId, 'earthwork');
  assert.equal(switchEmpty.displacedCreatureInstanceId, null);
  save = switchEmpty.nextSave;

  assert.equal(
    save.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId,
    'earthwork'
  );
  assert.equal(save.stableAssignments.length, 1);
  assert.equal(save.stableAssignments[0].stationId, 'earthwork');

  // Reject same-station no-op switch
  const sameStation = storeV8.switchCreatureWorkStation(save, c1, 'earthwork');
  assert.equal(sameStation.ok, false);
  assert.equal(sameStation.errorReason, 'no_op_same_station');

  // Put c2 on convergence_anchor
  save = storeV8.assignCreatureToWorkStation(save, c2, 'convergence_anchor').nextSave;

  // Try switching c1 into occupied convergence_anchor WITHOUT explicit replace flag -> MUST reject
  const noSilentReplace = storeV8.switchCreatureWorkStation(save, c1, 'convergence_anchor');
  assert.equal(noSilentReplace.ok, false);
  assert.equal(noSilentReplace.errorReason, 'station_occupied');

  // Simulated storage write failure during explicit swap -> MUST roll back cleanly
  mockStorage.throwOnSet = true;
  const failedSwap = storeV8.switchCreatureWorkStation(save, c1, 'convergence_anchor', {
    allowReplaceOccupied: true,
  });
  assert.equal(failedSwap.ok, false);
  assert.equal(failedSwap.errorReason, 'persistence_failed');
  assert.equal(
    failedSwap.nextSave.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId,
    'earthwork'
  );
  assert.equal(
    failedSwap.nextSave.ownedCreatures.find((c) => c.instanceId === c2)?.assignedStationId,
    'convergence_anchor'
  );
  mockStorage.throwOnSet = false;

  // Explicit swap WITH allowReplaceOccupied: true -> c1 moves to convergence_anchor, c2 becomes unassigned atomically
  const explicitSwap = storeV8.switchCreatureWorkStation(save, c1, 'convergence_anchor', {
    allowReplaceOccupied: true,
  });
  assert.equal(explicitSwap.ok, true);
  assert.equal(explicitSwap.displacedCreatureInstanceId, c2);
  save = explicitSwap.nextSave;

  assert.equal(
    save.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId,
    'convergence_anchor'
  );
  assert.equal(
    save.ownedCreatures.find((c) => c.instanceId === c2)?.assignedStationId,
    null
  );
  assert.equal(save.stableAssignments.length, 1);
  assert.equal(storeV8.validateV8SaveCandidate(save), true);

  // Rapid same-ms unassign -> assign -> switch maintains unique assignmentIds & valid save
  const u1 = storeV8.unassignCreatureFromWorkStation(save, c1);
  assert.equal(u1.ok, true);
  assert.equal(u1.nextSave.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId, null);
  assert.equal(u1.nextSave.progression.lifetimeSuccessfulCollections, 2);
  assert.equal(u1.nextSave.ownedCreatures.length, 2);

  const a2 = storeV8.assignCreatureToWorkStation(u1.nextSave, c1, 'convergence_anchor');
  assert.equal(a2.ok, true);
  const sw2 = storeV8.switchCreatureWorkStation(a2.nextSave, c1, 'earthwork');
  assert.equal(sw2.ok, true);
  assert.notEqual(
    a2.nextSave.stableAssignments[0].assignmentId,
    sw2.nextSave.stableAssignments[0].assignmentId
  );
  assert.equal(storeV8.validateV8SaveCandidate(sw2.nextSave), true);

  // Reload from localStorage preserves exact active station assignments
  const reloaded = storeV8.loadV8SaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.equal(
    reloaded.save.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId,
    'earthwork'
  );
  assert.equal(
    reloaded.save.ownedCreatures.find((c) => c.instanceId === c2)?.assignedStationId,
    null
  );
});

// =========================================================================
// 4. HARVEST ISOLATION & NO M3-M5 SCOPE LEAKAGE
// =========================================================================

runTest('M2 v8 harvests preserve +10 resource, renewable seeds, initial creature fields, and activate M4 production only for assigned workers', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;

  // Harvest #1 with 0 workers assigned: materials remain empty, resource +10, careReady=true
  const h1 = runV8HarvestCycle(save, 'plot-01', 'convergence_sprout');
  save = h1.nextSave;
  const workerId = h1.ownedCreature.instanceId;
  assert.equal(h1.ownedCreature.careCount, 0);
  assert.equal(h1.ownedCreature.careReady, true);
  assert.equal(h1.ownedCreature.workCycleCounter, 0);
  assert.deepEqual(save.inventory.materials, {});

  save = storeV8.assignCreatureToWorkStation(save, workerId, 'convergence_anchor').nextSave;

  // Subsequent harvest #2 while worker is active triggers 1 production cycle (+2 Aether Dust) and preserves +10 resource & careCount=0
  save = runV8HarvestCycle(save, 'plot-02', 'mandrake_root').nextSave;
  const activeWorker = save.ownedCreatures.find((c) => c.instanceId === workerId);
  assert.equal(activeWorker?.assignedStationId, 'convergence_anchor');
  assert.equal(activeWorker?.careCount, 0);
  assert.equal(activeWorker?.careReady, true);
  assert.equal(activeWorker?.workCycleCounter, 1);
  assert.equal(save.inventory.materials.aether_dust, 2);
  assert.equal(save.ranchResourceBalance, 20);
  assert.equal(save.inventory.ranchResource, 20);
});

// =========================================================================
// 5. LEGACY MIGRATION -> LIVE V8 STATION OPERATIONS & RECOVERY
// =========================================================================

runTest('Migrated v7 save supports live v8 station switching/unassignment and corrupted v8 save recovers from backup', () => {
  resetMockStorage();
  let v7 = storeV7.loadGameSaveWithReport().save;
  // Harvest twice in v7 & assign both to legacy 'ranch_stable'
  const prep1 = storeV7.preparePlotInSave(v7, 'plot-01').nextSave;
  const plant1 = storeV7.plantCropInSave(prep1, 'plot-01', 'convergence_sprout').nextSave;
  const g1 = storeV7.advancePlotGrowthInSave(plant1, 'plot-01').nextSave;
  const g2 = storeV7.advancePlotGrowthInSave(g1, 'plot-01').nextSave;
  const em1 = storeV7.triggerPlotEmergenceInSave(g2, 'plot-01').nextSave;
  v7 = storeV7.executeAtomicHarvestTransaction(em1, 'plot-01').nextSave;

  const prep2 = storeV7.preparePlotInSave(v7, 'plot-02').nextSave;
  const plant2 = storeV7.plantCropInSave(prep2, 'plot-02', 'mandrake_root').nextSave;
  const g21 = storeV7.advancePlotGrowthInSave(plant2, 'plot-02').nextSave;
  const g22 = storeV7.advancePlotGrowthInSave(g21, 'plot-02').nextSave;
  const em2 = storeV7.triggerPlotEmergenceInSave(g22, 'plot-02').nextSave;
  v7 = storeV7.executeAtomicHarvestTransaction(em2, 'plot-02').nextSave;

  v7 = storeV7.assignOwnedCreatureToStation(
    v7,
    v7.ownedCreatures[0].instanceId,
    'ranch_stable'
  ).save;
  v7 = storeV7.assignOwnedCreatureToStation(
    v7,
    v7.ownedCreatures[1].instanceId,
    'ranch_stable'
  ).save;

  // Boot live v8 loader against existing v7 localStorage
  const migratedReport = storeV8.loadV8SaveWithReport();
  assert.equal(migratedReport.status, 'migrated');
  assert.equal(migratedReport.migratedFromVersion, 7);
  let v8 = migratedReport.save;
  assert.equal(v8.ownedCreatures[0].assignedStationId, 'convergence_anchor');
  assert.equal(v8.ownedCreatures[1].assignedStationId, 'earthwork');
  // Original v7 storage key remains preserved untouched
  assert.ok(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7) !== null);

  // Unassign & cross-assign in v8, creating a valid v8 backup
  v8 = storeV8.unassignCreatureFromWorkStation(v8, v8.ownedCreatures[1].instanceId).nextSave;
  v8 = storeV8.switchCreatureWorkStation(v8, v8.ownedCreatures[0].instanceId, 'earthwork').nextSave;

  // Corrupt primary v8 save -> must preserve damaged snapshot and offer backup with earthwork assignment intact
  mockStorage.setItem(storeV8.SAVE_STORAGE_KEY_V8, '{"schemaVersion":8,"broken":true}');
  const recovery = storeV8.loadV8SaveWithReport();
  assert.equal(recovery.status, 'recoverable_from_backup');
  assert.ok(recovery.backupSave);
  assert.equal(
    mockStorage.getItem(storeV8.SAVE_DAMAGED_KEY_V8),
    '{"schemaVersion":8,"broken":true}'
  );

  const restored = storeV8.restoreV8BackupSave(recovery.backupSave);
  assert.equal(restored.ok, true);
  assert.equal(
    restored.save.ownedCreatures[0].assignedStationId,
    'convergence_anchor'
  );
  assert.equal(mockStorage.getItem(storeV8.SAVE_DAMAGED_KEY_V8), null);
});

// =========================================================================
// 6. ARCHITECTURE & M2 SCOPE AUDIT ON LIVE SOURCE FILES
// =========================================================================

runTest('Live App and StableModal activate v8 Work Stations cleanly with zero Stage 5 regressions or M3-M5 leaks', () => {
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const stableSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/StableModal.tsx'),
    'utf8'
  );
  const collectionSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/CreatureCollectionModal.tsx'),
    'utf8'
  );
  const invSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/InventoryModal.tsx'),
    'utf8'
  );
  const recoverySource = fs.readFileSync(
    path.join(repoRoot, 'src/components/SaveRecoveryModal.tsx'),
    'utf8'
  );

  // Live app & UI screens wired exclusively to saveV8Store and ChimeraRanchSaveV8
  assert.equal(appSource.includes('saveV8Store'), true);
  assert.equal(appSource.includes('loadV8SaveWithReport'), true);
  assert.equal(appSource.includes('CANONICAL_STABLE_STATION_ID'), false);
  assert.equal(appSource.includes("'ranch_stable'"), false);
  assert.equal(appSource.includes("from './state/saveStore'"), false);

  for (const [label, src] of [
    ['StableModal', stableSource],
    ['CreatureCollectionModal', collectionSource],
    ['InventoryModal', invSource],
    ['SaveRecoveryModal', recoverySource],
  ]) {
    assert.equal(
      src.includes("from '../state/saveStore'"),
      false,
      `${label} should import from saveV8Store instead of v7 saveStore`
    );
  }

  // StableModal supports all 4 Work Stations & inline assignment/switching/unassignment
  assert.equal(stableSource.includes('Work Stations'), true);
  assert.equal(stableSource.includes('onAssignCreature'), true);
  assert.equal(stableSource.includes('onSwitchCreatureStation'), true);
  assert.equal(stableSource.includes('onUnassignCreature'), true);

  // Strict M4+ boundary: no M4-M5 production controls leaked into StableModal
  for (const forbidden of ['Work Cycles']) {
    assert.equal(
      stableSource.includes(forbidden),
      false,
      `StableModal must not implement M4-M5 feature "${forbidden}"`
    );
  }
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 3 M2 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
