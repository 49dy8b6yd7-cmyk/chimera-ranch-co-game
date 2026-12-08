import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase3-m4-test-'));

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
const materialsData = await import(pathToFileURL(path.join(tmpDir, 'data/materials.mjs')).href);
const stationsData = await import(pathToFileURL(path.join(tmpDir, 'data/stations.mjs')).href);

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

function seedV8WithUnlockedStations(count = 6) {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;
  const cropOrder = [
    'convergence_sprout',
    'mandrake_root',
    'convergence_sprout',
    'hearthgrain',
    'mandrake_root',
    'hearthgrain',
  ];
  for (let i = 0; i < count; i += 1) {
    const plotId = `plot-0${(i % 4) + 1}`;
    const res = runFullPlotHarvest(save, plotId, cropOrder[i % cropOrder.length]);
    save = res.nextSave;
  }
  return save;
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
// 1. DETERMINISTIC PRODUCTION FORMULA MATRIX (OFF-AFFINITY & BOND LV1-LV5)
// =========================================================================

runTest('Deterministic yield formula covers all 10 Affinity x Bond Lv1-Lv5 combinations accurately', () => {
  const bondCareThresholds = [
    { bond: 1, careCount: 0 },
    { bond: 2, careCount: 2 },
    { bond: 3, careCount: 5 },
    { bond: 4, careCount: 9 },
    { bond: 5, careCount: 15 },
  ];

  // Off-affinity across all Bond levels Lv1-Lv5 must always produce exactly 1
  for (const { bond, careCount } of bondCareThresholds) {
    let counter = 0;
    for (let cycle = 1; cycle <= 6; cycle += 1) {
      const calc = storeV8.calculateCreatureWorkYield({
        speciesId: 'convergence_creature',
        stationId: 'earthwork', // off-affinity for convergence_creature
        careCount,
        currentNativeBonusCycleCounter: counter,
      });
      assert.equal(calc.bondLevel, bond);
      assert.equal(calc.isNativeAffinity, false);
      assert.equal(calc.quantity, 1);
      assert.equal(calc.alternatingBonusAwarded, false);
      assert.equal(calc.nextNativeBonusCycleCounter, counter);
      assert.equal(calc.materialId, 'rich_loam');
      counter = calc.nextNativeBonusCycleCounter;
    }
  }

  // Native affinity Lv1 & Lv2 must always produce exactly 2
  for (const careCount of [0, 1, 2, 4]) {
    let counter = 0;
    for (let cycle = 1; cycle <= 4; cycle += 1) {
      const calc = storeV8.calculateCreatureWorkYield({
        speciesId: 'mandrake_grunt',
        stationId: 'earthwork',
        careCount,
        currentNativeBonusCycleCounter: counter,
      });
      assert.equal(calc.isNativeAffinity, true);
      assert.equal(calc.quantity, 2);
      assert.equal(calc.alternatingBonusAwarded, false);
      assert.equal(calc.nextNativeBonusCycleCounter, 0);
      assert.equal(calc.materialId, 'rich_loam');
    }
  }

  // Native affinity Lv3 & Lv4 must strictly alternate 2, 3, 2, 3, 2, 3
  for (const careCount of [5, 8, 9, 14]) {
    let counter = 0;
    const expectedSchedule = [2, 3, 2, 3, 2, 3];
    const observed = [];
    for (let i = 0; i < expectedSchedule.length; i += 1) {
      const calc = storeV8.calculateCreatureWorkYield({
        speciesId: 'domovoi_caretaker',
        stationId: 'hearthkeeping',
        careCount,
        currentNativeBonusCycleCounter: counter,
      });
      assert.equal(calc.isNativeAffinity, true);
      observed.push(calc.quantity);
      assert.equal(calc.alternatingBonusAwarded, (i + 1) % 2 === 0);
      assert.equal(calc.materialId, 'woven_charm');
      counter = calc.nextNativeBonusCycleCounter;
    }
    assert.deepEqual(observed, expectedSchedule);
  }

  // Native affinity Lv5 must always produce flat 3 every cycle
  for (const careCount of [15, 22]) {
    let counter = 4;
    for (let cycle = 1; cycle <= 5; cycle += 1) {
      const calc = storeV8.calculateCreatureWorkYield({
        speciesId: 'imp_sprout',
        stationId: 'embercraft',
        careCount,
        currentNativeBonusCycleCounter: counter,
      });
      assert.equal(calc.bondLevel, 5);
      assert.equal(calc.isNativeAffinity, true);
      assert.equal(calc.quantity, 3);
      assert.equal(calc.alternatingBonusAwarded, false);
      assert.equal(calc.nextNativeBonusCycleCounter, counter);
      assert.equal(calc.materialId, 'ember_spark');
    }
  }
});

// =========================================================================
// 2. WORK CYCLE COUNTER & ALTERNATING PARITY ACROSS OFF-AFFINITY SWITCHES
// =========================================================================

runTest('Off-affinity work advances workCycleCounter without disturbing native Lv3-Lv4 alternating bonus parity', () => {
  let save = seedV8WithUnlockedStations(6);
  const creatureId = save.ownedCreatures[0].instanceId; // convergence_creature

  // Elevate creature to Bond Lv3 (5 cares via multi-harvest refresh loop)
  for (let i = 0; i < 5; i += 1) {
    const t = storeV8.tendCreatureInV8Save(save, creatureId);
    assert.equal(t.ok, true);
    save = t.nextSave;
    save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  }
  const beforeAssign = save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(storeV8.deriveBondLevelFromCareCount(beforeAssign.careCount), 3);
  assert.equal(beforeAssign.workCycleCounter, 0);

  // Clear materials from setup (none produced since no workers were assigned)
  assert.deepEqual(save.inventory.materials, {});

  // Assign to native station convergence_anchor -> Cycle 1 yields +2 Aether Dust
  save = storeV8.assignCreatureToWorkStation(save, creatureId, 'convergence_anchor').nextSave;
  const c1 = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout');
  save = c1.nextSave;
  assert.equal(c1.productionOutputs.length, 1);
  assert.equal(c1.productionOutputs[0].quantity, 2);
  assert.equal(c1.productionOutputs[0].materialId, 'aether_dust');
  assert.equal(save.inventory.materials.aether_dust, 2);
  let worker = save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(worker.workCycleCounter, 1);
  assert.equal(worker.nativeBonusCycleCounter, 1);

  // Switch to off-affinity earthwork for 3 harvests -> +1 Rich Loam each, nativeBonusCycleCounter stays 1
  save = storeV8.switchCreatureWorkStation(save, creatureId, 'earthwork').nextSave;
  for (let k = 0; k < 3; k += 1) {
    const offRes = runFullPlotHarvest(save, 'plot-02', 'mandrake_root');
    save = offRes.nextSave;
    assert.equal(offRes.productionOutputs[0].quantity, 1);
    assert.equal(offRes.productionOutputs[0].materialId, 'rich_loam');
  }
  worker = save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(worker.workCycleCounter, 4);
  assert.equal(worker.nativeBonusCycleCounter, 1);
  assert.equal(save.inventory.materials.rich_loam, 3);

  // Switch back to native convergence_anchor -> next native cycle (even eligible #2) yields +3!
  save = storeV8.switchCreatureWorkStation(save, creatureId, 'convergence_anchor').nextSave;
  const c2 = runFullPlotHarvest(save, 'plot-03', 'convergence_sprout');
  save = c2.nextSave;
  assert.equal(c2.productionOutputs[0].quantity, 3);
  assert.equal(c2.productionOutputs[0].alternatingBonusAwarded, true);
  assert.equal(save.inventory.materials.aether_dust, 5);
  worker = save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(worker.workCycleCounter, 5);
  assert.equal(worker.nativeBonusCycleCounter, 2);

  // Next native cycle (#3) yields +2
  const c3 = runFullPlotHarvest(save, 'plot-04', 'convergence_sprout');
  save = c3.nextSave;
  assert.equal(c3.productionOutputs[0].quantity, 2);
  assert.equal(save.inventory.materials.aether_dust, 7);

  // Tend, rename, unassign/reassign, and reload preserve workCycleCounter and parity
  save = storeV8.tendCreatureInV8Save(save, creatureId).nextSave;
  save = storeV8.updateCreatureNicknameInV8Save(save, creatureId, 'Luma').nextSave;
  save = storeV8.unassignCreatureFromWorkStation(save, creatureId).nextSave;
  // Harvest while unassigned does not advance counter or produce
  const whileUnassigned = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout');
  save = whileUnassigned.nextSave;
  assert.equal(whileUnassigned.totalMaterialsProduced, 0);
  worker = save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(worker.workCycleCounter, 6);
  assert.equal(worker.nativeBonusCycleCounter, 3);

  save = storeV8.assignCreatureToWorkStation(save, creatureId, 'convergence_anchor').nextSave;
  const reloaded = storeV8.loadV8SaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  worker = reloaded.save.ownedCreatures.find((c) => c.instanceId === creatureId);
  assert.equal(worker.name, 'Luma');
  assert.equal(worker.workCycleCounter, 6);
  assert.equal(worker.nativeBonusCycleCounter, 3);
  assert.equal('bondLevel' in worker, false);
});

// =========================================================================
// 3. SIMULTANEOUS 4-STATION PRODUCTION, NO EXTRA RESOURCE, NO DUPLICATE TRIGGERS
// =========================================================================

runTest('4 simultaneous native workers produce all 4 materials on one collection with +10 resource only', () => {
  let save = seedV8WithUnlockedStations(6);
  const resourceBefore = save.ranchResourceBalance;

  // Ensure we own 1 of each species (already have convergence, mandrake, hearth; collect imp_sprout on 7th)
  const impHarvest = runFullPlotHarvest(save, 'plot-04', 'cinderbud');
  save = impHarvest.nextSave;
  const balanceBeforeProd = save.ranchResourceBalance;
  assert.equal(balanceBeforeProd, resourceBefore + 10);

  const cConv = save.ownedCreatures.find((c) => c.speciesId === 'convergence_creature');
  const cMand = save.ownedCreatures.find((c) => c.speciesId === 'mandrake_grunt');
  const cDom = save.ownedCreatures.find((c) => c.speciesId === 'domovoi_caretaker');
  const cImp = save.ownedCreatures.find((c) => c.speciesId === 'imp_sprout');
  assert.ok(cConv && cMand && cDom && cImp);

  save = storeV8.assignCreatureToWorkStation(save, cConv.instanceId, 'convergence_anchor').nextSave;
  save = storeV8.assignCreatureToWorkStation(save, cMand.instanceId, 'earthwork').nextSave;
  save = storeV8.assignCreatureToWorkStation(save, cDom.instanceId, 'hearthkeeping').nextSave;
  save = storeV8.assignCreatureToWorkStation(save, cImp.instanceId, 'embercraft').nextSave;

  // Collect once via collectCreatureFromV8Save (which delegates to executeAtomicHarvestTransactionV8)
  const planted = plantOnly(save, 'plot-01', 'convergence_sprout');
  const emerged = growToEmerged(planted, 'plot-01');
  const col = storeV8.collectCreatureFromV8Save(emerged, 'plot-01');
  assert.ok(col);
  save = col.nextSave;

  assert.equal(col.rewardAmount, 10);
  assert.equal(save.ranchResourceBalance, balanceBeforeProd + 10);
  assert.equal(save.inventory.ranchResource, save.ranchResourceBalance);
  assert.equal(col.productionOutputs.length, 4);
  assert.equal(col.totalMaterialsProduced, 8);
  assert.equal(save.inventory.materials.aether_dust, 2);
  assert.equal(save.inventory.materials.rich_loam, 2);
  assert.equal(save.inventory.materials.woven_charm, 2);
  assert.equal(save.inventory.materials.ember_spark, 2);

  // Duplicate collection on empty plot fails safely with zero additional materials
  const dupAttempt = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01');
  assert.equal(dupAttempt.ok, false);
  assert.equal(dupAttempt.totalMaterialsProduced, 0);
  assert.equal(dupAttempt.nextSave.inventory.materials.aether_dust, 2);
});

// =========================================================================
// 4. ATOMIC TRANSACTION ROLLBACK & FAILED HARVEST GUARD
// =========================================================================

runTest('Failed harvest and storage failure roll back crop, resources, seeds, materials, and workCycleCounter atomically', () => {
  let save = seedV8WithUnlockedStations(2);
  const workerId = save.ownedCreatures[0].instanceId;
  save = storeV8.assignCreatureToWorkStation(save, workerId, 'convergence_anchor').nextSave;

  // Growing stage 2 plot cannot trigger harvest/production
  let planted = plantOnly(save, 'plot-01', 'convergence_sprout');
  planted = storeV8.advancePlotGrowthInV8Save(planted, 'plot-01').nextSave;
  const premature = storeV8.executeAtomicHarvestTransactionV8(planted, 'plot-01');
  assert.equal(premature.ok, false);
  assert.equal(premature.errorReason, 'plot_not_ready');
  assert.equal(premature.nextSave.inventory.materials.aether_dust ?? 0, 0);
  assert.equal(
    premature.nextSave.ownedCreatures.find((c) => c.instanceId === workerId).workCycleCounter,
    0
  );

  // Grow to emerged, then simulate storage write failure during harvest
  const g2 = storeV8.advancePlotGrowthInV8Save(planted, 'plot-01').nextSave;
  const emerged = storeV8.triggerPlotEmergenceInV8Save(g2, 'plot-01').nextSave;
  const snapshotBeforeWriteFail = structuredClone(emerged);

  mockStorage.throwOnSet = true;
  const failedPersist = storeV8.executeAtomicHarvestTransactionV8(emerged, 'plot-01', {
    allowInMemoryFallback: false,
  });
  mockStorage.throwOnSet = false;

  assert.equal(failedPersist.ok, false);
  assert.equal(failedPersist.errorReason, 'persistence_failed');
  assert.deepEqual(failedPersist.nextSave, snapshotBeforeWriteFail);
  assert.equal(
    failedPersist.nextSave.ownedCreatures.find((c) => c.instanceId === workerId).workCycleCounter,
    0
  );
  assert.equal(failedPersist.nextSave.inventory.materials.aether_dust ?? 0, 0);

  // Confirm stored copy was also untouched
  const reloaded = storeV8.loadV8SaveWithReport();
  assert.equal(reloaded.save.ranchResourceBalance, snapshotBeforeWriteFail.ranchResourceBalance);
  assert.equal(reloaded.save.inventory.materials.aether_dust ?? 0, 0);
  assert.equal(
    reloaded.save.ownedCreatures.find((c) => c.instanceId === workerId).workCycleCounter,
    0
  );
});

// =========================================================================
// 5. INVENTORY REPORTING, ZERO-COUNT MATERIALS, CUSTOM PRESERVATION & VALIDATION
// =========================================================================

runTest('Inventory snapshot shows all 4 canonical materials including 0-count, preserves custom keys, and rejects invalid saves', () => {
  resetMockStorage();
  let save = storeV8.loadV8SaveWithReport().save;

  const freshInv = storeV8.getInventorySnapshotV8(save);
  assert.equal(freshInv.materials.length, 4);
  assert.deepEqual(
    freshInv.materials.map((m) => m.materialId),
    materialsData.MATERIAL_IDS
  );
  assert.ok(freshInv.materials.every((m) => m.quantity === 0 && m.isRegisteredMaterial === true));
  assert.equal(freshInv.totalMaterialCount, 0);

  // Preserve custom legacy material entry alongside canonical materials across harvests
  save = storeV8.adjustMaterialCountInV8Save(save, 'custom_legacy_relic', 4).save;
  const h1 = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout');
  save = h1.nextSave;
  save = storeV8.assignCreatureToWorkStation(
    save,
    h1.ownedCreature.instanceId,
    'convergence_anchor'
  ).nextSave;
  save = runFullPlotHarvest(save, 'plot-02', 'mandrake_root').nextSave;

  const updatedInv = storeV8.getInventorySnapshotV8(save);
  assert.equal(updatedInv.materials.length, 5);
  assert.equal(updatedInv.materials.find((m) => m.materialId === 'aether_dust')?.quantity, 2);
  assert.equal(updatedInv.materials.find((m) => m.materialId === 'rich_loam')?.quantity, 0);
  assert.equal(updatedInv.materials.find((m) => m.materialId === 'custom_legacy_relic')?.quantity, 4);
  assert.equal(updatedInv.totalMaterialCount, 6);

  // Validation rejects negative, fractional materials and invalid nativeBonusCycleCounter > workCycleCounter
  const badNegMat = structuredClone(save);
  badNegMat.inventory.materials.aether_dust = -1;
  assert.equal(storeV8.validateV8SaveCandidate(badNegMat), false);

  const badFracMat = structuredClone(save);
  badFracMat.inventory.materials.aether_dust = 2.5;
  assert.equal(storeV8.validateV8SaveCandidate(badFracMat), false);

  const badBonusCount = structuredClone(save);
  badBonusCount.ownedCreatures[0].nativeBonusCycleCounter =
    badBonusCount.ownedCreatures[0].workCycleCounter + 1;
  assert.equal(storeV8.validateV8SaveCandidate(badBonusCount), false);
});

// =========================================================================
// 6. M3 INTERACTION: LIVE BOND UPGRADE & PER-CROP PRODUCTION VS PER-BATCH CARE
// =========================================================================

runTest('Multi-crop batch triggers production on every harvest while refreshing care once per batch, and Tend boosts future yields', () => {
  let save = seedV8WithUnlockedStations(4);
  const workerId = save.ownedCreatures[0].instanceId;

  // Raise careCount to 4 (Bond Lv2 -> +2 native), ready to hit Lv3 on next Tend
  for (let i = 0; i < 4; i += 1) {
    save = storeV8.tendCreatureInV8Save(save, workerId).nextSave;
    save = runFullPlotHarvest(save, 'plot-01', 'convergence_sprout').nextSave;
  }
  assert.equal(storeV8.deriveBondLevelFromCareCount(save.ownedCreatures[0].careCount), 2);
  save = storeV8.assignCreatureToWorkStation(save, workerId, 'convergence_anchor').nextSave;

  // Plant a 2-crop batch (plot-01 and plot-02)
  save = plantOnly(save, 'plot-01', 'convergence_sprout');
  save = plantOnly(save, 'plot-02', 'mandrake_root');

  // Tend while Lv2 -> reaches Bond Lv3 (careCount=5, careReady=false) BEFORE harvesting
  const tended = storeV8.tendCreatureInV8Save(save, workerId);
  assert.equal(tended.ok, true);
  assert.equal(tended.bondLevel, 3);
  save = tended.nextSave;

  // Harvest plot-01 (batch still open): production fires (+2 Aether Dust), careReady stays false
  save = growToEmerged(save, 'plot-01');
  const firstCropHarvest = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01');
  assert.equal(firstCropHarvest.ok, true);
  assert.equal(firstCropHarvest.careBatchRefreshed, false);
  assert.equal(firstCropHarvest.productionOutputs[0].quantity, 2);
  assert.equal(firstCropHarvest.productionOutputs[0].bondLevel, 3);
  save = firstCropHarvest.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === workerId).careReady, false);

  // Harvest plot-02 (completes batch): production fires AGAIN (+3 Aether Dust, 2nd Lv3 native cycle) AND careReady refreshes!
  save = growToEmerged(save, 'plot-02');
  const secondCropHarvest = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-02');
  assert.equal(secondCropHarvest.ok, true);
  assert.equal(secondCropHarvest.careBatchRefreshed, true);
  assert.equal(secondCropHarvest.productionOutputs[0].quantity, 3);
  assert.equal(secondCropHarvest.productionOutputs[0].alternatingBonusAwarded, true);
  save = secondCropHarvest.nextSave;

  const finalWorker = save.ownedCreatures.find((c) => c.instanceId === workerId);
  assert.equal(finalWorker.careReady, true);
  assert.equal(finalWorker.workCycleCounter, 2);
  assert.equal(save.inventory.materials.aether_dust, 5);
});

// =========================================================================
// 7. V7 -> V8 MIGRATION + LIVE M4 PRODUCTION CONTINUITY
// =========================================================================

runTest('Migrated v7 save preserves legacy custom materials and immediately supports live v8 M4 production', () => {
  resetMockStorage();
  let v7 = storeV7.loadGameSaveWithReport().save;
  const harvestV7 = (plotId, cropId) => {
    const p1 = storeV7.preparePlotInSave(v7, plotId).nextSave;
    const p2 = storeV7.plantCropInSave(p1, plotId, cropId).nextSave;
    const p3 = storeV7.advancePlotGrowthInSave(p2, plotId).nextSave;
    const p4 = storeV7.advancePlotGrowthInSave(p3, plotId).nextSave;
    const p5 = storeV7.triggerPlotEmergenceInSave(p4, plotId).nextSave;
    return storeV7.executeAtomicHarvestTransaction(p5, plotId).nextSave;
  };
  v7 = harvestV7('plot-01', 'convergence_sprout');
  v7 = harvestV7('plot-02', 'mandrake_root');
  v7 = storeV7.adjustMaterialCountInSave(v7, 'custom_legacy_relic', 3).save;
  v7 = storeV7.assignOwnedCreatureToStation(v7, v7.ownedCreatures[0].instanceId, 'ranch_stable').save;
  v7 = storeV7.assignOwnedCreatureToStation(v7, v7.ownedCreatures[1].instanceId, 'ranch_stable').save;

  const migrated = storeV8.loadV8SaveWithReport();
  assert.equal(migrated.status, 'migrated');
  assert.equal(migrated.migratedFromVersion, 7);

  const hV8 = runFullPlotHarvest(migrated.save, 'plot-03', 'convergence_sprout');
  assert.equal(hV8.productionOutputs.length, 2);
  assert.equal(hV8.nextSave.inventory.materials.aether_dust, 2);
  assert.equal(hV8.nextSave.inventory.materials.rich_loam, 2);
  assert.equal(hV8.nextSave.inventory.materials.custom_legacy_relic, 3);
  assert.ok(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7) !== null);
});

// =========================================================================
// 8. UI WIRING & NO M5 SCOPE LEAKAGE CHECK
// =========================================================================

runTest('UI wiring and strict M4-only scope checks hold across source files', () => {
  assert.equal(stationsData.WORK_STATION_IDS.length, 4);
  assert.equal(materialsData.MATERIAL_IDS.length, 4);

  const inventoryUi = fs.readFileSync(path.join(repoRoot, 'src/components/InventoryModal.tsx'), 'utf8');
  const stableUi = fs.readFileSync(path.join(repoRoot, 'src/components/StableModal.tsx'), 'utf8');
  const hudUi = fs.readFileSync(path.join(repoRoot, 'src/components/HudOverlay.tsx'), 'utf8');
  const appUi = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');

  assert.ok(inventoryUi.includes('renderMaterialIcon'));
  assert.ok(inventoryUi.includes('sourceStationName'));
  assert.ok(inventoryUi.includes('tabular-nums'));
  assert.ok(stableUi.includes('getCreatureStationYieldPreview'));
  assert.ok(stableUi.includes('data-station-production-preview'));
  assert.ok(stableUi.includes('data-creature-production-summary'));
  assert.ok(hudUi.includes('data-testid="ranch-production-notice"'));
  assert.ok(appUi.includes('materialsProduced'));

  // No duplicate harvest production triggers outside saveV8Store.ts
  assert.equal(appUi.includes('workCycleCounter'), false);
  assert.equal(appUi.includes('calculateCreatureWorkYield'), false);

  // Confirm no M5 features introduced (crafting/selling/spending/recipes/quests)
  const bannedM5Terms = /\b(CraftRecipe|SellMaterial|UpgradeBuilding|FusionRecipe)\b/i;
  for (const text of [inventoryUi, stableUi, hudUi, appUi]) {
    assert.equal(bannedM5Terms.test(text), false);
  }
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 3 M4 Production Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
