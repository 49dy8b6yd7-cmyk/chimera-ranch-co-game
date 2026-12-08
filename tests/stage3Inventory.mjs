import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage3-test-'));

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

// 1. Fresh Inventory Snapshot Across All Four Categories
runTest('Inventory snapshot exposes all 4 categories from fresh save without invented items', () => {
  resetMockStorage();
  const report = store.loadGameSaveWithReport();
  const snapshot = store.getInventorySnapshot(report.save);

  assert.equal(snapshot.seeds.length, 4);
  assert.deepEqual(
    snapshot.seeds.map((s) => ({
      cropId: s.cropId,
      name: s.name,
      quantity: s.quantity,
      unlocked: s.unlocked,
    })),
    [
      { cropId: 'convergence_sprout', name: 'Convergence Sprout', quantity: 1, unlocked: true },
      { cropId: 'mandrake_root', name: 'Mandrake Root', quantity: 0, unlocked: false },
      { cropId: 'hearthgrain', name: 'Hearthgrain', quantity: 0, unlocked: false },
      { cropId: 'cinderbud', name: 'Cinderbud', quantity: 0, unlocked: false },
    ]
  );
  assert.equal(snapshot.totalSeedCount, 1);

  // Materials start empty and are not generated
  assert.deepEqual(snapshot.materials, []);
  assert.equal(snapshot.totalMaterialCount, 0);

  // Owned creatures start empty
  assert.deepEqual(snapshot.creatures, []);
  assert.equal(snapshot.totalOwnedCreatures, 0);

  // Resources synchronized at 0
  assert.equal(snapshot.resources.name, 'Ranch Resource');
  assert.equal(snapshot.resources.balance, 0);
  assert.equal(snapshot.resources.isSynchronized, true);
});

// 2. Immediate Seed Consumption, Renewable Return, Starter Grants & Resource Sync
runTest('Inventory updates immediately after planting, harvesting, starter grants, and resource rewards', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Prepare + Plant Convergence Sprout -> seed count drops from 1 to 0 immediately
  save = store.preparePlotInSave(save, 'plot-01').nextSave;
  save = store.plantCropInSave(save, 'plot-01', 'convergence_sprout').nextSave;

  let snap = store.getInventorySnapshot(save);
  assert.equal(snap.seeds.find((s) => s.cropId === 'convergence_sprout')?.quantity, 0);
  assert.equal(snap.totalSeedCount, 0);
  assert.equal(snap.resources.balance, 0);

  // Grow & harvest -> +10 Ranch Resource, +1 Convergence Sprout returned, Mandrake Root unlocked +1 starter seed
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.triggerPlotEmergenceInSave(save, 'plot-01').nextSave;
  const harvest1 = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(harvest1.ok, true);
  save = harvest1.nextSave;

  snap = store.getInventorySnapshot(save);
  assert.equal(snap.seeds.find((s) => s.cropId === 'convergence_sprout')?.quantity, 1);
  assert.equal(snap.seeds.find((s) => s.cropId === 'mandrake_root')?.unlocked, true);
  assert.equal(snap.seeds.find((s) => s.cropId === 'mandrake_root')?.quantity, 1);
  assert.equal(snap.seeds.find((s) => s.cropId === 'mandrake_root')?.starterSeedGranted, true);
  assert.equal(snap.totalSeedCount, 2);
  assert.deepEqual(snap.materials, []);
  assert.equal(snap.totalOwnedCreatures, 1);
  assert.equal(snap.creatures[0].speciesId, 'convergence_creature');
  assert.equal(snap.creatures[0].speciesName, 'Convergence Creature');
  assert.equal(snap.creatures[0].sourcePlotLabel, 'Plot 01');
  assert.equal(snap.creatures[0].assignedStationId, null);
  assert.equal(snap.resources.balance, 10);
  assert.equal(save.ranchResourceBalance, 10);
  assert.equal(save.inventory.ranchResource, 10);
  assert.equal(snap.resources.isSynchronized, true);

  // Advance to 3 and 6 collections -> Hearthgrain and Cinderbud unlock with +1 starter seeds
  save = runCropCycle(save, 'plot-02', 'mandrake_root').nextSave;
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave; // #3 unlocks Hearthgrain
  snap = store.getInventorySnapshot(save);
  assert.equal(snap.seeds.find((s) => s.cropId === 'hearthgrain')?.unlocked, true);
  assert.equal(snap.seeds.find((s) => s.cropId === 'hearthgrain')?.quantity, 1);
  assert.equal(snap.resources.balance, 30);
  assert.equal(snap.totalOwnedCreatures, 3);

  save = runCropCycle(save, 'plot-03', 'hearthgrain').nextSave;
  save = runCropCycle(save, 'plot-02', 'mandrake_root').nextSave;
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave; // #6 unlocks Cinderbud
  save = runCropCycle(save, 'plot-04', 'cinderbud').nextSave; // #7 collects Imp Sprout

  snap = store.getInventorySnapshot(save);
  assert.equal(snap.totalSeedCount, 4);
  assert.deepEqual(
    snap.seeds.map((s) => s.quantity),
    [1, 1, 1, 1]
  );
  assert.equal(snap.totalOwnedCreatures, 7);
  assert.equal(snap.resources.balance, 70);
  assert.equal(snap.resources.isSynchronized, true);
  assert.deepEqual(snap.materials, []);
});

// 3. Individual Owned Creatures vs Codex Discovery Separation & Assignment Preservation
runTest('Creatures inventory distinguishes multiple individuals of same species from Codex discovery counts', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Collect two Convergence Creatures on different plots
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runCropCycle(save, 'plot-02', 'convergence_sprout').nextSave;

  // Assign the first creature to a future station ID via existing Stage 1 helper
  const firstId = save.ownedCreatures[0].instanceId;
  const secondId = save.ownedCreatures[1].instanceId;
  const assignResult = store.assignOwnedCreatureToStation(save, firstId, 'station-alpha');
  assert.ok(assignResult?.ok);
  save = assignResult.save;

  const snap = store.getInventorySnapshot(save);
  assert.equal(snap.totalOwnedCreatures, 2);
  assert.notEqual(firstId, secondId);
  assert.equal(snap.creatures[0].instanceId, firstId);
  assert.equal(snap.creatures[0].assignedStationId, 'station-alpha');
  assert.equal(snap.creatures[0].sourcePlotLabel, 'Plot 01');
  assert.equal(snap.creatures[1].instanceId, secondId);
  assert.equal(snap.creatures[1].assignedStationId, null);
  assert.equal(snap.creatures[1].sourcePlotLabel, 'Plot 02');

  // Even if Codex marks a species discovered without an owned instance, Inventory Creatures
  // must never fabricate an owned creature from Codex data.
  const codexOnlySave = {
    ...save,
    ownedCreatures: [],
    stableAssignments: [],
  };
  const codexOnlySnap = store.getInventorySnapshot(codexOnlySave);
  assert.equal(codexOnlySave.codex.convergence_creature.unlocked, true);
  assert.equal(codexOnlySnap.totalOwnedCreatures, 0);
  assert.deepEqual(codexOnlySnap.creatures, []);
});

// 4. Reload Persistence Across All 4 Inventory Categories
runTest('Inventory state persists across save and reload without duplicating grants or creatures', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runCropCycle(save, 'plot-02', 'mandrake_root').nextSave;

  const reloaded = store.loadGameSaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.equal(reloaded.save.schemaVersion, 7);

  const beforeSnap = store.getInventorySnapshot(save);
  const afterSnap = store.getInventorySnapshot(reloaded.save);
  assert.deepEqual(afterSnap, beforeSnap);
  assert.equal(afterSnap.resources.balance, 20);
  assert.equal(afterSnap.totalOwnedCreatures, 2);
  assert.equal(afterSnap.totalSeedCount, 2);
  assert.deepEqual(afterSnap.materials, []);
});

// 5. Legacy v1–v6 Migration & Damaged Save Recovery Compatibility
runTest('Inventory works cleanly with migrated v1-v6 saves and damaged save recovery', () => {
  // v5 save with 1 collected convergence creature
  const v5Save = {
    schemaVersion: 5,
    saveSequence: 8,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: store.createDefaultSave().plots,
    ranchResourceBalance: 10,
    collectedCreatures: [
      {
        recordId: 'rec-1',
        creatureId: 'unidentified_convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-01',
        rewardAmount: 10,
        collectedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    codex: {
      convergence_creature: {
        creatureId: 'convergence_creature',
        name: 'Unidentified Convergence Creature',
        description: 'Desc',
        unlocked: true,
        timesCollected: 1,
        firstCollectedAt: '2026-01-01T00:00:00.000Z',
        lastCollectedAt: '2026-01-01T00:00:00.000Z',
      },
    },
    narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
    audioEnabled: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V5]: v5Save });
  const migratedV5 = store.loadGameSaveWithReport();
  assert.equal(migratedV5.status, 'migrated');
  const snapV5 = store.getInventorySnapshot(migratedV5.save);
  assert.equal(snapV5.resources.balance, 10);
  assert.equal(snapV5.resources.isSynchronized, true);
  assert.equal(snapV5.totalOwnedCreatures, 1);
  assert.equal(snapV5.seeds.find((s) => s.cropId === 'mandrake_root')?.unlocked, true);
  assert.equal(snapV5.seeds.find((s) => s.cropId === 'mandrake_root')?.quantity, 1);

  // Corrupted primary v7 with valid v7 backup recovers cleanly
  const validBackup = store.createDefaultSave();
  const afterCollect = runCropCycle(validBackup, 'plot-01', 'convergence_sprout').nextSave;
  resetMockStorage({
    [store.SAVE_STORAGE_KEY_V7]: '{not-valid-json',
    [store.SAVE_BACKUP_KEY_V7]: afterCollect,
  });
  const recovery = store.loadGameSaveWithReport();
  assert.equal(recovery.status, 'recoverable_from_backup');
  assert.ok(recovery.backupSave);
  const backupSnap = store.getInventorySnapshot(recovery.backupSave);
  assert.equal(backupSnap.resources.balance, 10);
  assert.equal(backupSnap.totalOwnedCreatures, 1);
});

// 6. No Negative or Duplicate Quantities
runTest('Inventory snapshot prevents negative counts and duplicate creature instance IDs', () => {
  const base = store.createDefaultSave();
  // Negative seed adjustment is rejected cleanly
  assert.equal(store.adjustSeedCountInSave(base, 'mandrake_root', -1), null);
  assert.equal(store.adjustMaterialCountInSave(base, 'mandrake_essence', -1), null);

  // Defensive snapshot clamping & instance deduplication if passed malformed in-memory data
  const malformedInMemory = {
    ...base,
    ranchResourceBalance: -50,
    inventory: {
      seeds: {
        convergence_sprout: -3,
        mandrake_root: 2.9,
        hearthgrain: 0,
        cinderbud: -1,
      },
      materials: {
        bogus_neg: -4,
        test_item: 3,
      },
      ranchResource: -50,
    },
    ownedCreatures: [
      {
        instanceId: 'dup-1',
        speciesId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: null,
      },
      {
        instanceId: 'dup-1',
        speciesId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: null,
      },
    ],
  };

  const snap = store.getInventorySnapshot(malformedInMemory);
  assert.ok(snap.seeds.every((s) => s.quantity >= 0 && Number.isInteger(s.quantity)));
  assert.equal(snap.seeds.find((s) => s.cropId === 'convergence_sprout')?.quantity, 0);
  assert.equal(snap.seeds.find((s) => s.cropId === 'mandrake_root')?.quantity, 2);
  assert.deepEqual(snap.materials, [{ materialId: 'test_item', name: 'Test Item', quantity: 3 }]);
  assert.equal(snap.creatures.length, 1);
  assert.equal(snap.resources.balance, 0);
});

console.log(`\nStage 3 Test Summary: ${passed} passed, ${failed} failed`);
fs.rmSync(tmpDir, { recursive: true, force: true });
if (failed > 0) {
  process.exit(1);
}
