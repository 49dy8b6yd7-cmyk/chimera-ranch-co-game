import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase3-m1-test-'));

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

const creaturesMod = await import(pathToFileURL(path.join(tmpDir, 'data/creatures.mjs')).href);
const materialsMod = await import(pathToFileURL(path.join(tmpDir, 'data/materials.mjs')).href);
const stationsMod = await import(pathToFileURL(path.join(tmpDir, 'data/stations.mjs')).href);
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

function makeRichV7Save({ ownedCreatures = [], stableAssignments = [], materials = {} } = {}) {
  const base = storeV7.createDefaultSave();
  const speciesCounts = {
    convergence_creature: 0,
    mandrake_grunt: 0,
    domovoi_caretaker: 0,
    imp_sprout: 0,
  };
  for (const c of ownedCreatures) {
    speciesCounts[c.speciesId] += 1;
  }

  const totalCount = ownedCreatures.length;
  const unlockedCrops = ['convergence_sprout'];
  if (totalCount >= 1) unlockedCrops.push('mandrake_root');
  if (totalCount >= 3) unlockedCrops.push('hearthgrain');
  if (totalCount >= 6) unlockedCrops.push('cinderbud');

  const codex = { ...base.codex };
  for (const speciesId of creaturesMod.CREATURE_SPECIES_IDS) {
    const count = speciesCounts[speciesId];
    if (count > 0) {
      codex[speciesId] = {
        ...codex[speciesId],
        unlocked: true,
        timesCollected: count,
        firstCollectedAt: '2026-01-01T00:00:00.000Z',
        lastCollectedAt: '2026-01-05T00:00:00.000Z',
      };
    }
  }

  return {
    ...base,
    schemaVersion: 7,
    saveSequence: 14,
    ranchResourceBalance: totalCount * 10,
    inventory: {
      seeds: {
        convergence_sprout: 3,
        mandrake_root: totalCount >= 1 ? 2 : 0,
        hearthgrain: totalCount >= 3 ? 1 : 0,
        cinderbud: totalCount >= 6 ? 1 : 0,
      },
      materials,
      ranchResource: totalCount * 10,
    },
    collectedCreatures: ownedCreatures.map((c) => ({
      recordId: `rec-${c.instanceId}`,
      creatureId: c.speciesId,
      name: c.name,
      sourcePlotId: c.sourcePlotId,
      rewardAmount: 10,
      collectedAt: c.collectedAt,
    })),
    ownedCreatures,
    stableAssignments,
    codex,
    progression: {
      lifetimeSuccessfulCollections: totalCount,
      unlockedCropIds: unlockedCrops,
      starterSeedGrantedCropIds: unlockedCrops,
    },
    narrative: {
      marnieGuidanceCompleted: totalCount > 0,
      rheaContactCompleted: totalCount > 0,
    },
    audioEnabled: false,
    updatedAt: '2026-01-05T12:00:00.000Z',
  };
}

// =========================================================================
// 1. REGISTRY TESTS
// =========================================================================

runTest('Station registry defines exactly 4 unique stations, resolved materials, thresholds, and affinities', () => {
  const stations = stationsMod.getAllWorkStationDefinitions();
  assert.equal(stations.length, 4);

  const uniqueIds = new Set(stations.map((s) => s.id));
  assert.equal(uniqueIds.size, 4);

  const expected = [
    ['convergence_anchor', 'Convergence Anchor', 'convergence_anchor', 'aether_dust', 0],
    ['earthwork', 'Earthwork Terrace', 'earthwork', 'rich_loam', 1],
    ['hearthkeeping', 'Hearthkeeping Nook', 'hearthkeeping', 'woven_charm', 3],
    ['embercraft', 'Embercraft Forge', 'embercraft', 'ember_spark', 6],
  ];

  for (const [id, name, affinity, materialId, threshold] of expected) {
    assert.equal(stationsMod.isWorkStationId(id), true);
    const def = stationsMod.getWorkStationDefinition(id);
    assert.equal(def.name, name);
    assert.equal(def.nativeAffinity, affinity);
    assert.equal(def.materialId, materialId);
    assert.equal(def.unlockRequirementCollections, threshold);
    assert.ok(def.description.trim().length > 0);
    assert.ok(def.presentation.iconKey.trim().length > 0);
    assert.equal(materialsMod.isMaterialId(def.materialId), true);
    assert.equal(materialsMod.getMaterialDefinition(def.materialId).sourceStationId, id);
    assert.equal(stationsMod.getWorkStationForAffinity(affinity)?.id, id);
  }

  assert.equal(stationsMod.isWorkStationId('ranch_stable'), false);
  assert.deepEqual(stationsMod.computeUnlockedWorkStationIds(0), ['convergence_anchor']);
  assert.deepEqual(stationsMod.computeUnlockedWorkStationIds(1), ['convergence_anchor', 'earthwork']);
  assert.deepEqual(stationsMod.computeUnlockedWorkStationIds(3), [
    'convergence_anchor',
    'earthwork',
    'hearthkeeping',
  ]);
  assert.deepEqual(stationsMod.computeUnlockedWorkStationIds(6), [
    'convergence_anchor',
    'earthwork',
    'hearthkeeping',
    'embercraft',
  ]);

  // Every species native affinity resolves to a canonical station
  for (const species of creaturesMod.getAllCreatureSpeciesDefinitions()) {
    const station = stationsMod.getWorkStationForAffinity(species.stableAffinity);
    assert.ok(station, `Missing station for affinity ${species.stableAffinity}`);
  }
});

runTest('Material registry defines exactly 4 approved materials with matching display names and icons', () => {
  const materials = materialsMod.getAllMaterialDefinitions();
  assert.equal(materials.length, 4);
  assert.deepEqual(materialsMod.MATERIAL_IDS, [
    'aether_dust',
    'rich_loam',
    'woven_charm',
    'ember_spark',
  ]);

  const expectedNames = {
    aether_dust: 'Aether Dust',
    rich_loam: 'Rich Loam',
    woven_charm: 'Woven Charm',
    ember_spark: 'Ember Spark',
  };

  for (const mat of materials) {
    assert.equal(mat.name, expectedNames[mat.id]);
    assert.ok(mat.description.trim().length > 0);
    assert.ok(mat.presentation.iconKey.trim().length > 0);
    assert.equal(storeV8.formatMaterialDisplayNameV8(mat.id), expectedNames[mat.id]);
  }
});

runTest('Bond level derivation maps careCount boundaries strictly and requires no persisted bondLevel', () => {
  assert.equal(storeV8.deriveBondLevelFromCareCount(-5), 1);
  assert.equal(storeV8.deriveBondLevelFromCareCount(0), 1);
  assert.equal(storeV8.deriveBondLevelFromCareCount(1), 1);
  assert.equal(storeV8.deriveBondLevelFromCareCount(2), 2);
  assert.equal(storeV8.deriveBondLevelFromCareCount(4), 2);
  assert.equal(storeV8.deriveBondLevelFromCareCount(5), 3);
  assert.equal(storeV8.deriveBondLevelFromCareCount(8), 3);
  assert.equal(storeV8.deriveBondLevelFromCareCount(9), 4);
  assert.equal(storeV8.deriveBondLevelFromCareCount(14), 4);
  assert.equal(storeV8.deriveBondLevelFromCareCount(15), 5);
  assert.equal(storeV8.deriveBondLevelFromCareCount(42), 5);
});

// =========================================================================
// 2. MIGRATION TESTS
// =========================================================================

runTest('Valid v7 save migrates cleanly to v8 preserving creatures, names, materials, seeds, resources, Codex, and v7 keys', () => {
  const v7Save = makeRichV7Save({
    materials: { aether_dust: 4, rich_loam: 2, custom_legacy_relic: 1 },
    ownedCreatures: [
      {
        instanceId: 'cr-1',
        speciesId: 'convergence_creature',
        name: 'Starlight Pip',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      {
        instanceId: 'cr-2',
        speciesId: 'mandrake_grunt',
        name: 'Mandrake Grunt',
        sourcePlotId: 'plot-02',
        collectedAt: '2026-01-02T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      {
        assignmentId: 'asg-1',
        creatureInstanceId: 'cr-1',
        stationId: 'ranch_stable',
        assignedAt: '2026-01-01T11:00:00.000Z',
      },
      {
        assignmentId: 'asg-2',
        creatureInstanceId: 'cr-2',
        stationId: 'ranch_stable',
        assignedAt: '2026-01-02T11:00:00.000Z',
      },
    ],
  });
  v7Save.customUnrelatedFlag = 'preserve-me';
  const originalSnapshotJson = JSON.stringify(v7Save);

  resetMockStorage({
    [storeV7.SAVE_STORAGE_KEY_V7]: v7Save,
    [storeV7.SAVE_BACKUP_KEY_V7]: v7Save,
  });

  const report = storeV8.loadV8SaveWithReport();
  assert.equal(report.status, 'migrated');
  assert.equal(report.migratedFromVersion, 7);
  assert.equal(report.save.schemaVersion, 8);
  assert.equal(storeV8.validateV8SaveCandidate(report.save), true);

  // Source v7 JS object and localStorage v7 keys were never mutated or removed
  assert.equal(JSON.stringify(v7Save), originalSnapshotJson);
  assert.equal(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7), originalSnapshotJson);
  assert.equal(mockStorage.getItem(storeV7.SAVE_BACKUP_KEY_V7), originalSnapshotJson);

  // Unrelated field & inventory/progression preserved
  assert.equal(report.save.customUnrelatedFlag, 'preserve-me');
  assert.deepEqual(report.save.inventory.materials, {
    aether_dust: 4,
    rich_loam: 2,
    custom_legacy_relic: 1,
  });
  assert.equal(report.save.inventory.seeds.convergence_sprout, 3);
  assert.equal(report.save.inventory.seeds.mandrake_root, 2);
  assert.equal(report.save.ranchResourceBalance, 20);
  assert.equal(report.save.inventory.ranchResource, 20);
  assert.equal(report.save.codex.convergence_creature.timesCollected, 1);
  assert.equal(report.save.codex.mandrake_grunt.timesCollected, 1);
  assert.equal(report.save.audioEnabled, false);

  // Owned creatures keep identities, nicknames, initialized care fields, no persisted bondLevel, and migrate to native stations
  assert.equal(report.save.ownedCreatures.length, 2);
  assert.equal(report.save.ownedCreatures[0].name, 'Starlight Pip');
  assert.equal(report.save.ownedCreatures[0].assignedStationId, 'convergence_anchor');
  assert.equal(report.save.ownedCreatures[0].careCount, 0);
  assert.equal(report.save.ownedCreatures[0].careReady, true);
  assert.equal(report.save.ownedCreatures[0].workCycleCounter, 0);
  assert.equal('bondLevel' in report.save.ownedCreatures[0], false);

  assert.equal(report.save.ownedCreatures[1].assignedStationId, 'earthwork');
  assert.equal(report.save.ownedCreatures[1].careCount, 0);
  assert.equal(report.save.ownedCreatures[1].careReady, true);
  assert.equal(report.save.ownedCreatures[1].workCycleCounter, 0);

  assert.deepEqual(
    report.save.stableAssignments.map((a) => [a.creatureInstanceId, a.stationId]),
    [
      ['cr-1', 'convergence_anchor'],
      ['cr-2', 'earthwork'],
    ]
  );

  // Repeating migration produces equivalent v8 output
  const repeatA = storeV8.migrateV7ToV8(v7Save);
  const repeatB = storeV8.migrateV7ToV8(v7Save);
  assert.deepEqual(repeatA, repeatB);
});

runTest('Multiple same-affinity creatures migrate deterministically by collection timestamp then array position, leaving overflow unassigned', () => {
  const v7Save = makeRichV7Save({
    ownedCreatures: [
      // Later timestamp, index 0 -> loses to tie/earlier timestamp
      {
        instanceId: 'conv-late',
        speciesId: 'convergence_creature',
        name: 'Late Sprout',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-03T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      // Earliest timestamp, index 1 -> SHOULD WIN convergence_anchor!
      {
        instanceId: 'conv-early-a',
        speciesId: 'convergence_creature',
        name: 'Early First',
        sourcePlotId: 'plot-02',
        collectedAt: '2026-01-01T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      // Same earliest timestamp, index 2 -> loses tie-breaker to index 1
      {
        instanceId: 'conv-early-b',
        speciesId: 'convergence_creature',
        name: 'Early Second',
        sourcePlotId: 'plot-03',
        collectedAt: '2026-01-01T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      // Different species all assigned to ranch_stable -> win their respective native stations
      {
        instanceId: 'dom-1',
        speciesId: 'domovoi_caretaker',
        name: 'Domovoi Caretaker',
        sourcePlotId: 'plot-04',
        collectedAt: '2026-01-04T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      {
        instanceId: 'imp-1',
        speciesId: 'imp_sprout',
        name: 'Imp Sprout',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-05T10:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      { assignmentId: 'a0', creatureInstanceId: 'conv-late', stationId: 'ranch_stable', assignedAt: '2026-01-03T12:00:00.000Z' },
      { assignmentId: 'a1', creatureInstanceId: 'conv-early-a', stationId: 'ranch_stable', assignedAt: '2026-01-01T12:00:00.000Z' },
      { assignmentId: 'a2', creatureInstanceId: 'conv-early-b', stationId: 'ranch_stable', assignedAt: '2026-01-01T12:05:00.000Z' },
      { assignmentId: 'a3', creatureInstanceId: 'dom-1', stationId: 'ranch_stable', assignedAt: '2026-01-04T12:00:00.000Z' },
      { assignmentId: 'a4', creatureInstanceId: 'imp-1', stationId: 'ranch_stable', assignedAt: '2026-01-05T12:00:00.000Z' },
    ],
  });

  const v8 = storeV8.migrateV7ToV8(v7Save);
  assert.ok(v8);
  assert.equal(storeV8.validateV8SaveCandidate(v8), true);
  assert.equal(v8.ownedCreatures.length, 5);

  const byId = Object.fromEntries(v8.ownedCreatures.map((c) => [c.instanceId, c]));
  assert.equal(byId['conv-early-a'].assignedStationId, 'convergence_anchor');
  assert.equal(byId['conv-early-b'].assignedStationId, null);
  assert.equal(byId['conv-late'].assignedStationId, null);
  assert.equal(byId['dom-1'].assignedStationId, 'hearthkeeping');
  assert.equal(byId['imp-1'].assignedStationId, 'embercraft');

  assert.equal(v8.stableAssignments.length, 3);
  assert.deepEqual(
    v8.stableAssignments.map((a) => [a.creatureInstanceId, a.stationId]),
    [
      ['conv-early-a', 'convergence_anchor'],
      ['dom-1', 'hearthkeeping'],
      ['imp-1', 'embercraft'],
    ]
  );
});

runTest('Legacy v1 and v6 saves chain cleanly through v7 to valid v8 saves without dropping progress', () => {
  const v1 = {
    schemaVersion: 1,
    selectedPlotId: 'plot-02',
    plots: [
      { id: 'plot-01', code: '01', label: 'Plot 01', col: 0, row: 0 },
      { id: 'plot-02', code: '02', label: 'Plot 02', col: 1, row: 0 },
      { id: 'plot-03', code: '03', label: 'Plot 03', col: 0, row: 1 },
      { id: 'plot-04', code: '04', label: 'Plot 04', col: 1, row: 1 },
    ],
    audioEnabled: true,
  };
  resetMockStorage({ [storeV7.LEGACY_SAVE_STORAGE_KEY_V1]: v1 });
  const r1 = storeV8.loadV8SaveWithReport();
  assert.equal(r1.status, 'migrated');
  assert.equal(r1.migratedFromVersion, 1);
  assert.equal(r1.save.schemaVersion, 8);
  assert.equal(r1.save.selectedPlotId, 'plot-02');
  assert.equal(storeV8.validateV8SaveCandidate(r1.save), true);

  const base = storeV7.createDefaultSave();
  const v6 = {
    schemaVersion: 6,
    saveSequence: 9,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: base.plots,
    ranchResourceBalance: 10,
    inventory: {
      seeds: { convergence_sprout: 1, mandrake_root: 0, hearthgrain: 0, cinderbud: 0 },
      materials: { aether_dust: 2 },
      ranchResource: 10,
    },
    collectedCreatures: [
      {
        recordId: 'v6-rec-1',
        creatureId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        rewardAmount: 10,
        collectedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    ownedCreatures: [
      {
        instanceId: 'v6-c-1',
        speciesId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      {
        assignmentId: 'v6-a-1',
        creatureInstanceId: 'v6-c-1',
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
    narrative: { marnieGuidanceCompleted: true, rheaContactCompleted: true },
    audioEnabled: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  resetMockStorage({ [storeV7.LEGACY_SAVE_STORAGE_KEY_V6]: v6 });
  const r6 = storeV8.loadV8SaveWithReport();
  assert.equal(r6.status, 'migrated');
  assert.equal(r6.migratedFromVersion, 6);
  assert.equal(r6.save.schemaVersion, 8);
  // v6->v7 backfilled 1 mandrake_root starter seed, then v7->v8 converted ranch_stable -> convergence_anchor
  assert.equal(r6.save.inventory.seeds.mandrake_root, 1);
  assert.equal(r6.save.inventory.materials.aether_dust, 2);
  assert.equal(r6.save.ownedCreatures[0].assignedStationId, 'convergence_anchor');
  assert.equal(r6.save.ownedCreatures[0].careCount, 0);
  assert.equal(r6.save.ownedCreatures[0].careReady, true);
  assert.equal(r6.save.ownedCreatures[0].workCycleCounter, 0);
  assert.equal(storeV8.validateV8SaveCandidate(r6.save), true);
  assert.ok(mockStorage.getItem(storeV7.LEGACY_SAVE_STORAGE_KEY_V6) !== null);
});

// =========================================================================
// 3. VALIDATION TESTS
// =========================================================================

runTest('v8 validation accepts valid v8 saves and rejects invalid care/work counters, ranch_stable, duplicate station/creature assignments, bad materials, and duplicate/invalid species', () => {
  const validEmpty = storeV8.createDefaultV8Save();
  assert.equal(storeV8.validateV8SaveCandidate(validEmpty), true);

  const v7Multi = makeRichV7Save({
    materials: { aether_dust: 3, ember_spark: 1 },
    ownedCreatures: [
      {
        instanceId: 'c1',
        speciesId: 'convergence_creature',
        name: 'Anchor Pal',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
      {
        instanceId: 'c2',
        speciesId: 'mandrake_grunt',
        name: 'Loam Buddy',
        sourcePlotId: 'plot-02',
        collectedAt: '2026-01-02T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      { assignmentId: 'a1', creatureInstanceId: 'c1', stationId: 'ranch_stable', assignedAt: '2026-01-01T01:00:00.000Z' },
      { assignmentId: 'a2', creatureInstanceId: 'c2', stationId: 'ranch_stable', assignedAt: '2026-01-02T01:00:00.000Z' },
    ],
  });
  const validV8 = storeV8.migrateV7ToV8(v7Multi);
  assert.ok(validV8);
  assert.equal(storeV8.validateV8SaveCandidate(validV8), true);

  // Reject negative careCount
  const negCare = structuredClone(validV8);
  negCare.ownedCreatures[0].careCount = -1;
  assert.equal(storeV8.validateV8SaveCandidate(negCare), false);

  // Reject fractional careCount
  const fracCare = structuredClone(validV8);
  fracCare.ownedCreatures[0].careCount = 1.5;
  assert.equal(storeV8.validateV8SaveCandidate(fracCare), false);

  // Reject non-boolean careReady
  const badCareReady = structuredClone(validV8);
  badCareReady.ownedCreatures[0].careReady = 'yes';
  assert.equal(storeV8.validateV8SaveCandidate(badCareReady), false);

  // Reject negative & fractional workCycleCounter
  const negCycle = structuredClone(validV8);
  negCycle.ownedCreatures[0].workCycleCounter = -2;
  assert.equal(storeV8.validateV8SaveCandidate(negCycle), false);

  const fracCycle = structuredClone(validV8);
  fracCycle.ownedCreatures[0].workCycleCounter = 0.25;
  assert.equal(storeV8.validateV8SaveCandidate(fracCycle), false);

  // Reject legacy 'ranch_stable' or unknown station ID in v8
  const legacyStation = structuredClone(validV8);
  legacyStation.ownedCreatures[0].assignedStationId = 'ranch_stable';
  legacyStation.stableAssignments[0].stationId = 'ranch_stable';
  assert.equal(storeV8.validateV8SaveCandidate(legacyStation), false);

  const unknownStation = structuredClone(validV8);
  unknownStation.ownedCreatures[0].assignedStationId = 'bogus_station';
  unknownStation.stableAssignments[0].stationId = 'bogus_station';
  assert.equal(storeV8.validateV8SaveCandidate(unknownStation), false);

  // Reject duplicate active station assignments (two different creatures on convergence_anchor)
  const dupStation = structuredClone(validV8);
  dupStation.ownedCreatures[1].assignedStationId = 'convergence_anchor';
  dupStation.stableAssignments[1].stationId = 'convergence_anchor';
  assert.equal(storeV8.validateV8SaveCandidate(dupStation), false);

  // Reject duplicate creature assignment (same creature in two station entries)
  const dupCreatureAssign = structuredClone(validV8);
  dupCreatureAssign.stableAssignments[1].creatureInstanceId = 'c1';
  dupCreatureAssign.stableAssignments[1].stationId = 'earthwork';
  assert.equal(storeV8.validateV8SaveCandidate(dupCreatureAssign), false);

  // Reject negative & fractional material quantities
  const negMat = structuredClone(validV8);
  negMat.inventory.materials.aether_dust = -1;
  assert.equal(storeV8.validateV8SaveCandidate(negMat), false);

  const fracMat = structuredClone(validV8);
  fracMat.inventory.materials.aether_dust = 2.5;
  assert.equal(storeV8.validateV8SaveCandidate(fracMat), false);

  // Reject invalid species & duplicate creature instance IDs
  const badSpecies = structuredClone(validV8);
  badSpecies.ownedCreatures[0].speciesId = 'fake_chimera';
  assert.equal(storeV8.validateV8SaveCandidate(badSpecies), false);

  const dupInstance = structuredClone(validV8);
  dupInstance.ownedCreatures[1].instanceId = 'c1';
  assert.equal(storeV8.validateV8SaveCandidate(dupInstance), false);
});

// =========================================================================
// 4. RECOVERY TESTS
// =========================================================================

runTest('Corrupted v8 save preserves damaged snapshot and recovers via v8 backup or intact v7 source', () => {
  const v8Good = storeV8.createDefaultV8Save();
  v8Good.ranchResourceBalance = 10;
  v8Good.inventory.ranchResource = 10;
  v8Good.inventory.materials.aether_dust = 2;

  // Case A: corrupted primary v8 + valid backup v8
  resetMockStorage({
    [storeV8.SAVE_STORAGE_KEY_V8]: '{"schemaVersion":8,"plots":"CORRUPT"}',
    [storeV8.SAVE_BACKUP_KEY_V8]: v8Good,
  });

  const repA = storeV8.loadV8SaveWithReport();
  assert.equal(repA.status, 'recoverable_from_backup');
  assert.ok(repA.backupSave);
  assert.equal(repA.backupSave.inventory.materials.aether_dust, 2);
  assert.equal(
    mockStorage.getItem(storeV8.SAVE_DAMAGED_KEY_V8),
    '{"schemaVersion":8,"plots":"CORRUPT"}'
  );

  const restored = storeV8.restoreV8BackupSave(repA.backupSave);
  assert.equal(restored.ok, true);
  assert.equal(mockStorage.getItem(storeV8.SAVE_DAMAGED_KEY_V8), null);
  assert.equal(storeV8.loadV8SaveWithReport().status, 'loaded');

  // Case B: corrupted v7 primary + valid v7 backup recovers cleanly to v8 and preserves v7 keys
  const v7Good = makeRichV7Save({
    materials: { rich_loam: 5 },
    ownedCreatures: [
      {
        instanceId: 'b-1',
        speciesId: 'mandrake_grunt',
        name: 'Mandrake Grunt',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      {
        assignmentId: 'ba-1',
        creatureInstanceId: 'b-1',
        stationId: 'ranch_stable',
        assignedAt: '2026-01-01T01:00:00.000Z',
      },
    ],
  });

  resetMockStorage({
    [storeV7.SAVE_STORAGE_KEY_V7]: '{"schemaVersion":7,"plots":"CORRUPT"}',
    [storeV7.SAVE_BACKUP_KEY_V7]: v7Good,
  });

  const repB = storeV8.loadV8SaveWithReport();
  assert.equal(repB.status, 'recoverable_from_backup');
  assert.ok(repB.backupSave);
  assert.equal(repB.backupSave.schemaVersion, 8);
  assert.equal(repB.backupSave.ownedCreatures[0].assignedStationId, 'earthwork');
  assert.equal(repB.backupSave.inventory.materials.rich_loam, 5);
  assert.ok(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7) !== null);
  assert.ok(mockStorage.getItem(storeV7.SAVE_BACKUP_KEY_V7) !== null);
});

runTest('Failed v8 migration write does not destroy recoverable v7 primary or backup saves', () => {
  const v7Valid = makeRichV7Save({
    materials: { aether_dust: 1 },
    ownedCreatures: [
      {
        instanceId: 'keep-1',
        speciesId: 'convergence_creature',
        name: 'Convergence Creature',
        sourcePlotId: 'plot-01',
        collectedAt: '2026-01-01T00:00:00.000Z',
        assignedStationId: 'ranch_stable',
      },
    ],
    stableAssignments: [
      {
        assignmentId: 'ka-1',
        creatureInstanceId: 'keep-1',
        stationId: 'ranch_stable',
        assignedAt: '2026-01-01T00:05:00.000Z',
      },
    ],
  });

  resetMockStorage({
    [storeV7.SAVE_STORAGE_KEY_V7]: v7Valid,
    [storeV7.SAVE_BACKUP_KEY_V7]: v7Valid,
  });

  mockStorage.throwOnSet = true;
  const rep = storeV8.loadV8SaveWithReport();
  assert.equal(rep.status, 'migrated');
  assert.ok(rep.warning);
  assert.equal(rep.save.schemaVersion, 8);
  assert.equal(mockStorage.getItem(storeV8.SAVE_STORAGE_KEY_V8), null);
  // Original v7 primary & backup remain completely untouched
  assert.ok(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7) !== null);
  assert.ok(mockStorage.getItem(storeV7.SAVE_BACKUP_KEY_V7) !== null);
  mockStorage.throwOnSet = false;

  // Invalid v7 payload fails parseAndMigrateToV8Save cleanly without throwing
  assert.equal(
    storeV8.parseAndMigrateToV8Save(JSON.stringify({ schemaVersion: 7, plots: 'bad' })),
    null
  );
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 3 M1 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
