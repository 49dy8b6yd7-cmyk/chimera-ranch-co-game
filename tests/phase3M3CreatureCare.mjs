import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase3-m3-test-'));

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

function plantOnly(save, plotId, cropId = 'convergence_sprout') {
  const prep = storeV8.preparePlotInV8Save(save, plotId);
  assert.equal(prep.ok, true);
  const plant = storeV8.plantCropInV8Save(prep.nextSave, plotId, cropId);
  assert.equal(plant.ok, true);
  return plant.nextSave;
}

function growToEmerged(save, plotId) {
  const g1 = storeV8.advancePlotGrowthInV8Save(save, plotId);
  assert.equal(g1.ok, true);
  const g2 = storeV8.advancePlotGrowthInV8Save(g1.nextSave, plotId);
  assert.equal(g2.ok, true);
  const emerge = storeV8.triggerPlotEmergenceInV8Save(g2.nextSave, plotId);
  assert.equal(emerge.ok, true);
  return emerge.nextSave;
}

function runFullPlotHarvest(save, plotId, cropId = 'convergence_sprout') {
  const planted = plantOnly(save, plotId, cropId);
  const emerged = growToEmerged(planted, plotId);
  const harvest = storeV8.executeAtomicHarvestTransactionV8(emerged, plotId);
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
// 1. TEND ACTION, REJECTION GUARDS, ISOLATION & ROLLBACK
// =========================================================================

runTest('Tend succeeds when careReady=true, increments careCount once, blocks repeat Tend, and leaves unrelated state untouched', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const creatureId = save.ownedCreatures[0].instanceId;

  save = storeV8.assignCreatureToWorkStation(save, creatureId, 'convergence_anchor').nextSave;
  const beforeTend = structuredClone(save);

  // Tend succeeds
  const tend1 = storeV8.tendCreatureInV8Save(save, creatureId);
  assert.equal(tend1.ok, true);
  assert.equal(tend1.careCount, 1);
  assert.equal(tend1.careReady, false);
  assert.equal(tend1.previousBondLevel, 1);
  assert.equal(tend1.bondLevel, 1);
  save = tend1.nextSave;

  const tendedOwned = save.ownedCreatures[0];
  assert.equal(tendedOwned.careCount, 1);
  assert.equal(tendedOwned.careReady, false);
  assert.equal(tendedOwned.workCycleCounter, 0);
  assert.equal(tendedOwned.assignedStationId, 'convergence_anchor');
  assert.equal('bondLevel' in tendedOwned, false);
  assert.deepEqual(save.inventory.materials, beforeTend.inventory.materials);
  assert.equal(save.ranchResourceBalance, beforeTend.ranchResourceBalance);
  assert.deepEqual(save.inventory.seeds, beforeTend.inventory.seeds);

  // Immediate repeat Tend rejected cleanly
  const tendAgain = storeV8.tendCreatureInV8Save(save, creatureId);
  assert.equal(tendAgain.ok, false);
  assert.equal(tendAgain.errorReason, 'care_not_ready');
  assert.equal(tendAgain.nextSave.ownedCreatures[0].careCount, 1);
  assert.equal(tendAgain.nextSave.ownedCreatures[0].careReady, false);

  // Unowned creature Tend rejected cleanly
  const unownedTend = storeV8.tendCreatureInV8Save(save, 'non-existent-creature');
  assert.equal(unownedTend.ok, false);
  assert.equal(unownedTend.errorReason, 'creature_not_found');

  // Persists across reload
  const reloaded = storeV8.loadV8SaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.equal(reloaded.save.ownedCreatures[0].careCount, 1);
  assert.equal(reloaded.save.ownedCreatures[0].careReady, false);
  assert.equal('bondLevel' in reloaded.save.ownedCreatures[0], false);
});

runTest('Tend rolls back cleanly on storage write failure', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const creatureId = save.ownedCreatures[0].instanceId;

  mockStorage.throwOnSet = true;
  const failedTend = storeV8.tendCreatureInV8Save(save, creatureId);
  assert.equal(failedTend.ok, false);
  assert.equal(failedTend.errorReason, 'persistence_failed');
  assert.equal(failedTend.nextSave.ownedCreatures[0].careCount, 0);
  assert.equal(failedTend.nextSave.ownedCreatures[0].careReady, true);
  mockStorage.throwOnSet = false;
});

// =========================================================================
// 2. BOND PROGRESSION (LV1..LV5) & NO DECAY / NO PERSISTED BONDLEVEL
// =========================================================================

runTest('Bond level derives accurately across all 15+ Tend + batch cycles, never decays, and never persists bondLevel', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const creatureId = save.ownedCreatures[0].instanceId;

  const expectedBondByCareCount = {
    0: 1,
    1: 1,
    2: 2,
    3: 2,
    4: 2,
    5: 3,
    6: 3,
    7: 3,
    8: 3,
    9: 4,
    10: 4,
    11: 4,
    12: 4,
    13: 4,
    14: 4,
    15: 5,
    16: 5,
  };

  assert.equal(storeV8.getStableSnapshotV8(save).creatures[0].bondLevel, 1);

  for (let expectedCare = 1; expectedCare <= 16; expectedCare += 1) {
    const tended = storeV8.tendCreatureInV8Save(save, creatureId);
    assert.equal(tended.ok, true);
    assert.equal(tended.careCount, expectedCare);
    assert.equal(tended.bondLevel, expectedBondByCareCount[expectedCare]);
    save = tended.nextSave;

    const snap = storeV8.getStableSnapshotV8(save);
    assert.equal(snap.creatures[0].bondLevel, expectedBondByCareCount[expectedCare]);
    assert.equal('bondLevel' in save.ownedCreatures[0], false);

    // Refresh via single-crop batch harvest
    const refreshHarvest = runFullPlotHarvest(save, 'plot-02', 'convergence_sprout');
    assert.equal(refreshHarvest.careBatchRefreshed, true);
    save = refreshHarvest.nextSave;
    assert.equal(save.ownedCreatures[0].careReady, true);
    assert.equal(save.ownedCreatures[0].careCount, expectedCare);
    assert.equal(save.ownedCreatures[0].workCycleCounter, 0);
  }

  // Raw stored JSON never contains persisted bondLevel
  const rawStored = JSON.parse(mockStorage.getItem(storeV8.SAVE_STORAGE_KEY_V8));
  assert.equal('bondLevel' in rawStored.ownedCreatures[0], false);
  assert.equal(rawStored.ownedCreatures[0].careCount, 16);
  assert.equal(storeV8.getInventorySnapshotV8(rawStored).creatures[0].bondLevel, 5);
});

// =========================================================================
// 3. HARVEST-BATCH REFRESH LIFECYCLE & EDGE CASES
// =========================================================================

runTest('Multi-plot batches (2-plot and 4-plot) refresh care only on the final crop harvest, ignoring empty plots', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;

  // Tend c1 -> careReady=false
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;
  assert.equal(save.ownedCreatures[0].careReady, false);

  // Plant 2 plots (Plot 01, Plot 02), leaving Plot 03 and Plot 04 empty
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = plantOnly(save, 'plot-02', 'mandrake_root');
  save = growToEmerged(save, 'plot-01');
  save = growToEmerged(save, 'plot-02');

  // Harvest 1st of 2 -> MUST NOT refresh care
  const hFirst = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01');
  assert.equal(hFirst.ok, true);
  assert.equal(hFirst.careBatchRefreshed, false);
  assert.equal(hFirst.refreshedCreatureCount, 0);
  save = hFirst.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  // Failed harvest on empty plot -> MUST NOT refresh care or corrupt batch
  const failedEmpty = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-03');
  assert.equal(failedEmpty.ok, false);
  assert.equal(failedEmpty.errorReason, 'plot_not_ready');
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  // Harvest 2nd of 2 -> completes 2-plot batch & refreshes ALL owned creatures ONCE
  const hSecond = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-02');
  assert.equal(hSecond.ok, true);
  assert.equal(hSecond.careBatchRefreshed, true);
  assert.equal(hSecond.refreshedCreatureCount, 1);
  save = hSecond.nextSave;
  assert.equal(save.ownedCreatures.every((c) => c.careReady === true), true);

  // Full 4-plot batch: tend all 3 existing creatures, plant all 4 plots, refresh only on 4th harvest
  save = storeV8.adjustSeedCountInV8Save(save, 'convergence_sprout', 4).save;
  for (const creature of save.ownedCreatures) {
    save = storeV8.tendCreatureInV8Save(save, creature.instanceId).nextSave;
  }
  assert.equal(save.ownedCreatures.every((c) => c.careReady === false), true);

  for (const pid of ['plot-01', 'plot-02', 'plot-03', 'plot-04']) {
    save = plantOnly(save, pid, 'convergence_sprout');
    save = growToEmerged(save, pid);
  }

  for (const pid of ['plot-01', 'plot-02', 'plot-03']) {
    const partial = storeV8.executeAtomicHarvestTransactionV8(save, pid);
    assert.equal(partial.ok, true);
    assert.equal(partial.careBatchRefreshed, false);
    save = partial.nextSave;
    assert.equal(
      save.ownedCreatures.slice(0, 3).every((c) => c.careReady === false),
      true
    );
  }

  const final4th = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-04');
  assert.equal(final4th.ok, true);
  assert.equal(final4th.careBatchRefreshed, true);
  assert.equal(final4th.refreshedCreatureCount, 3);
  save = final4th.nextSave;
  assert.equal(save.ownedCreatures.every((c) => c.careReady === true), true);
  // Care count was NOT auto-incremented by batch refresh; un-tended newly collected creatures stay at careCount 0
  assert.equal(save.ownedCreatures[0].careCount, 2);
  assert.equal(save.ownedCreatures[1].careCount, 1);
  assert.equal(save.ownedCreatures[3].careCount, 0);
});

runTest('Mid-batch newly planted crops (including replanted plots) belong to NEXT batch and never delay or double-complete current batch', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;

  // Give extra seeds so we can plant continuously
  save = storeV8.adjustSeedCountInV8Save(save, 'convergence_sprout', 5).save;

  // Batch 1: Plot 01 and Plot 02
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = plantOnly(save, 'plot-02', 'convergence_sprout');
  save = growToEmerged(save, 'plot-01');
  save = growToEmerged(save, 'plot-02');

  // Harvest Plot 01 -> Batch 1 actively collecting (1/2)
  save = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01').nextSave;

  // Tend c1 AFTER Batch 1 has begun -> must wait for Batch 1 completion
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  // Plant Plot 03 AND replant Plot 01 while Plot 02 is still pending -> MUST belong to Batch 2!
  save = plantOnly(save, 'plot-03', 'convergence_sprout');
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = growToEmerged(save, 'plot-03');
  save = growToEmerged(save, 'plot-01');
  assert.equal(save.careBatch.activeBatchMembers.length, 2);
  assert.equal(save.careBatch.nextBatchMembers.length, 2);

  // Harvest Plot 02 -> Batch 1 finishes & refreshes c1 ONCE, while Plot 03 & replanted Plot 01 become Batch 2!
  const b1Done = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-02');
  assert.equal(b1Done.ok, true);
  assert.equal(b1Done.careBatchRefreshed, true);
  save = b1Done.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, true);
  assert.equal(save.careBatch.activeBatchMembers.length, 2);

  // Tend c1 again, then complete Batch 2 (Plot 03 -> no refresh yet; replanted Plot 01 -> refresh!)
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;
  const b2Part1 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-03');
  assert.equal(b2Part1.careBatchRefreshed, false);
  save = b2Part1.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  const b2Part2 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01');
  assert.equal(b2Part2.careBatchRefreshed, true);
  save = b2Part2.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, true);
  assert.equal(save.careBatch.activeBatchId, null);
});

runTest('Out-of-order harvest of next-batch crop before active batch completes neither triggers early refresh nor deadlocks Batch 2', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;
  save = storeV8.adjustSeedCountInV8Save(save, 'convergence_sprout', 5).save;

  // Batch 1 = [plot-01, plot-02]
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = plantOnly(save, 'plot-02', 'convergence_sprout');
  save = growToEmerged(save, 'plot-01');
  save = growToEmerged(save, 'plot-02');

  // Harvest plot-01 -> Batch 1 locked (1/2)
  save = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01').nextSave;
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;

  // Plant plot-03 and plot-04 into Next Batch
  save = plantOnly(save, 'plot-03', 'convergence_sprout');
  save = plantOnly(save, 'plot-04', 'convergence_sprout');
  save = growToEmerged(save, 'plot-03');
  save = growToEmerged(save, 'plot-04');

  // Harvest plot-03 early BEFORE plot-02 finishes Batch 1
  const earlyNext = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-03');
  assert.equal(earlyNext.ok, true);
  assert.equal(earlyNext.careBatchRefreshed, false);
  save = earlyNext.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  // Now finish Batch 1 via plot-02 -> refreshes ONCE, and promotes only still-uncollected plot-04!
  const finishB1 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-02');
  assert.equal(finishB1.ok, true);
  assert.equal(finishB1.careBatchRefreshed, true);
  save = finishB1.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, true);
  assert.equal(save.careBatch.activeBatchMembers.length, 1);
  assert.equal(save.careBatch.activeBatchMembers[0].plotId, 'plot-04');

  // Tend again and finish plot-04 -> completes Batch 2 cleanly
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;
  const finishB2 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-04');
  assert.equal(finishB2.ok, true);
  assert.equal(finishB2.careBatchRefreshed, true);
  assert.equal(finishB2.nextSave.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, true);
});

runTest('Reload mid-batch preserves active batch membership and completes offline without double refresh', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;

  save = storeV8.adjustSeedCountInV8Save(save, 'convergence_sprout', 2).save;
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = plantOnly(save, 'plot-02', 'convergence_sprout');
  save = growToEmerged(save, 'plot-01');
  save = growToEmerged(save, 'plot-02');

  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;
  save = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01').nextSave;

  // Simulate full browser close / offline reload
  const reloadedReport = storeV8.loadV8SaveWithReport();
  assert.equal(reloadedReport.status, 'loaded');
  assert.equal(reloadedReport.save.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);

  const afterReloadHarvest = storeV8.executeAtomicHarvestTransactionV8(
    reloadedReport.save,
    'plot-02'
  );
  assert.equal(afterReloadHarvest.ok, true);
  assert.equal(afterReloadHarvest.careBatchRefreshed, true);
  assert.equal(
    afterReloadHarvest.nextSave.ownedCreatures.find((c) => c.instanceId === c1)?.careReady,
    true
  );

  // Storage failure during harvest rolls back careBatch & careReady atomically
  let save2 = afterReloadHarvest.nextSave;
  save2 = storeV8.tendCreatureInV8Save(save2, c1).nextSave;
  save2 = plantOnly(save2, 'plot-01', 'convergence_sprout');
  save2 = growToEmerged(save2, 'plot-01');
  mockStorage.throwOnSet = true;
  const failedHarvest = storeV8.executeAtomicHarvestTransactionV8(save2, 'plot-01');
  assert.equal(failedHarvest.ok, false);
  assert.equal(failedHarvest.errorReason, 'persistence_failed');
  assert.equal(failedHarvest.nextSave.ownedCreatures.find((c) => c.instanceId === c1)?.careReady, false);
  assert.equal(failedHarvest.nextSave.plots[0].status, 'emerged');
  mockStorage.throwOnSet = false;
});

runTest('Pre-M3 v8 saves without careBatch normalize active plots on load and corrupted careBatch fails validation', () => {
  const preM3 = storeV8.createDefaultV8Save();
  delete preM3.careBatch;
  preM3.plots[0] = {
    ...preM3.plots[0],
    status: 'growing',
    crop: { cropId: 'convergence_sprout', name: 'Convergence Sprout', stage: 3 },
    creature: null,
  };
  preM3.ownedCreatures.push({
    instanceId: 'legacy-m2-cr',
    speciesId: 'convergence_creature',
    name: 'Convergence Creature',
    sourcePlotId: 'plot-01',
    collectedAt: '2026-01-01T00:00:00.000Z',
    assignedStationId: null,
    careCount: 2,
    careReady: false,
    workCycleCounter: 0,
  });
  preM3.codex.convergence_creature.unlocked = true;
  preM3.codex.convergence_creature.timesCollected = 1;
  preM3.progression.lifetimeSuccessfulCollections = 1;
  preM3.progression.unlockedCropIds = ['convergence_sprout', 'mandrake_root'];
  preM3.progression.starterSeedGrantedCropIds = ['convergence_sprout', 'mandrake_root'];

  resetMockStorage({ [storeV8.SAVE_STORAGE_KEY_V8]: preM3 });
  const loaded = storeV8.loadV8SaveWithReport();
  assert.equal(loaded.status, 'loaded');
  assert.equal(loaded.save.careBatch.activeBatchMembers.length, 1);

  const harvest = storeV8.executeAtomicHarvestTransactionV8(loaded.save, 'plot-01');
  assert.equal(harvest.ok, true);
  assert.equal(harvest.careBatchRefreshed, true);
  assert.equal(harvest.nextSave.ownedCreatures[0].careReady, true);

  // Corrupted careBatch (token mapped to an empty plot) must fail strict validation
  const badBatch = structuredClone(harvest.nextSave);
  badBatch.careBatch.plotActiveTokens['plot-03'] = 'bogus-token';
  assert.equal(storeV8.validateV8SaveCandidate(badBatch), false);
});

// =========================================================================
// 4. PERSISTENT CREATURE NICKNAMES & RESET
// =========================================================================

runTest('Nicknames trim whitespace, validate length/empty/control chars, preserve species & assignment, and reset cleanly', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  save = runFullPlotHarvest(save, 'plot-02', 'convergence_sprout').nextSave;
  const c1 = save.ownedCreatures[0].instanceId;
  const c2 = save.ownedCreatures[1].instanceId;

  save = storeV8.assignCreatureToWorkStation(save, c1, 'convergence_anchor').nextSave;
  save = storeV8.tendCreatureInV8Save(save, c1).nextSave;

  // Reject empty, whitespace-only, control chars, and > 24 chars
  assert.equal(storeV8.updateCreatureNicknameInV8Save(save, c1, '').errorReason, 'empty_nickname');
  assert.equal(storeV8.updateCreatureNicknameInV8Save(save, c1, '    ').errorReason, 'empty_nickname');
  assert.equal(
    storeV8.updateCreatureNicknameInV8Save(save, c1, 'Pip\nSprout').errorReason,
    'invalid_nickname'
  );
  assert.equal(
    storeV8.updateCreatureNicknameInV8Save(save, c1, 'A'.repeat(25)).errorReason,
    'nickname_too_long'
  );

  // Exact 24-char nickname succeeds
  const max24 = 'A'.repeat(24);
  const ok24 = storeV8.updateCreatureNicknameInV8Save(save, c1, `  ${max24}  `);
  assert.equal(ok24.ok, true);
  assert.equal(ok24.name, max24);
  save = ok24.nextSave;

  // Independent nicknames for two instances of same species
  save = storeV8.updateCreatureNicknameInV8Save(save, c1, '  Dewdrop  ').nextSave;
  save = storeV8.updateCreatureNicknameInV8Save(save, c2, 'Bramble').nextSave;

  const updatedC1 = save.ownedCreatures.find((c) => c.instanceId === c1);
  const updatedC2 = save.ownedCreatures.find((c) => c.instanceId === c2);
  assert.equal(updatedC1?.name, 'Dewdrop');
  assert.equal(updatedC1?.speciesId, 'convergence_creature');
  assert.equal(updatedC1?.assignedStationId, 'convergence_anchor');
  assert.equal(updatedC1?.careCount, 1);
  assert.equal(updatedC1?.careReady, false);
  assert.equal(updatedC2?.name, 'Bramble');

  // Reset c1 back to species default name ('Convergence Creature')
  const resetRes = storeV8.resetCreatureNicknameInV8Save(save, c1);
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.name, 'Convergence Creature');
  save = resetRes.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.name, 'Convergence Creature');
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1)?.assignedStationId, 'convergence_anchor');

  // Reload preserves both reset & custom nicknames
  const reloaded = storeV8.loadV8SaveWithReport().save;
  assert.equal(reloaded.ownedCreatures.find((c) => c.instanceId === c1)?.name, 'Convergence Creature');
  assert.equal(reloaded.ownedCreatures.find((c) => c.instanceId === c2)?.name, 'Bramble');

  // Storage failure rolls back rename
  mockStorage.throwOnSet = true;
  const failedRename = storeV8.updateCreatureNicknameInV8Save(reloaded, c2, 'RolledBack');
  assert.equal(failedRename.ok, false);
  assert.equal(failedRename.errorReason, 'persistence_failed');
  assert.equal(failedRename.nextSave.ownedCreatures.find((c) => c.instanceId === c2)?.name, 'Bramble');
  mockStorage.throwOnSet = false;
});

// =========================================================================
// 5. LIVE UI INTEGRATION & STRICT M3 SCOPE BOUNDARY AUDIT
// =========================================================================

runTest('Live App, StableModal, and HudOverlay integrate M3 care, Bond, nicknames, and batch feedback with zero M4/M5 leakage', () => {
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const stableSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/StableModal.tsx'),
    'utf8'
  );
  const hudSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/HudOverlay.tsx'),
    'utf8'
  );
  const collectionSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/CreatureCollectionModal.tsx'),
    'utf8'
  );

  // App wires Tend & Nickname handlers + batch care refresh notice
  assert.equal(appSource.includes('tendCreatureInV8Save'), true);
  assert.equal(appSource.includes('updateCreatureNicknameInV8Save'), true);
  assert.equal(appSource.includes('resetCreatureNicknameInV8Save'), true);
  assert.equal(appSource.includes('careBatchRefreshed'), true);

  // HudOverlay shows non-blocking harvest batch care refresh notice
  assert.equal(hudSource.includes('careRefreshed'), true);
  assert.equal(hudSource.includes('ranch-care-refresh-notice'), true);

  // StableModal shows Bond level, care readiness, Tend button, inline confirmation, and inline nickname edit/reset
  assert.equal(stableSource.includes('Bond Lv'), true);
  assert.equal(stableSource.includes('Care Ready'), true);
  assert.equal(stableSource.includes('Refreshes Next Batch'), true);
  assert.equal(stableSource.includes('data-tend-button'), true);
  assert.equal(stableSource.includes('data-tend-feedback'), true);
  assert.equal(stableSource.includes('data-nickname-editor'), true);
  assert.equal(stableSource.includes('Reset to Species'), true);
  assert.equal(stableSource.includes('Species: {creature.speciesName}'), true);

  // Collection view preserves creature nickname + species + Bond
  assert.equal(collectionSource.includes('{creature.name}'), true);
  assert.equal(collectionSource.includes('Species: {creature.speciesName}'), true);
  assert.equal(collectionSource.includes('Bond Lv{creature.bondLevel}'), true);

  // Zero M4/M5 production features leaked into StableModal
  for (const forbidden of [
    'Work Cycles',
    'Produce Material',
    'Collect Material',
    'Material Yield',
  ]) {
    assert.equal(
      stableSource.includes(forbidden),
      false,
      `StableModal must not implement M4-M5 feature "${forbidden}" in M3`
    );
  }
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 3 M3 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
