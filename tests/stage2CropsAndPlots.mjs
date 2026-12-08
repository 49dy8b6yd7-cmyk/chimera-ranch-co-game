import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage2-test-'));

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

const creaturesMod = await import(pathToFileURL(path.join(tmpDir, 'data/creatures.mjs')).href);
const cropsMod = await import(pathToFileURL(path.join(tmpDir, 'data/crops.mjs')).href);
const store = await import(pathToFileURL(saveStorePath).href);

class MockStorage {
  constructor() {
    this.map = new Map();
    this.throwOnSet = false;
  }
  getItem(key) {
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
  mockStorage.throwOnSet = false;
  mockStorage.clear();
  for (const [k, v] of Object.entries(initial)) {
    mockStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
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

function runCropCycle(save, plotId, cropId, { directStage3Harvest = false } = {}) {
  const prep = store.preparePlotInSave(save, plotId);
  assert.equal(prep.ok, true);
  const plant = store.plantCropInSave(prep.nextSave, plotId, cropId);
  assert.equal(plant.ok, true);
  const g1 = store.advancePlotGrowthInSave(plant.nextSave, plotId);
  assert.equal(g1.ok, true);
  const g2 = store.advancePlotGrowthInSave(g1.nextSave, plotId);
  assert.equal(g2.ok, true);

  let readySave = g2.nextSave;
  if (!directStage3Harvest) {
    const emerge = store.triggerPlotEmergenceInSave(readySave, plotId);
    assert.equal(emerge.ok, true);
    readySave = emerge.nextSave;
  }

  const harvest = store.executeAtomicHarvestTransaction(readySave, plotId);
  assert.equal(harvest.ok, true);
  return harvest;
}

// 1. All 4 crops in registry with 3 growth stages
runTest('All 4 crops exist in registry with 3 distinct growth stages and matching creature species', () => {
  const allCrops = cropsMod.getAllCropDefinitions();
  assert.equal(allCrops.length, 4);
  for (const crop of allCrops) {
    assert.equal(crop.stages.length, 3);
    assert.equal(crop.stages[0].stage, 1);
    assert.equal(crop.stages[1].stage, 2);
    assert.equal(crop.stages[2].stage, 3);
    const species = creaturesMod.getCreatureSpeciesDefinition(crop.creatureSpeciesId);
    assert.equal(species.sourceCropId, crop.id);
  }
});

// 2. Full Stage 2 progression from 0 -> 1 (Mandrake Root) -> 3 (Hearthgrain) -> 6 (Cinderbud) + Harvesting all 4 crops
runTest('Unlock progression at 1, 3, and 6 grants one-time starter seeds and allows planting, growing, and harvesting all 4 crops', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Collection #1: Convergence Sprout -> unlocks Mandrake Root (+1 starter seed)
  const h1 = runCropCycle(save, 'plot-01', 'convergence_sprout');
  save = h1.nextSave;
  assert.equal(h1.ownedCreature.speciesId, 'convergence_creature');
  assert.equal(h1.rewardAmount, 10);
  assert.equal(h1.returnedSeedCropId, 'convergence_sprout');
  assert.equal(h1.returnedSeedAmount, 1);
  assert.deepEqual(h1.newlyUnlockedCropIds, ['mandrake_root']);
  assert.deepEqual(h1.grantedStarterSeedCropIds, ['mandrake_root']);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 1);
  assert.equal(save.inventory.seeds.convergence_sprout, 1);
  assert.equal(save.inventory.seeds.mandrake_root, 1);
  assert.equal(save.ranchResourceBalance, 10);

  // Collection #2: Mandrake Root -> Mandrake Grunt (repeat collection counts toward 3; NO duplicate starter seed!)
  const h2 = runCropCycle(save, 'plot-02', 'mandrake_root');
  save = h2.nextSave;
  assert.equal(h2.ownedCreature.speciesId, 'mandrake_grunt');
  assert.equal(h2.newlyUnlockedSpecies, true);
  assert.deepEqual(h2.grantedStarterSeedCropIds, []);
  assert.equal(save.inventory.seeds.mandrake_root, 1);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 2);
  assert.equal(save.codex.mandrake_grunt.unlocked, true);
  assert.equal(save.codex.mandrake_grunt.timesCollected, 1);
  assert.equal(save.ranchResourceBalance, 20);

  // Collection #3: Convergence Sprout -> unlocks Hearthgrain (+1 starter seed)
  const h3 = runCropCycle(save, 'plot-01', 'convergence_sprout');
  save = h3.nextSave;
  assert.deepEqual(h3.newlyUnlockedCropIds, ['hearthgrain']);
  assert.deepEqual(h3.grantedStarterSeedCropIds, ['hearthgrain']);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 3);
  assert.equal(save.inventory.seeds.hearthgrain, 1);
  assert.equal(save.ranchResourceBalance, 30);

  // Collection #4: Hearthgrain (direct Stage 3 harvest path) -> Domovoi Caretaker
  const h4 = runCropCycle(save, 'plot-03', 'hearthgrain', { directStage3Harvest: true });
  save = h4.nextSave;
  assert.equal(h4.ownedCreature.speciesId, 'domovoi_caretaker');
  assert.equal(h4.newlyUnlockedSpecies, true);
  assert.equal(save.inventory.seeds.hearthgrain, 1);
  assert.equal(save.codex.domovoi_caretaker.unlocked, true);
  assert.equal(save.ranchResourceBalance, 40);

  // Collection #5: Mandrake Root
  const h5 = runCropCycle(save, 'plot-02', 'mandrake_root');
  save = h5.nextSave;
  assert.equal(save.progression.lifetimeSuccessfulCollections, 5);
  assert.deepEqual(save.progression.unlockedCropIds, [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
  ]);

  // Collection #6: Hearthgrain -> unlocks Cinderbud (+1 starter seed)
  const h6 = runCropCycle(save, 'plot-03', 'hearthgrain');
  save = h6.nextSave;
  assert.deepEqual(h6.newlyUnlockedCropIds, ['cinderbud']);
  assert.deepEqual(h6.grantedStarterSeedCropIds, ['cinderbud']);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 6);
  assert.equal(save.inventory.seeds.cinderbud, 1);

  // Collection #7: Cinderbud -> Imp Sprout
  const h7 = runCropCycle(save, 'plot-04', 'cinderbud');
  save = h7.nextSave;
  assert.equal(h7.ownedCreature.speciesId, 'imp_sprout');
  assert.equal(h7.newlyUnlockedSpecies, true);
  assert.equal(save.inventory.seeds.cinderbud, 1);
  assert.equal(save.codex.imp_sprout.unlocked, true);
  assert.equal(save.ranchResourceBalance, 70);
  assert.equal(save.ownedCreatures.length, 7);

  // Reload confirms all 4 crops, 4 Codex species, seeds, and progression persist without duplicate starter grants
  const reloaded = store.loadGameSaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.deepEqual(reloaded.save.inventory.seeds, {
    convergence_sprout: 1,
    mandrake_root: 1,
    hearthgrain: 1,
    cinderbud: 1,
  });
  assert.deepEqual(reloaded.save.progression.starterSeedGrantedCropIds, [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
    'cinderbud',
  ]);
});

// 3. Insufficient Seeds & Locked Crop Enforcement
runTest('Planting rejects locked crops and 0-seed crops without changing plot or inventory', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = store.preparePlotInSave(save, 'plot-01').nextSave;

  // Locked crop rejected
  const lockedAttempt = store.plantCropInSave(save, 'plot-01', 'mandrake_root');
  assert.equal(lockedAttempt.ok, false);
  assert.equal(lockedAttempt.errorReason, 'crop_locked');
  assert.equal(lockedAttempt.nextSave.plots[0].status, 'prepared');

  // Plant convergence_sprout (consumes 1 -> leaves 0 seeds)
  const planted = store.plantCropInSave(save, 'plot-01', 'convergence_sprout');
  assert.equal(planted.ok, true);
  save = planted.nextSave;
  assert.equal(save.inventory.seeds.convergence_sprout, 0);

  // Prepare plot-02 and attempt planting convergence_sprout with 0 seeds
  save = store.preparePlotInSave(save, 'plot-02').nextSave;
  const emptySeedAttempt = store.plantCropInSave(save, 'plot-02', 'convergence_sprout');
  assert.equal(emptySeedAttempt.ok, false);
  assert.equal(emptySeedAttempt.errorReason, 'insufficient_seeds');
  assert.equal(emptySeedAttempt.nextSave.inventory.seeds.convergence_sprout, 0);
  assert.equal(emptySeedAttempt.nextSave.plots[1].status, 'prepared');
});

// 4. Multiple Plots with Different Crops Simultaneously
runTest('Supports managing 4 different crops in different growth states across all 4 plots simultaneously', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  // Advance to 6+ collections and hold 1 seed of each crop
  for (let i = 0; i < 6; i++) {
    save = runCropCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  }

  save = store.preparePlotInSave(save, 'plot-01').nextSave;
  save = store.preparePlotInSave(save, 'plot-02').nextSave;
  save = store.preparePlotInSave(save, 'plot-03').nextSave;
  save = store.preparePlotInSave(save, 'plot-04').nextSave;

  save = store.plantCropInSave(save, 'plot-01', 'convergence_sprout').nextSave; // stage 1
  save = store.plantCropInSave(save, 'plot-02', 'mandrake_root').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-02').nextSave; // stage 2
  save = store.plantCropInSave(save, 'plot-03', 'hearthgrain').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-03').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-03').nextSave; // stage 3
  save = store.plantCropInSave(save, 'plot-04', 'cinderbud').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-04').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-04').nextSave;
  save = store.triggerPlotEmergenceInSave(save, 'plot-04').nextSave; // emerged imp_sprout

  const reloaded = store.loadGameSaveWithReport().save;
  assert.equal(reloaded.plots[0].crop.cropId, 'convergence_sprout');
  assert.equal(reloaded.plots[0].crop.stage, 1);
  assert.equal(reloaded.plots[1].crop.cropId, 'mandrake_root');
  assert.equal(reloaded.plots[1].crop.stage, 2);
  assert.equal(reloaded.plots[2].crop.cropId, 'hearthgrain');
  assert.equal(reloaded.plots[2].crop.stage, 3);
  assert.equal(reloaded.plots[3].status, 'emerged');
  assert.equal(reloaded.plots[3].creature.creatureId, 'imp_sprout');
});

// 5. Rapid Double-Tap Protection
runTest('Rapid double taps cannot double-consume seeds, skip growth stages, or double-harvest rewards', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  // Give 2 convergence_sprout seeds to verify a double tap only consumes 1
  save = store.adjustSeedCountInSave(save, 'convergence_sprout', 1).save;
  save = store.preparePlotInSave(save, 'plot-01').nextSave;

  // Double-tap plant
  const p1 = store.plantCropInSave(save, 'plot-01', 'convergence_sprout');
  const p2 = store.plantCropInSave(p1.nextSave, 'plot-01', 'convergence_sprout');
  assert.equal(p1.ok, true);
  assert.equal(p2.ok, false);
  assert.equal(p2.nextSave.inventory.seeds.convergence_sprout, 1);

  // Grow to stage 3 and verify tapping advance again fails cleanly
  save = store.advancePlotGrowthInSave(p1.nextSave, 'plot-01').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  const extraGrow = store.advancePlotGrowthInSave(save, 'plot-01');
  assert.equal(extraGrow.ok, false);
  assert.equal(extraGrow.nextSave.plots[0].crop.stage, 3);

  // Double-tap emergence
  const e1 = store.triggerPlotEmergenceInSave(save, 'plot-01');
  const e2 = store.triggerPlotEmergenceInSave(e1.nextSave, 'plot-01');
  assert.equal(e1.ok, true);
  assert.equal(e2.ok, false);

  // Double-tap harvest
  const h1 = store.executeAtomicHarvestTransaction(e1.nextSave, 'plot-01');
  const h2 = store.executeAtomicHarvestTransaction(h1.nextSave, 'plot-01');
  assert.equal(h1.ok, true);
  assert.equal(h2.ok, false);
  assert.equal(h2.nextSave.ranchResourceBalance, 10);
  assert.equal(h2.nextSave.inventory.seeds.convergence_sprout, 2);
  assert.equal(h2.nextSave.ownedCreatures.length, 1);
});

// 6. Failed Save & Rollback Protection Across Planting, Growth, and Harvest
runTest('Failed persistence rolls back planting, growth, and harvesting cleanly with zero seed/resource drift', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = store.preparePlotInSave(save, 'plot-01').nextSave;

  mockStorage.throwOnSet = true;
  const failedPlant = store.plantCropInSave(save, 'plot-01', 'convergence_sprout');
  assert.equal(failedPlant.ok, false);
  assert.equal(failedPlant.errorReason, 'persistence_failed');
  assert.equal(failedPlant.nextSave.inventory.seeds.convergence_sprout, 1);
  assert.equal(failedPlant.nextSave.plots[0].status, 'prepared');
  mockStorage.throwOnSet = false;

  save = store.plantCropInSave(save, 'plot-01', 'convergence_sprout').nextSave;

  mockStorage.throwOnSet = true;
  const failedGrow = store.advancePlotGrowthInSave(save, 'plot-01');
  assert.equal(failedGrow.ok, false);
  assert.equal(failedGrow.nextSave.plots[0].crop.stage, 1);
  mockStorage.throwOnSet = false;

  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.triggerPlotEmergenceInSave(save, 'plot-01').nextSave;

  mockStorage.throwOnSet = true;
  const failedHarvest = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(failedHarvest.ok, false);
  assert.equal(failedHarvest.errorReason, 'persistence_failed');
  assert.equal(failedHarvest.nextSave.ranchResourceBalance, 0);
  assert.equal(failedHarvest.nextSave.inventory.seeds.convergence_sprout, 0);
  assert.equal(failedHarvest.nextSave.plots[0].status, 'emerged');
  mockStorage.throwOnSet = false;
});

// 7. V6 -> V7 Migration & No Duplicate Starter Seed Grants on Reload
runTest('Migrates Stage 1 v6 save with unlocked crops cleanly to v7 and never duplicates starter seeds on reload', () => {
  const baseV7 = store.createDefaultSave();
  const stage1V6Save = {
    schemaVersion: 6,
    saveSequence: 12,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: baseV7.plots,
    ranchResourceBalance: 10,
    inventory: {
      seeds: {
        convergence_sprout: 1,
        mandrake_root: 0,
        hearthgrain: 0,
        cinderbud: 0,
      },
      materials: {},
      ranchResource: 10,
    },
    collectedCreatures: [
      {
        recordId: 'c1',
        creatureId: 'convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-01',
        rewardAmount: 10,
        collectedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    ownedCreatures: [
      {
        instanceId: 'c1',
        speciesId: 'convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: null,
      },
    ],
    stableAssignments: [],
    codex: {
      ...baseV7.codex,
      convergence_creature: {
        ...baseV7.codex.convergence_creature,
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
    narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
    audioEnabled: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V6]: stage1V6Save });
  const migrated = store.loadGameSaveWithReport();
  assert.equal(migrated.status, 'migrated');
  assert.equal(migrated.migratedFromVersion, 6);
  assert.equal(migrated.save.schemaVersion, 7);
  // One-time backfill granted 1 starter seed for already-unlocked mandrake_root
  assert.equal(migrated.save.inventory.seeds.mandrake_root, 1);
  assert.equal(migrated.save.inventory.seeds.convergence_sprout, 1);
  assert.deepEqual(migrated.save.progression.starterSeedGrantedCropIds, [
    'convergence_sprout',
    'mandrake_root',
  ]);

  // Reloading does NOT grant another mandrake_root seed even after planting it (0 seeds in inventory)
  const plantedMandrake = store.plantCropInSave(
    store.preparePlotInSave(migrated.save, 'plot-01').nextSave,
    'plot-01',
    'mandrake_root'
  );
  assert.equal(plantedMandrake.ok, true);
  assert.equal(plantedMandrake.nextSave.inventory.seeds.mandrake_root, 0);

  const reloaded = store.loadGameSaveWithReport();
  assert.equal(reloaded.status, 'loaded');
  assert.equal(reloaded.save.inventory.seeds.mandrake_root, 0);
});

// 8. Existing Version 1.0.0 Convergence Sprout & Narrative Regression
runTest('Preserves full V1.0.0 loop: Marnie -> Convergence Sprout -> Convergence Creature -> +10 Resource -> Rhea -> Next Objective', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  assert.equal(store.getNarrativeStatus(save).openingGuidancePending, true);

  save = store.completeMarnieGuidanceSafe(save).save;
  assert.equal(store.getNarrativeStatus(save).marnieGuidanceCompleted, true);

  save = store.preparePlotInSave(save, 'plot-01').nextSave;
  save = store.plantCropInSave(save, 'plot-01', 'convergence_sprout').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.triggerPlotEmergenceInSave(save, 'plot-01').nextSave;

  assert.equal(save.plots[0].creature.name, store.FIRST_CREATURE_TEMP_NAME);

  const collected = store.collectCreatureFromSave(save, 'plot-01');
  assert.ok(collected);
  assert.equal(collected.creatureName, store.FIRST_CREATURE_TEMP_NAME);
  assert.equal(collected.rewardAmount, 10);
  save = collected.nextSave;

  assert.equal(store.getNarrativeStatus(save).rheaContactAvailable, true);
  save = store.completeRheaContactSafe(save).save;
  assert.equal(store.getNarrativeStatus(save).nextObjectiveDisplayed, true);
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nStage 2 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
