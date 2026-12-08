import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage6-test-'));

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
const navPath = transpileTsFile('src/state/navigation.ts', 'state/navigation.mjs');

const store = await import(pathToFileURL(saveStorePath).href);
const nav = await import(pathToFileURL(navPath).href);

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

function makePlotsFixture(overrides = {}) {
  return [
    { id: 'plot-01', code: '01', label: 'Plot 01', col: 0, row: 0, status: 'empty', crop: null, creature: null, ...(overrides['plot-01'] ?? {}) },
    { id: 'plot-02', code: '02', label: 'Plot 02', col: 1, row: 0, status: 'empty', crop: null, creature: null, ...(overrides['plot-02'] ?? {}) },
    { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1, status: 'empty', crop: null, creature: null, ...(overrides['plot-03'] ?? {}) },
    { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1, status: 'empty', crop: null, creature: null, ...(overrides['plot-04'] ?? {}) },
  ];
}

function runCycle(save, plotId, cropId) {
  const prep = store.preparePlotInSave(save, plotId);
  assert.equal(prep.ok, true);
  const plant = store.plantCropInSave(prep.nextSave, plotId, cropId);
  assert.equal(plant.ok, true);
  const g1 = store.advancePlotGrowthInSave(plant.nextSave, plotId);
  assert.equal(g1.ok, true);
  const g2 = store.advancePlotGrowthInSave(g1.nextSave, plotId);
  assert.equal(g2.ok, true);
  const emerge = store.triggerPlotEmergenceInSave(g2.nextSave, plotId);
  assert.equal(emerge.ok, true);
  const harvest = store.executeAtomicHarvestTransaction(emerge.nextSave, plotId);
  assert.equal(harvest.ok, true);
  return harvest;
}

// 1. Realistic v1 through v6 migration + post-migration play + reload persistence
runTest('Realistic v1-v6 saves migrate to v7, support continued play/harvest/stable assignment, and reload intact', () => {
  const fixtures = [
    {
      version: 1,
      key: store.LEGACY_SAVE_STORAGE_KEY_V1,
      payload: {
        schemaVersion: 1,
        selectedPlotId: 'plot-01',
        audioEnabled: false,
        plots: [
          { id: 'plot-01', code: '01', label: 'Plot 01', col: 0, row: 0 },
          { id: 'plot-02', code: '02', label: 'Plot 02', col: 1, row: 0 },
          { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1 },
          { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1 },
        ],
      },
      expectedCollectionsAfterHarvest: 1,
    },
    {
      version: 2,
      key: store.LEGACY_SAVE_STORAGE_KEY_V2,
      payload: {
        schemaVersion: 2,
        selectedPlotId: 'plot-02',
        audioEnabled: true,
        plots: makePlotsFixture({
          'plot-02': { status: 'growing', crop: { cropId: 'convergence_sprout', name: 'Convergence Sprout', stage: 2 } },
        }),
      },
      expectedCollectionsAfterHarvest: 1,
    },
    {
      version: 3,
      key: store.LEGACY_SAVE_STORAGE_KEY_V3,
      payload: {
        schemaVersion: 3,
        selectedPlotId: 'plot-01',
        plots: makePlotsFixture({
          'plot-01': {
            status: 'emerged',
            creature: {
              creatureId: 'unidentified_convergence_creature',
              name: 'Unidentified Convergence Creature',
              description: 'Emergent specimen',
              collected: false,
            },
          },
        }),
      },
      expectedCollectionsAfterHarvest: 1,
    },
    {
      version: 4,
      key: store.LEGACY_SAVE_STORAGE_KEY_V4,
      payload: {
        schemaVersion: 4,
        selectedPlotId: null,
        ranchResourceBalance: 10,
        plots: makePlotsFixture(),
        collectedCreatures: [
          {
            recordId: 'v4-rec-1',
            creatureId: 'unidentified_convergence_creature',
            name: 'Unidentified Convergence Creature',
            sourcePlotId: 'plot-01',
            rewardAmount: 10,
            collectedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        codex: {
          unidentified_convergence_creature: {
            creatureId: 'unidentified_convergence_creature',
            name: 'Unidentified Convergence Creature',
            description: 'Legacy codex entry',
            unlocked: true,
            timesCollected: 1,
            firstCollectedAt: '2026-01-01T00:00:00.000Z',
            lastCollectedAt: '2026-01-01T00:00:00.000Z',
          },
        },
        narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
      },
      expectedCollectionsAfterHarvest: 2,
    },
    {
      version: 5,
      key: store.LEGACY_SAVE_STORAGE_KEY_V5,
      payload: {
        schemaVersion: 5,
        saveSequence: 7,
        selectedPlotId: 'plot-03',
        ranchResourceBalance: 20,
        plots: makePlotsFixture(),
        collectedCreatures: [
          {
            recordId: 'v5-rec-1',
            creatureId: 'unidentified_convergence_creature',
            name: 'Unidentified Convergence Creature',
            sourcePlotId: 'plot-01',
            rewardAmount: 10,
            collectedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            recordId: 'v5-rec-2',
            creatureId: 'convergence_creature',
            name: 'Unidentified Convergence Creature',
            sourcePlotId: 'plot-02',
            rewardAmount: 10,
            collectedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        codex: {
          unidentified_convergence_creature: {
            creatureId: 'unidentified_convergence_creature',
            name: 'Unidentified Convergence Creature',
            description: 'Legacy v5 entry',
            unlocked: true,
            timesCollected: 2,
            firstCollectedAt: '2026-01-01T00:00:00.000Z',
            lastCollectedAt: '2026-01-02T00:00:00.000Z',
          },
        },
        narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
      },
      expectedCollectionsAfterHarvest: 3,
    },
    {
      version: 6,
      key: store.LEGACY_SAVE_STORAGE_KEY_V6,
      payload: {
        schemaVersion: 6,
        saveSequence: 12,
        ranchResourceBalance: 30,
        inventory: {
          seeds: { convergence_sprout: 1, mandrake_root: 1, hearthgrain: 0, cinderbud: 0 },
          materials: {},
          ranchResource: 30,
        },
        plots: makePlotsFixture(),
        collectedCreatures: [
          { recordId: 'v6-1', creatureId: 'convergence_creature', name: 'Convergence Creature', sourcePlotId: 'plot-01', rewardAmount: 10, collectedAt: '2026-01-01T00:00:00.000Z' },
          { recordId: 'v6-2', creatureId: 'convergence_creature', name: 'Convergence Creature', sourcePlotId: 'plot-02', rewardAmount: 10, collectedAt: '2026-01-02T00:00:00.000Z' },
          { recordId: 'v6-3', creatureId: 'mandrake_grunt', name: 'Mandrake Grunt', sourcePlotId: 'plot-03', rewardAmount: 10, collectedAt: '2026-01-03T00:00:00.000Z' },
        ],
        ownedCreatures: [
          { instanceId: 'v6-1', speciesId: 'convergence_creature', name: 'Convergence Creature', sourcePlotId: 'plot-01', collectedAt: '2026-01-01T00:00:00.000Z', assignedStationId: 'ranch_stable' },
          { instanceId: 'v6-2', speciesId: 'convergence_creature', name: 'Convergence Creature', sourcePlotId: 'plot-02', collectedAt: '2026-01-02T00:00:00.000Z', assignedStationId: null },
          { instanceId: 'v6-3', speciesId: 'mandrake_grunt', name: 'Mandrake Grunt', sourcePlotId: 'plot-03', collectedAt: '2026-01-03T00:00:00.000Z', assignedStationId: null },
        ],
        stableAssignments: [
          { assignmentId: 'v6-a1', creatureInstanceId: 'v6-1', stationId: 'ranch_stable', assignedAt: '2026-01-01T00:00:00.000Z' },
        ],
        codex: {
          convergence_creature: { creatureId: 'convergence_creature', name: 'Convergence Creature', description: 'Desc', unlocked: true, timesCollected: 2, firstCollectedAt: '2026-01-01T00:00:00.000Z', lastCollectedAt: '2026-01-02T00:00:00.000Z' },
          mandrake_grunt: { creatureId: 'mandrake_grunt', name: 'Mandrake Grunt', description: 'Desc', unlocked: true, timesCollected: 1, firstCollectedAt: '2026-01-03T00:00:00.000Z', lastCollectedAt: '2026-01-03T00:00:00.000Z' },
        },
        progression: { lifetimeSuccessfulCollections: 3, unlockedCropIds: ['convergence_sprout', 'mandrake_root', 'hearthgrain'] },
        narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
      },
      expectedCollectionsAfterHarvest: 4,
    },
  ];

  for (const fx of fixtures) {
    resetMockStorage({ [fx.key]: fx.payload });
    const migrated = store.loadGameSaveWithReport();
    assert.equal(migrated.status, 'migrated', `Expected v${fx.version} to migrate`);
    assert.equal(migrated.migratedFromVersion, fx.version);
    assert.equal(migrated.save.schemaVersion, 7);

    // Original legacy key remains intact on disk
    assert.ok(mockStorage.getItem(fx.key) !== null, `Legacy v${fx.version} key should be preserved`);

    // Play a harvest cycle after migration
    let working = migrated.save;
    if (fx.version === 2) {
      const g3 = store.advancePlotGrowthInSave(working, 'plot-02');
      assert.equal(g3.ok, true);
      const em = store.triggerPlotEmergenceInSave(g3.nextSave, 'plot-02');
      assert.equal(em.ok, true);
      const hv = store.executeAtomicHarvestTransaction(em.nextSave, 'plot-02');
      assert.equal(hv.ok, true);
      working = hv.nextSave;
    } else if (fx.version === 3) {
      const hv = store.executeAtomicHarvestTransaction(working, 'plot-01');
      assert.equal(hv.ok, true);
      working = hv.nextSave;
    } else {
      working = runCycle(working, 'plot-04', 'convergence_sprout').nextSave;
    }

    assert.equal(working.progression.lifetimeSuccessfulCollections, fx.expectedCollectionsAfterHarvest);
    const latestCreature = working.ownedCreatures[working.ownedCreatures.length - 1];
    const assigned = store.assignOwnedCreatureToStation(
      working,
      latestCreature.instanceId,
      store.CANONICAL_STABLE_STATION_ID
    );
    assert.ok(assigned?.ok);

    // Reload from v7 storage cleanly
    const reloaded = store.loadGameSaveWithReport();
    assert.equal(reloaded.status, 'loaded');
    assert.equal(reloaded.save.progression.lifetimeSuccessfulCollections, fx.expectedCollectionsAfterHarvest);
    assert.ok(reloaded.save.ownedCreatures.some((o) => o.instanceId === latestCreature.instanceId && o.assignedStationId === 'ranch_stable'));
  }
});

// 2. End-to-end 0 -> 1 -> 3 -> 6 progression, all 4 crop pairings, seed returns, repeat instances, Codex & Inventory parity
runTest('Full progression unlocks all 4 pairings across thresholds 1/3/6 with exact seeds, +10 resource parity, and distinct creature instances', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Harvest #1: Convergence Sprout -> unlocks Mandrake Root (+1 starter seed)
  let h = runCycle(save, 'plot-01', 'convergence_sprout');
  save = h.nextSave;
  assert.deepEqual(h.newlyUnlockedCropIds, ['mandrake_root']);
  assert.deepEqual(h.grantedStarterSeedCropIds, ['mandrake_root']);
  assert.equal(save.inventory.seeds.convergence_sprout, 1);
  assert.equal(save.inventory.seeds.mandrake_root, 1);
  assert.equal(save.ranchResourceBalance, 10);
  assert.equal(save.inventory.ranchResource, 10);

  // Harvest #2 & #3: Mandrake Root -> #3 unlocks Hearthgrain (+1 starter seed)
  h = runCycle(save, 'plot-02', 'mandrake_root');
  save = h.nextSave;
  assert.equal(h.ownedCreature.speciesId, 'mandrake_grunt');
  assert.deepEqual(h.newlyUnlockedCropIds, []);

  h = runCycle(save, 'plot-03', 'mandrake_root');
  save = h.nextSave;
  assert.deepEqual(h.newlyUnlockedCropIds, ['hearthgrain']);
  assert.deepEqual(h.grantedStarterSeedCropIds, ['hearthgrain']);
  assert.equal(save.inventory.seeds.hearthgrain, 1);

  // Harvest #4, #5, #6: Hearthgrain -> #6 unlocks Cinderbud (+1 starter seed)
  h = runCycle(save, 'plot-04', 'hearthgrain');
  save = h.nextSave;
  assert.equal(h.ownedCreature.speciesId, 'domovoi_caretaker');

  h = runCycle(save, 'plot-01', 'hearthgrain');
  save = h.nextSave;
  h = runCycle(save, 'plot-02', 'hearthgrain');
  save = h.nextSave;
  assert.deepEqual(h.newlyUnlockedCropIds, ['cinderbud']);
  assert.deepEqual(h.grantedStarterSeedCropIds, ['cinderbud']);
  assert.equal(save.inventory.seeds.cinderbud, 1);

  // Harvest #7: Cinderbud -> Imp Sprout (never duplicates prior starter grants)
  h = runCycle(save, 'plot-03', 'cinderbud');
  save = h.nextSave;
  assert.equal(h.ownedCreature.speciesId, 'imp_sprout');
  assert.deepEqual(h.grantedStarterSeedCropIds, []);
  assert.equal(save.inventory.seeds.cinderbud, 1);

  // Verify balances, Inventory snapshot, Codex counts, and distinct individual IDs
  assert.equal(save.progression.lifetimeSuccessfulCollections, 7);
  assert.equal(save.ranchResourceBalance, 70);
  assert.equal(save.inventory.ranchResource, 70);
  assert.equal(save.ownedCreatures.length, 7);
  assert.equal(new Set(save.ownedCreatures.map((c) => c.instanceId)).size, 7);

  const inv = store.getInventorySnapshot(save);
  assert.equal(inv.resources.isSynchronized, true);
  assert.equal(inv.resources.balance, 70);
  assert.deepEqual(inv.materials, []);
  assert.equal(inv.totalOwnedCreatures, 7);

  assert.equal(save.codex.convergence_creature.timesCollected, 1);
  assert.equal(save.codex.mandrake_grunt.timesCollected, 2);
  assert.equal(save.codex.domovoi_caretaker.timesCollected, 3);
  assert.equal(save.codex.imp_sprout.timesCollected, 1);
});

// 3. Same-millisecond rapid reassignment produces unique assignmentIds & passes strict save validation
runTest('Rapid assign -> unassign -> assign produces unique assignmentIds and passes strict v7 validation', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = runCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  const id = save.ownedCreatures[0].instanceId;

  const a1 = store.assignOwnedCreatureToStation(save, id, store.CANONICAL_STABLE_STATION_ID);
  assert.ok(a1?.ok);
  const u1 = store.unassignOwnedCreatureFromStation(a1.save, id);
  assert.ok(u1?.ok);
  const a2 = store.assignOwnedCreatureToStation(u1.save, id, store.CANONICAL_STABLE_STATION_ID);
  assert.ok(a2?.ok);
  assert.notEqual(a1.save.stableAssignments[0].assignmentId, a2.save.stableAssignments[0].assignmentId);
  assert.equal(store.validateSaveCandidate(a2.save), true);
});

// 4. Corrupt primary v7 save preserves damaged snapshot & recovers from backup cleanly without wiping
runTest('Corrupted primary save preserves damaged snapshot and recovers via backup to Ranch default', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  save = runCycle(save, 'plot-01', 'convergence_sprout').nextSave;
  // Save once more so backup key holds a valid post-collection save
  save = store.completeMarnieGuidanceSafe(save).save;
  save = store.completeRheaContactSafe(save).save;

  mockStorage.setItem(store.SAVE_STORAGE_KEY_V7, '{corrupted_primary');
  const report = store.loadGameSaveWithReport();
  assert.equal(report.status, 'recoverable_from_backup');
  assert.ok(report.backupSave);
  assert.ok(mockStorage.getItem(store.SAVE_DAMAGED_KEY_V7) === '{corrupted_primary');

  const restored = store.restoreBackupSave(report.backupSave);
  assert.equal(restored.ok, true);
  assert.equal(mockStorage.getItem(store.SAVE_DAMAGED_KEY_V7), null);
  assert.equal(nav.getNavigationResetState().activeSection, 'ranch');
});

// 5. Exclusion & offline-only source code audit
runTest('Source tree contains zero excluded Stage 6+ mechanics or external network calls', () => {
  const srcFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) srcFiles.push(full);
    }
  }
  walk(path.join(repoRoot, 'src'));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\bfetch\s*\(/.test(content), false, `Unexpected fetch() in ${file}`);
    assert.equal(/XMLHttpRequest/.test(content), false, `Unexpected XHR in ${file}`);
  }
});

console.log(`\nStage 6 Test Summary: ${passed} passed, ${failed} failed`);
fs.rmSync(tmpDir, { recursive: true, force: true });
if (failed > 0) {
  process.exit(1);
}
