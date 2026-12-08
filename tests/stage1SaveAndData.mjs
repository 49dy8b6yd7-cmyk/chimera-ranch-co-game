import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Transpile TypeScript source modules into a temporary ESM directory so we test
// the exact production code in src/data/* and src/state/saveStore.ts.
const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage1-test-'));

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
    this.throwOnGet = false;
    this.throwOnSet = false;
    this.corruptNextReadKey = null;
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

// 1. Approved Crop & Creature Registries + Legacy Compatibility
runTest('Registries define all 4 canonical crop-to-creature pairings, 3 stages, and unlock thresholds', () => {
  assert.deepEqual(cropsMod.CROP_IDS, [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
    'cinderbud',
  ]);
  assert.deepEqual(creaturesMod.CREATURE_SPECIES_IDS, [
    'convergence_creature',
    'mandrake_grunt',
    'domovoi_caretaker',
    'imp_sprout',
  ]);

  const expectedPairings = [
    ['convergence_sprout', 'Convergence Sprout', 'convergence_creature', 'Convergence Creature', 0],
    ['mandrake_root', 'Mandrake Root', 'mandrake_grunt', 'Mandrake Grunt', 1],
    ['hearthgrain', 'Hearthgrain', 'domovoi_caretaker', 'Domovoi Caretaker', 3],
    ['cinderbud', 'Cinderbud', 'imp_sprout', 'Imp Sprout', 6],
  ];

  for (const [cropId, cropName, speciesId, speciesName, threshold] of expectedPairings) {
    const cropDef = cropsMod.getCropDefinition(cropId);
    const speciesDef = creaturesMod.getCreatureSpeciesDefinition(speciesId);
    assert.equal(cropDef.name, cropName);
    assert.equal(cropDef.creatureSpeciesId, speciesId);
    assert.equal(cropDef.unlockRequirementCollections, threshold);
    assert.equal(cropDef.stages.length, 3);
    assert.equal(speciesDef.name, speciesName);
    assert.equal(speciesDef.sourceCropId, cropId);
    assert.ok(cropDef.description.length > 0);
    assert.ok(cropDef.presentation.visualVariant.length > 0);
    assert.ok(speciesDef.presentation.visualVariant.length > 0);
  }

  // Legacy V1.0.0 compatibility mapping
  assert.equal(
    creaturesMod.normalizeCreatureSpeciesId('unidentified_convergence_creature'),
    'convergence_creature'
  );
  assert.equal(
    creaturesMod.getCreatureSpeciesDefinition('unidentified_convergence_creature').id,
    'convergence_creature'
  );
});

// 2. Fresh v7 Save Creation & Reload Persistence
runTest('Fresh save initializes inventory, ownership, stable, codex, and progression cleanly and survives reload', () => {
  resetMockStorage();
  const report = store.loadGameSaveWithReport();
  assert.equal(report.status, 'fresh');
  assert.equal(report.save.schemaVersion, 7);
  assert.equal(report.save.ranchResourceBalance, 0);
  assert.deepEqual(report.save.inventory, {
    seeds: {
      convergence_sprout: 1,
      mandrake_root: 0,
      hearthgrain: 0,
      cinderbud: 0,
    },
    materials: {},
    ranchResource: 0,
  });
  assert.deepEqual(report.save.ownedCreatures, []);
  assert.deepEqual(report.save.stableAssignments, []);
  assert.deepEqual(report.save.progression, {
    lifetimeSuccessfulCollections: 0,
    unlockedCropIds: ['convergence_sprout'],
    starterSeedGrantedCropIds: ['convergence_sprout'],
  });
  assert.equal(Object.keys(report.save.codex).length, 4);
  assert.equal(report.save.codex.convergence_creature.unlocked, false);

  const reloadReport = store.loadGameSaveWithReport();
  assert.equal(reloadReport.status, 'loaded');
  assert.equal(reloadReport.save.schemaVersion, 7);
});

// 3. Progression Thresholds
runTest('Progression unlock helper grants crops strictly at 0, 1, 3, and 6 collections', () => {
  assert.deepEqual(cropsMod.computeUnlockedCropIds(0), ['convergence_sprout']);
  assert.deepEqual(cropsMod.computeUnlockedCropIds(1), [
    'convergence_sprout',
    'mandrake_root',
  ]);
  assert.deepEqual(cropsMod.computeUnlockedCropIds(2), [
    'convergence_sprout',
    'mandrake_root',
  ]);
  assert.deepEqual(cropsMod.computeUnlockedCropIds(3), [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
  ]);
  assert.deepEqual(cropsMod.computeUnlockedCropIds(5), [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
  ]);
  assert.deepEqual(cropsMod.computeUnlockedCropIds(6), [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
    'cinderbud',
  ]);
});

// 4. V5 -> V7 Migration (Preserving Active Plot, Emerged Creature, Resource, Codex, Narrative & Legacy Key)
runTest('Migrates realistic v5 save without losing progress or mutating original v5 key', () => {
  const v5Save = {
    schemaVersion: 5,
    saveSequence: 19,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: 'plot-02',
    plots: [
      {
        id: 'plot-01',
        code: '01',
        label: 'Plot 01',
        col: 0,
        row: 0,
        status: 'emerged',
        crop: null,
        creature: {
          creatureId: 'unidentified_convergence_creature',
          name: 'Unidentified Convergence Creature',
          description: 'A gentle sprout creature.',
          collected: false,
        },
      },
      {
        id: 'plot-02',
        code: '02',
        label: 'Plot 02',
        col: 1,
        row: 0,
        status: 'growing',
        crop: { cropId: 'convergence_sprout', name: 'Convergence Sprout', stage: 2 },
        creature: null,
      },
      { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1, status: 'prepared', crop: null, creature: null },
      { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1, status: 'empty', crop: null, creature: null },
    ],
    ranchResourceBalance: 30,
    collectedCreatures: [
      {
        recordId: 'rec-1',
        creatureId: 'unidentified_convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-01',
        rewardAmount: 10,
        collectedAt: '2026-01-01T10:00:00.000Z',
      },
      {
        recordId: 'rec-2',
        creatureId: 'unidentified_convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-02',
        rewardAmount: 10,
        collectedAt: '2026-01-02T10:00:00.000Z',
      },
      {
        recordId: 'rec-3',
        creatureId: 'unidentified_convergence_creature',
        name: 'Unidentified Convergence Creature',
        sourcePlotId: 'plot-03',
        rewardAmount: 10,
        collectedAt: '2026-01-03T10:00:00.000Z',
      },
    ],
    codex: {
      unidentified_convergence_creature: {
        creatureId: 'unidentified_convergence_creature',
        name: 'Unidentified Convergence Creature',
        description: 'A gentle sprout creature.',
        unlocked: true,
        timesCollected: 3,
        firstCollectedAt: '2026-01-01T10:00:00.000Z',
        lastCollectedAt: '2026-01-03T10:00:00.000Z',
      },
    },
    narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
    audioEnabled: false,
    updatedAt: '2026-01-03T10:00:00.000Z',
  };

  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V5]: v5Save });
  const report = store.loadGameSaveWithReport();
  assert.equal(report.status, 'migrated');
  assert.equal(report.migratedFromVersion, 5);
  assert.equal(report.save.schemaVersion, 7);
  assert.equal(report.save.ranchResourceBalance, 30);
  assert.equal(report.save.inventory.ranchResource, 30);
  assert.equal(report.save.audioEnabled, false);
  assert.equal(report.save.narrative.rheaContactCompleted, true);
  assert.equal(report.save.plots[0].status, 'emerged');
  assert.equal(report.save.plots[0].creature.creatureId, 'convergence_creature');
  assert.equal(report.save.plots[1].crop.stage, 2);
  assert.equal(report.save.ownedCreatures.length, 3);
  assert.deepEqual(
    report.save.ownedCreatures.map((c) => c.instanceId),
    ['rec-1', 'rec-2', 'rec-3']
  );
  assert.equal(report.save.codex.convergence_creature.unlocked, true);
  assert.equal(report.save.codex.convergence_creature.timesCollected, 3);
  assert.equal(report.save.progression.lifetimeSuccessfulCollections, 3);
  assert.deepEqual(report.save.progression.unlockedCropIds, [
    'convergence_sprout',
    'mandrake_root',
    'hearthgrain',
  ]);
  // Original legacy v5 key remains untouched
  assert.ok(mockStorage.getItem(store.LEGACY_SAVE_STORAGE_KEY_V5) !== null);
});

// 5. Legacy v1-v4 Migration Preservation
runTest('Migrates legacy v1 through v4 saves cleanly', () => {
  const v1 = {
    schemaVersion: 1,
    selectedPlotId: 'plot-03',
    plots: [
      { id: 'plot-01', code: '01', label: 'Plot 01', col: 0, row: 0 },
      { id: 'plot-02', code: '02', label: 'Plot 02', col: 1, row: 0 },
      { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1 },
      { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1 },
    ],
    audioEnabled: true,
  };
  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V1]: v1 });
  const r1 = store.loadGameSaveWithReport();
  assert.equal(r1.status, 'migrated');
  assert.equal(r1.migratedFromVersion, 1);
  assert.equal(r1.save.selectedPlotId, 'plot-03');
  assert.equal(r1.save.schemaVersion, 7);

  const v3 = {
    schemaVersion: 3,
    plots: [
      {
        id: 'plot-01',
        code: '01',
        label: 'Plot 01',
        col: 0,
        row: 0,
        status: 'emerged',
        crop: null,
        creature: {
          creatureId: 'unidentified_convergence_creature',
          name: 'Unidentified Convergence Creature',
          description: 'desc',
          collected: false,
        },
      },
    ],
  };
  resetMockStorage({ [store.LEGACY_SAVE_STORAGE_KEY_V3]: v3 });
  const r3 = store.loadGameSaveWithReport();
  assert.equal(r3.status, 'migrated');
  assert.equal(r3.migratedFromVersion, 3);
  assert.equal(r3.save.plots[0].creature.creatureId, 'convergence_creature');
});

// 6. Malformed Legacy / Primary Save Preservation & Backup Recovery
runTest('Preserves malformed legacy save and recovers from v5 backup when available', () => {
  const validV5Backup = {
    schemaVersion: 5,
    saveSequence: 8,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: store.createDefaultSave().plots,
    ranchResourceBalance: 10,
    collectedCreatures: [
      {
        recordId: 'b-1',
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
        description: 'desc',
        unlocked: true,
        timesCollected: 1,
        firstCollectedAt: '2026-01-01T00:00:00.000Z',
        lastCollectedAt: '2026-01-01T00:00:00.000Z',
      },
    },
    narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: false },
    audioEnabled: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  resetMockStorage({
    [store.LEGACY_SAVE_STORAGE_KEY_V5]: '{"schemaVersion":5,"plots":"CORRUPT"}',
    [store.LEGACY_SAVE_BACKUP_KEY_V5]: validV5Backup,
  });

  const report = store.loadGameSaveWithReport();
  assert.equal(report.status, 'recoverable_from_backup');
  assert.equal(report.backupSave.ranchResourceBalance, 10);
  assert.equal(
    mockStorage.getItem(store.LEGACY_SAVE_STORAGE_KEY_V5),
    '{"schemaVersion":5,"plots":"CORRUPT"}'
  );
  assert.equal(
    mockStorage.getItem(store.SAVE_DAMAGED_KEY_V7),
    '{"schemaVersion":5,"plots":"CORRUPT"}'
  );
});

// 7. Defensive Validation Rejects Invalid / Tampered Saves
runTest('Defensive validation rejects duplicate creature IDs, invalid crops/species, negative inventory, bad stable assignments, and inconsistent codex/progression', () => {
  const base = store.createDefaultSave();
  assert.equal(store.validateSaveCandidate(base), true);

  // Invalid crop ID on plot
  const badCropPlot = structuredClone(base);
  badCropPlot.plots[0] = {
    ...badCropPlot.plots[0],
    status: 'planted',
    crop: { cropId: 'moon_melon', name: 'Moon Melon', stage: 1 },
  };
  assert.equal(store.validateSaveCandidate(badCropPlot), false);

  // Invalid creature species ID on plot
  const badSpeciesPlot = structuredClone(base);
  badSpeciesPlot.plots[0] = {
    ...badSpeciesPlot.plots[0],
    status: 'emerged',
    creature: {
      creatureId: 'dragon_fake',
      name: 'Fake',
      description: 'Fake',
      collected: false,
    },
  };
  assert.equal(store.validateSaveCandidate(badSpeciesPlot), false);

  // Negative seed / material / resource quantities
  const negSeed = structuredClone(base);
  negSeed.inventory.seeds.convergence_sprout = -1;
  assert.equal(store.validateSaveCandidate(negSeed), false);

  const negMaterial = structuredClone(base);
  negMaterial.inventory.materials.ash = -2;
  assert.equal(store.validateSaveCandidate(negMaterial), false);

  const negResource = structuredClone(base);
  negResource.ranchResourceBalance = -10;
  negResource.inventory.ranchResource = -10;
  assert.equal(store.validateSaveCandidate(negResource), false);

  const desyncedResource = structuredClone(base);
  desyncedResource.ranchResourceBalance = 10;
  desyncedResource.inventory.ranchResource = 0;
  assert.equal(store.validateSaveCandidate(desyncedResource), false);

  // Duplicate owned creature instanceIds
  const dupCreature = structuredClone(base);
  dupCreature.codex.convergence_creature.unlocked = true;
  dupCreature.codex.convergence_creature.timesCollected = 2;
  dupCreature.progression.lifetimeSuccessfulCollections = 2;
  dupCreature.progression.unlockedCropIds = ['convergence_sprout', 'mandrake_root'];
  dupCreature.ownedCreatures = [
    {
      instanceId: 'same-id',
      speciesId: 'convergence_creature',
      name: 'Convergence Creature',
      sourcePlotId: 'plot-01',
      collectedAt: '2026-01-01T00:00:00.000Z',
      assignedStationId: null,
    },
    {
      instanceId: 'same-id',
      speciesId: 'convergence_creature',
      name: 'Convergence Creature',
      sourcePlotId: 'plot-02',
      collectedAt: '2026-01-01T00:01:00.000Z',
      assignedStationId: null,
    },
  ];
  assert.equal(store.validateSaveCandidate(dupCreature), false);

  // Multiple simultaneous stable assignments for the same creature
  const dupStable = structuredClone(base);
  dupStable.codex.convergence_creature.unlocked = true;
  dupStable.codex.convergence_creature.timesCollected = 1;
  dupStable.progression.lifetimeSuccessfulCollections = 1;
  dupStable.progression.unlockedCropIds = ['convergence_sprout', 'mandrake_root'];
  dupStable.ownedCreatures = [
    {
      instanceId: 'c-1',
      speciesId: 'convergence_creature',
      name: 'Convergence Creature',
      sourcePlotId: 'plot-01',
      collectedAt: '2026-01-01T00:00:00.000Z',
      assignedStationId: 'station-a',
    },
  ];
  dupStable.stableAssignments = [
    {
      assignmentId: 'a-1',
      creatureInstanceId: 'c-1',
      stationId: 'station-a',
      assignedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assignmentId: 'a-2',
      creatureInstanceId: 'c-1',
      stationId: 'station-b',
      assignedAt: '2026-01-01T00:01:00.000Z',
    },
  ];
  assert.equal(store.validateSaveCandidate(dupStable), false);

  // Stable assignment referencing missing owned creature
  const orphanStable = structuredClone(dupStable);
  orphanStable.ownedCreatures[0].assignedStationId = null;
  orphanStable.stableAssignments = [
    {
      assignmentId: 'a-1',
      creatureInstanceId: 'does-not-exist',
      stationId: 'station-a',
      assignedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert.equal(store.validateSaveCandidate(orphanStable), false);

  // Invalid progression unlocks (locked crop injected early)
  const illegalUnlock = structuredClone(base);
  illegalUnlock.progression.unlockedCropIds = ['convergence_sprout', 'cinderbud'];
  assert.equal(store.validateSaveCandidate(illegalUnlock), false);

  // Inconsistent codex vs owned creature
  const badCodex = structuredClone(dupStable);
  badCodex.ownedCreatures[0].assignedStationId = null;
  badCodex.stableAssignments = [];
  badCodex.codex.convergence_creature.unlocked = false;
  badCodex.codex.convergence_creature.timesCollected = 0;
  assert.equal(store.validateSaveCandidate(badCodex), false);
});

// 8. Creature Ownership vs Codex vs Stable Assignments + Unassignment Rules
runTest('Creature ownership distinguishes multiple individuals of same species and unassigning preserves ownership & lifetime count', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Prepare 2 emerged creatures of the same species and harvest both via atomic transaction
  save.plots[0] = {
    ...save.plots[0],
    status: 'emerged',
    crop: null,
    creature: store.createDefaultEmergedCreature('convergence_creature'),
  };
  const h1 = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(h1.ok, true);
  assert.equal(h1.newlyUnlockedSpecies, true);
  assert.deepEqual(h1.newlyUnlockedCropIds, ['mandrake_root']);
  save = h1.nextSave;

  save.plots[1] = {
    ...save.plots[1],
    status: 'emerged',
    crop: null,
    creature: store.createDefaultEmergedCreature('convergence_creature'),
  };
  const h2 = store.executeAtomicHarvestTransaction(save, 'plot-02');
  assert.equal(h2.ok, true);
  assert.equal(h2.newlyUnlockedSpecies, false);
  save = h2.nextSave;

  assert.equal(save.ownedCreatures.length, 2);
  assert.notEqual(save.ownedCreatures[0].instanceId, save.ownedCreatures[1].instanceId);
  assert.equal(save.codex.convergence_creature.timesCollected, 2);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 2);

  // Assign first creature to station-1
  const assigned = store.assignOwnedCreatureToStation(
    save,
    save.ownedCreatures[0].instanceId,
    'station-1'
  );
  assert.ok(assigned && assigned.ok);
  save = assigned.save;
  assert.equal(save.stableAssignments.length, 1);

  // Prevent simultaneous second assignment of same creature
  const doubleAssign = store.assignOwnedCreatureToStation(
    save,
    save.ownedCreatures[0].instanceId,
    'station-2'
  );
  assert.equal(doubleAssign, null);

  // Unassign preserves ownership and lifetime collections
  const unassigned = store.unassignOwnedCreatureFromStation(
    save,
    save.ownedCreatures[0].instanceId
  );
  assert.ok(unassigned && unassigned.ok);
  save = unassigned.save;
  assert.equal(save.stableAssignments.length, 0);
  assert.equal(save.ownedCreatures.length, 2);
  assert.equal(save.ownedCreatures[0].assignedStationId, null);
  assert.equal(save.progression.lifetimeSuccessfulCollections, 2);
});

// 9. Atomic Harvest Transaction (All 9 Steps, Duplicate-Tap Prevention, and Rollback on Failure)
runTest('Atomic harvest executes all 9 steps, prevents duplicate harvest/rewards, and rolls back cleanly on persistence failure', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Reject harvest when plot is not ready (empty/growing)
  const notReady = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(notReady.ok, false);
  assert.equal(notReady.errorReason, 'plot_not_ready');
  assert.equal(notReady.nextSave.ranchResourceBalance, 0);

  // Emerge a Hearthgrain -> Domovoi Caretaker on plot-01
  save.plots[0] = {
    ...save.plots[0],
    status: 'emerged',
    crop: null,
    creature: store.createDefaultEmergedCreature('domovoi_caretaker'),
  };
  save = store.persistGameSaveSafe(save).save;

  // Simulate storage write failure -> total atomic rollback, zero partial state!
  mockStorage.throwOnSet = true;
  const failedTx = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(failedTx.ok, false);
  assert.equal(failedTx.errorReason, 'persistence_failed');
  assert.equal(failedTx.nextSave.ranchResourceBalance, 0);
  assert.equal(failedTx.nextSave.ownedCreatures.length, 0);
  assert.equal(failedTx.nextSave.plots[0].status, 'emerged');
  mockStorage.throwOnSet = false;

  // Successful atomic harvest
  const tx = store.executeAtomicHarvestTransaction(save, 'plot-01');
  assert.equal(tx.ok, true);
  assert.equal(tx.persisted, true);
  assert.equal(tx.rewardAmount, 10);
  assert.equal(tx.returnedSeedCropId, 'hearthgrain');
  assert.equal(tx.returnedSeedAmount, 1);
  assert.equal(tx.newlyUnlockedSpecies, true);
  assert.equal(tx.nextSave.ranchResourceBalance, 10);
  assert.equal(tx.nextSave.inventory.ranchResource, 10);
  assert.equal(tx.nextSave.inventory.seeds.hearthgrain, 1);
  assert.equal(tx.nextSave.ownedCreatures.length, 1);
  assert.equal(tx.nextSave.ownedCreatures[0].speciesId, 'domovoi_caretaker');
  assert.equal(tx.nextSave.codex.domovoi_caretaker.unlocked, true);
  assert.equal(tx.nextSave.codex.domovoi_caretaker.timesCollected, 1);
  assert.equal(tx.nextSave.progression.lifetimeSuccessfulCollections, 1);
  assert.equal(tx.nextSave.plots[0].status, 'empty');
  assert.equal(tx.nextSave.plots[0].creature, null);

  // Duplicate harvest attempt on the now-empty plot yields zero duplicate rewards
  const dupTx = store.executeAtomicHarvestTransaction(tx.nextSave, 'plot-01');
  assert.equal(dupTx.ok, false);
  assert.equal(dupTx.errorReason, 'plot_not_ready');
  assert.equal(dupTx.nextSave.ranchResourceBalance, 10);
  assert.equal(dupTx.nextSave.ownedCreatures.length, 1);

  // Reload confirms persistence
  const reloaded = store.loadGameSaveWithReport().save;
  assert.equal(reloaded.ranchResourceBalance, 10);
  assert.equal(reloaded.ownedCreatures.length, 1);
  assert.equal(reloaded.inventory.seeds.hearthgrain, 1);
});

// 10. V1.0.0 Regression & Nonnegative Inventory Helpers
runTest('V1.0.0 collectCreatureFromSave and inventory helpers maintain compatibility and prevent negatives', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;

  // Negative seed / material adjustments are rejected
  assert.equal(store.adjustSeedCountInSave(save, 'convergence_sprout', -2), null);
  assert.equal(store.adjustMaterialCountInSave(save, 'ember_dust', -1), null);

  const addMat = store.adjustMaterialCountInSave(save, 'ember_dust', 3);
  assert.ok(addMat && addMat.ok);
  save = addMat.save;
  assert.equal(save.inventory.materials.ember_dust, 3);

  // V1.0.0 emerged creature using legacy ID or canonical ID works via collectCreatureFromSave
  save.plots[0] = {
    ...save.plots[0],
    status: 'emerged',
    crop: null,
    creature: store.createDefaultEmergedCreature(),
  };

  const collected = store.collectCreatureFromSave(save, 'plot-01');
  assert.ok(collected);
  assert.equal(collected.creatureName, store.FIRST_CREATURE_TEMP_NAME);
  assert.equal(collected.rewardAmount, 10);
  assert.equal(collected.nextSave.ranchResourceBalance, 10);
  assert.equal(collected.nextSave.inventory.seeds.convergence_sprout, 2);
  assert.equal(collected.nextSave.ownedCreatures.length, 1);
  assert.equal(store.getStarterCodexEntry(collected.nextSave).unlocked, true);

  // Narrative unlocks cleanly after first creature + Marnie guidance
  const marnie = store.completeMarnieGuidanceSafe(collected.nextSave);
  assert.equal(marnie.ok, true);
  assert.equal(store.getNarrativeStatus(marnie.save).rheaContactAvailable, true);
  const rhea = store.completeRheaContactSafe(marnie.save);
  assert.ok(rhea && rhea.ok);
  assert.equal(store.getNarrativeStatus(rhea.save).nextObjectiveDisplayed, true);
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nStage 1 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
