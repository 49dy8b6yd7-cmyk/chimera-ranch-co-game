import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase4-m1-test-'));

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
transpileTsFile('src/data/buildings.ts', 'data/buildings.mjs', [
  [/from ['"]\.\/materials['"]/g, "from './materials.mjs'"],
]);
transpileTsFile('src/state/saveStore.ts', 'state/saveStore.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
]);
transpileTsFile('src/state/saveV8Store.ts', 'state/saveV8Store.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
  [/from ['"]\.\.\/data\/materials['"]/g, "from '../data/materials.mjs'"],
  [/from ['"]\.\.\/data\/stations['"]/g, "from '../data/stations.mjs'"],
  [/from ['"]\.\/saveStore['"]/g, "from './saveStore.mjs'"],
]);
const saveV9Path = transpileTsFile('src/state/saveV9Store.ts', 'state/saveV9Store.mjs', [
  [/from ['"]\.\.\/data\/creatures['"]/g, "from '../data/creatures.mjs'"],
  [/from ['"]\.\.\/data\/crops['"]/g, "from '../data/crops.mjs'"],
  [/from ['"]\.\.\/data\/buildings['"]/g, "from '../data/buildings.mjs'"],
  [/from ['"]\.\.\/data\/stations['"]/g, "from '../data/stations.mjs'"],
  [/from ['"]\.\/saveStore['"]/g, "from './saveStore.mjs'"],
  [/from ['"]\.\/saveV8Store['"]/g, "from './saveV8Store.mjs'"],
]);

const creaturesMod = await import(pathToFileURL(path.join(tmpDir, 'data/creatures.mjs')).href);
const materialsMod = await import(pathToFileURL(path.join(tmpDir, 'data/materials.mjs')).href);
const buildingsMod = await import(pathToFileURL(path.join(tmpDir, 'data/buildings.mjs')).href);
const storeV7 = await import(pathToFileURL(path.join(tmpDir, 'state/saveStore.mjs')).href);
const storeV8 = await import(pathToFileURL(path.join(tmpDir, 'state/saveV8Store.mjs')).href);
const storeV9 = await import(pathToFileURL(saveV9Path).href);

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

function makeRichV8Save() {
  resetMockStorage();
  let save = storeV8.createDefaultV8Save();

  // Plant plot-01, harvest -> collect #1, rename, tend, assign to convergence_anchor
  save = storeV8.preparePlotInV8Save(save, 'plot-01', { allowInMemoryFallback: true }).nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-01', 'convergence_sprout', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.advancePlotGrowthInV8Save(save, 'plot-01', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.advancePlotGrowthInV8Save(save, 'plot-01', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.triggerPlotEmergenceInV8Save(save, 'plot-01', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.collectCreatureFromV8Save(save, 'plot-01').nextSave;

  const firstId = save.ownedCreatures[0].instanceId;
  save = storeV8.updateCreatureNicknameInV8Save(save, firstId, 'Pippin', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.tendCreatureInV8Save(save, firstId, {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.assignCreatureToWorkStation(save, firstId, 'convergence_anchor', {
    allowInMemoryFallback: true,
  }).nextSave;

  // Plant active batch across plot-01 (mandrake_root, stage 2) & plot-02 (convergence_sprout, emerged)
  save = storeV8.preparePlotInV8Save(save, 'plot-01', { allowInMemoryFallback: true }).nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-01', 'mandrake_root', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.advancePlotGrowthInV8Save(save, 'plot-01', {
    allowInMemoryFallback: true,
  }).nextSave;

  save = storeV8.preparePlotInV8Save(save, 'plot-02', { allowInMemoryFallback: true }).nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-02', 'convergence_sprout', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.advancePlotGrowthInV8Save(save, 'plot-02', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.advancePlotGrowthInV8Save(save, 'plot-02', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.triggerPlotEmergenceInV8Save(save, 'plot-02', {
    allowInMemoryFallback: true,
  }).nextSave;

  // Harvest plot-02 while plot-01 stays active mid-batch -> triggers work cycle #1 for Pippin (+2 Aether Dust)
  save = storeV8.collectCreatureFromV8Save(save, 'plot-02').nextSave;

  // Keep plot-03 prepared & plot-01 growing at stage 2, plus assign second creature to earthwork
  save = storeV8.preparePlotInV8Save(save, 'plot-03', { allowInMemoryFallback: true }).nextSave;
  const secondId = save.ownedCreatures[1].instanceId;
  save = storeV8.assignCreatureToWorkStation(save, secondId, 'earthwork', {
    allowInMemoryFallback: true,
  }).nextSave;
  save = storeV8.completeMarnieGuidanceV8Safe(save).save;
  save = storeV8.completeRheaContactV8Safe(save).save;
  save = storeV8.persistV8SaveSafe({
    ...save,
    audioEnabled: false,
    selectedPlotId: 'plot-01',
    inventory: {
      ...save.inventory,
      materials: {
        ...save.inventory.materials,
        rich_loam: 5,
      },
    },
  }).save;

  return save;
}

// =========================================================================
// 1. BUILDING REGISTRY & UNLOCK THRESHOLDS
// =========================================================================

runTest('Building registry defines all 4 approved buildings with exact unlocks, costs, resolved materials, and benefits', () => {
  const all = buildingsMod.getAllBuildingDefinitions();
  assert.equal(all.length, 4);
  assert.deepEqual(buildingsMod.BUILDING_IDS, [
    'south_plot_expansion',
    'grooming_post',
    'rainwater_cistern',
    'tinker_shed',
  ]);

  const expected = [
    [
      'south_plot_expansion',
      'Garden Expansion',
      2,
      30,
      [
        ['aether_dust', 4, 'Aether Dust'],
        ['rich_loam', 4, 'Rich Loam'],
      ],
    ],
    [
      'grooming_post',
      'Lantern Grooming Post',
      4,
      40,
      [
        ['aether_dust', 4, 'Aether Dust'],
        ['woven_charm', 4, 'Woven Charm'],
      ],
    ],
    [
      'rainwater_cistern',
      'Rainwater Cistern',
      5,
      50,
      [
        ['rich_loam', 6, 'Rich Loam'],
        ['woven_charm', 4, 'Woven Charm'],
      ],
    ],
    [
      'tinker_shed',
      'Master Tinker Shed',
      7,
      70,
      [
        ['ember_spark', 6, 'Ember Spark'],
        ['rich_loam', 6, 'Rich Loam'],
        ['woven_charm', 4, 'Woven Charm'],
      ],
    ],
  ];

  for (const [id, name, unlock, rrCost, mats] of expected) {
    assert.equal(buildingsMod.isBuildingId(id), true);
    const def = buildingsMod.getBuildingDefinition(id);
    assert.equal(def.name, name);
    assert.equal(def.unlockRequirementCollections, unlock);
    assert.equal(buildingsMod.getBuildingUnlockThreshold(id), unlock);
    assert.equal(def.ranchResourceCost, rrCost);
    assert.ok(def.benefitSummary.trim().length > 0);
    assert.ok(def.description.trim().length > 0);
    assert.ok(def.presentation.iconKey.trim().length > 0);

    const resolved = buildingsMod.getResolvedBuildingMaterialCosts(id);
    assert.equal(resolved.length, mats.length);
    mats.forEach(([matId, qty, matName], idx) => {
      assert.equal(def.materialCosts[idx].materialId, matId);
      assert.equal(def.materialCosts[idx].quantity, qty);
      assert.equal(materialsMod.isMaterialId(matId), true);
      assert.equal(resolved[idx].materialId, matId);
      assert.equal(resolved[idx].quantity, qty);
      assert.equal(resolved[idx].material.name, matName);
    });
  }

  assert.equal(buildingsMod.isBuildingId('unknown_shed'), false);
  assert.equal(buildingsMod.isBuildingId('ranch_stable'), false);

  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(-3), []);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(0), []);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(1), []);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(2), ['south_plot_expansion']);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(3), ['south_plot_expansion']);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(4), [
    'south_plot_expansion',
    'grooming_post',
  ]);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(5), [
    'south_plot_expansion',
    'grooming_post',
    'rainwater_cistern',
  ]);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(6), [
    'south_plot_expansion',
    'grooming_post',
    'rainwater_cistern',
  ]);
  assert.deepEqual(buildingsMod.computeUnlockedBuildingIds(7), [
    'south_plot_expansion',
    'grooming_post',
    'rainwater_cistern',
    'tinker_shed',
  ]);
});

// =========================================================================
// 2. FRESH SAVE v9 & EXPANSION TEMPLATES
// =========================================================================

runTest('Fresh v9 save initializes empty buildings collection, 4 original plots, and v9 storage keys cleanly', () => {
  assert.equal(storeV9.SAVE_STORAGE_KEY_V9, 'chimera_ranch_save_v9');
  assert.equal(storeV9.SAVE_BACKUP_KEY_V9, 'chimera_ranch_save_backup_v9');
  assert.equal(storeV9.SAVE_DAMAGED_KEY_V9, 'chimera_ranch_save_damaged_v9');

  resetMockStorage();
  const report = storeV9.loadV9SaveWithReport();
  assert.equal(report.status, 'fresh');
  assert.equal(report.save.schemaVersion, 9);
  assert.deepEqual(report.save.buildings, []);
  assert.deepEqual(storeV9.getOwnedBuildingIds(report.save), []);
  assert.equal(storeV9.hasBuiltBuilding(report.save, 'south_plot_expansion'), false);
  assert.equal(report.save.plots.length, 4);
  assert.deepEqual(
    report.save.plots.map((p) => p.id),
    ['plot-01', 'plot-02', 'plot-03', 'plot-04']
  );
  assert.deepEqual(
    storeV9.EXPANSION_PLOT_TEMPLATES.map((t) => [t.id, t.code, t.label, t.col, t.row]),
    [
      ['plot-05', '05', 'Plot 05', 2, 0],
      ['plot-06', '06', 'Plot 06', 2, 1],
    ]
  );
  assert.equal(storeV9.validateV9SaveCandidate(report.save), true);
  assert.ok(mockStorage.getItem(storeV9.SAVE_STORAGE_KEY_V9) !== null);
});

// =========================================================================
// 3. v8 -> v9 MIGRATION & FULL DATA PRESERVATION
// =========================================================================

runTest('Valid v8 save migrates non-destructively to v9 preserving plots, creatures, Care/Bond, stations, careBatch, inventory, Codex, narrative, and v8 keys', () => {
  const v8Save = makeRichV8Save();
  v8Save.customPreserveFlag = 'v8-keep';
  const v8JsonBefore = JSON.stringify(v8Save);

  resetMockStorage({
    [storeV8.SAVE_STORAGE_KEY_V8]: v8Save,
    [storeV8.SAVE_BACKUP_KEY_V8]: v8Save,
  });

  const report = storeV9.loadV9SaveWithReport();
  assert.equal(report.status, 'migrated');
  assert.equal(report.migratedFromVersion, 8);
  assert.equal(report.save.schemaVersion, 9);
  assert.equal(storeV9.validateV9SaveCandidate(report.save), true);

  // Source v8 object and storage keys untouched
  assert.equal(JSON.stringify(v8Save), v8JsonBefore);
  assert.equal(mockStorage.getItem(storeV8.SAVE_STORAGE_KEY_V8), v8JsonBefore);
  assert.equal(mockStorage.getItem(storeV8.SAVE_BACKUP_KEY_V8), v8JsonBefore);

  // Migrated v9 starts with 0 buildings & 4 original plots
  assert.deepEqual(report.save.buildings, []);
  assert.equal(report.save.plots.length, 4);
  assert.deepEqual(
    report.save.plots.map((p) => [p.id, p.status, p.crop?.cropId ?? null, p.crop?.stage ?? null]),
    [
      ['plot-01', 'growing', 'mandrake_root', 2],
      ['plot-02', 'empty', null, null],
      ['plot-03', 'prepared', null, null],
      ['plot-04', 'empty', null, null],
    ]
  );
  assert.equal(report.save.selectedPlotId, 'plot-01');

  // Owned creatures, nicknames, care, Bond inputs, work stations, work-cycle counters preserved
  assert.equal(report.save.ownedCreatures.length, 2);
  assert.equal(report.save.ownedCreatures[0].name, 'Pippin');
  assert.equal(report.save.ownedCreatures[0].careCount, 1);
  assert.equal(report.save.ownedCreatures[0].careReady, false);
  assert.equal(report.save.ownedCreatures[0].workCycleCounter, 1);
  assert.equal(report.save.ownedCreatures[0].assignedStationId, 'convergence_anchor');
  assert.equal(report.save.ownedCreatures[1].assignedStationId, 'earthwork');
  assert.equal(report.save.stableAssignments.length, 2);

  // Care batch preserved verbatim
  assert.deepEqual(report.save.careBatch, v8Save.careBatch);

  // Inventory, Ranch Resource, Codex, progression, narrative, unrelated flags preserved
  assert.equal(report.save.ranchResourceBalance, 20);
  assert.equal(report.save.inventory.ranchResource, 20);
  assert.equal(report.save.inventory.materials.aether_dust, 2);
  assert.equal(report.save.inventory.materials.rich_loam, 5);
  assert.deepEqual(report.save.inventory.seeds, v8Save.inventory.seeds);
  assert.equal(report.save.codex.convergence_creature.timesCollected, 2);
  assert.equal(report.save.progression.lifetimeSuccessfulCollections, 2);
  assert.deepEqual(report.save.narrative, {
    marnieGuidanceCompleted: true,
    rheaContactCompleted: true,
  });
  assert.equal(report.save.audioEnabled, false);
  assert.equal(report.save.customPreserveFlag, 'v8-keep');

  // Deterministic idempotent migration
  assert.deepEqual(storeV9.migrateV8ToV9(v8Save), storeV9.migrateV8ToV9(v8Save));
});

// =========================================================================
// 4. LEGACY v1-v7 MIGRATION CONTINUITY
// =========================================================================

runTest('Legacy v1, v6, and v7 saves chain cleanly through v8 to valid v9 saves while leaving source keys untouched', () => {
  // v1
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
  resetMockStorage({ [storeV7.LEGACY_SAVE_STORAGE_KEY_V1]: v1 });
  const r1 = storeV9.loadV9SaveWithReport();
  assert.equal(r1.status, 'migrated');
  assert.equal(r1.migratedFromVersion, 1);
  assert.equal(r1.save.schemaVersion, 9);
  assert.deepEqual(r1.save.buildings, []);
  assert.equal(r1.save.plots.length, 4);
  assert.equal(r1.save.selectedPlotId, 'plot-03');
  assert.equal(storeV9.validateV9SaveCandidate(r1.save), true);
  assert.ok(mockStorage.getItem(storeV7.LEGACY_SAVE_STORAGE_KEY_V1) !== null);

  // v6
  const baseV7 = storeV7.createDefaultSave();
  const v6 = {
    schemaVersion: 6,
    saveSequence: 12,
    ranchName: 'CHIMERA RANCH CO.',
    selectedPlotId: null,
    plots: baseV7.plots,
    ranchResourceBalance: 10,
    inventory: {
      seeds: { convergence_sprout: 1, mandrake_root: 0, hearthgrain: 0, cinderbud: 0 },
      materials: { aether_dust: 3 },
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
        name: 'Anchor Pal',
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
  resetMockStorage({ [storeV7.LEGACY_SAVE_STORAGE_KEY_V6]: v6 });
  const r6 = storeV9.loadV9SaveWithReport();
  assert.equal(r6.status, 'migrated');
  assert.equal(r6.migratedFromVersion, 6);
  assert.equal(r6.save.schemaVersion, 9);
  assert.deepEqual(r6.save.buildings, []);
  assert.equal(r6.save.plots.length, 4);
  assert.equal(r6.save.inventory.seeds.mandrake_root, 1);
  assert.equal(r6.save.inventory.materials.aether_dust, 3);
  assert.equal(r6.save.ownedCreatures[0].name, 'Anchor Pal');
  assert.equal(r6.save.ownedCreatures[0].assignedStationId, 'convergence_anchor');
  assert.equal(storeV9.validateV9SaveCandidate(r6.save), true);
  assert.ok(mockStorage.getItem(storeV7.LEGACY_SAVE_STORAGE_KEY_V6) !== null);

  // v7
  const v7 = {
    ...baseV7,
    ranchResourceBalance: 10,
    inventory: {
      ...baseV7.inventory,
      ranchResource: 10,
      materials: { rich_loam: 4 },
    },
    collectedCreatures: v6.collectedCreatures,
    ownedCreatures: v6.ownedCreatures,
    stableAssignments: v6.stableAssignments,
    codex: v6.codex,
    progression: {
      lifetimeSuccessfulCollections: 1,
      unlockedCropIds: ['convergence_sprout', 'mandrake_root'],
      starterSeedGrantedCropIds: ['convergence_sprout', 'mandrake_root'],
    },
  };
  resetMockStorage({ [storeV7.SAVE_STORAGE_KEY_V7]: v7 });
  const r7 = storeV9.loadV9SaveWithReport();
  assert.equal(r7.status, 'migrated');
  assert.equal(r7.migratedFromVersion, 7);
  assert.equal(r7.save.schemaVersion, 9);
  assert.deepEqual(r7.save.buildings, []);
  assert.equal(r7.save.inventory.materials.rich_loam, 4);
  assert.equal(storeV9.validateV9SaveCandidate(r7.save), true);
  assert.ok(mockStorage.getItem(storeV7.SAVE_STORAGE_KEY_V7) !== null);
});

// =========================================================================
// 5. VALIDATION TESTS (BUILDINGS, PLOTS, RESOURCES, PARITY, V8 PRESERVATION)
// =========================================================================

runTest('v9 validation enforces building IDs, duplicate building rejection, 4-vs-6 plot parity, and v8 invariants without weakening v8', () => {
  const validFour = storeV9.createDefaultV9Save();
  assert.equal(storeV9.validateV9SaveCandidate(validFour), true);

  // Valid with Garden Expansion built and 6 plots
  const validSix = structuredClone(validFour);
  validSix.buildings = [
    { buildingId: 'south_plot_expansion', builtAt: '2026-01-01T00:00:00.000Z' },
    { buildingId: 'grooming_post', builtAt: '2026-01-02T00:00:00.000Z' },
  ];
  validSix.plots = [
    ...validFour.plots,
    ...storeV9.EXPANSION_PLOT_TEMPLATES.map((t) => storeV9.createEmptyPlotFromTemplate(t)),
  ];
  assert.equal(storeV9.validateV9SaveCandidate(validSix), true);

  // Ensure v8 validation was NOT weakened to accept v9 or 6 plots
  assert.equal(storeV8.validateV8SaveCandidate(validFour), false);
  const v8SixPlots = { ...storeV8.createDefaultV8Save(), plots: validSix.plots };
  assert.equal(storeV8.validateV8SaveCandidate(v8SixPlots), false);

  // Reject invalid building ID
  const invalidBuilding = structuredClone(validFour);
  invalidBuilding.buildings = [{ buildingId: 'windmill', builtAt: '2026-01-01T00:00:00.000Z' }];
  assert.equal(storeV9.validateV9SaveCandidate(invalidBuilding), false);

  // Reject missing/empty builtAt
  const emptyBuiltAt = structuredClone(validFour);
  emptyBuiltAt.buildings = [{ buildingId: 'grooming_post', builtAt: '   ' }];
  assert.equal(storeV9.validateV9SaveCandidate(emptyBuiltAt), false);

  // Reject duplicate building ownership records
  const dupBuilding = structuredClone(validFour);
  dupBuilding.buildings = [
    { buildingId: 'grooming_post', builtAt: '2026-01-01T00:00:00.000Z' },
    { buildingId: 'grooming_post', builtAt: '2026-01-02T00:00:00.000Z' },
  ];
  assert.equal(storeV9.validateV9SaveCandidate(dupBuilding), false);

  // Reject 6 plots when Garden Expansion is NOT built
  const extraPlotsWithoutBuilding = structuredClone(validFour);
  extraPlotsWithoutBuilding.plots = validSix.plots;
  assert.equal(storeV9.validateV9SaveCandidate(extraPlotsWithoutBuilding), false);

  // Reject 4 plots when Garden Expansion IS built
  const missingExpansionPlots = structuredClone(validFour);
  missingExpansionPlots.buildings = [
    { buildingId: 'south_plot_expansion', builtAt: '2026-01-01T00:00:00.000Z' },
  ];
  assert.equal(storeV9.validateV9SaveCandidate(missingExpansionPlots), false);

  // Reject wrong plot IDs even when count matches 6
  const wrongPlotIds = structuredClone(validSix);
  wrongPlotIds.plots[5].id = 'plot-99';
  assert.equal(storeV9.validateV9SaveCandidate(wrongPlotIds), false);

  // Reject duplicate plot IDs
  const dupPlotIds = structuredClone(validFour);
  dupPlotIds.plots[3].id = 'plot-01';
  assert.equal(storeV9.validateV9SaveCandidate(dupPlotIds), false);

  // Reject Ranch Resource desync & negative materials
  const desyncResource = structuredClone(validFour);
  desyncResource.ranchResourceBalance = 30;
  desyncResource.inventory.ranchResource = 20;
  assert.equal(storeV9.validateV9SaveCandidate(desyncResource), false);

  const negMaterial = structuredClone(validFour);
  negMaterial.inventory.materials.aether_dust = -1;
  assert.equal(storeV9.validateV9SaveCandidate(negMaterial), false);
});

// =========================================================================
// 6. BACKUP, RECOVERY & NON-DESTRUCTIVE FAILURE HANDLING
// =========================================================================

runTest('Corrupted v9 save preserves damaged snapshot and recovers from v9 backup or intact v8 source', () => {
  const v9Good = storeV9.createDefaultV9Save();
  v9Good.ranchResourceBalance = 40;
  v9Good.inventory.ranchResource = 40;
  v9Good.inventory.materials.aether_dust = 5;
  v9Good.buildings = [{ buildingId: 'grooming_post', builtAt: '2026-01-01T00:00:00.000Z' }];

  // Case A: corrupted primary v9 + valid v9 backup
  resetMockStorage({
    [storeV9.SAVE_STORAGE_KEY_V9]: '{"schemaVersion":9,"buildings":"CORRUPT"}',
    [storeV9.SAVE_BACKUP_KEY_V9]: v9Good,
  });

  const repA = storeV9.loadV9SaveWithReport();
  assert.equal(repA.status, 'recoverable_from_backup');
  assert.ok(repA.backupSave);
  assert.equal(repA.backupSave.buildings[0].buildingId, 'grooming_post');
  assert.equal(
    mockStorage.getItem(storeV9.SAVE_DAMAGED_KEY_V9),
    '{"schemaVersion":9,"buildings":"CORRUPT"}'
  );

  const restored = storeV9.restoreV9BackupSave(repA.backupSave);
  assert.equal(restored.ok, true);
  assert.equal(mockStorage.getItem(storeV9.SAVE_DAMAGED_KEY_V9), null);
  assert.equal(storeV9.loadV9SaveWithReport().status, 'loaded');

  // Case B: missing primary v9 + valid backup v9
  resetMockStorage({
    [storeV9.SAVE_BACKUP_KEY_V9]: v9Good,
  });
  const repBackupOnly = storeV9.loadV9SaveWithReport();
  assert.equal(repBackupOnly.status, 'backup_only_available');
  assert.equal(repBackupOnly.backupSave.inventory.materials.aether_dust, 5);

  // Case C: corrupted v8 primary + valid v8 backup recovers cleanly to v9 without touching v8 keys
  const v8Good = makeRichV8Save();
  resetMockStorage({
    [storeV8.SAVE_STORAGE_KEY_V8]: '{"schemaVersion":8,"plots":"CORRUPT"}',
    [storeV8.SAVE_BACKUP_KEY_V8]: v8Good,
  });
  const repB = storeV9.loadV9SaveWithReport();
  assert.equal(repB.status, 'recoverable_from_backup');
  assert.ok(repB.backupSave);
  assert.equal(repB.backupSave.schemaVersion, 9);
  assert.deepEqual(repB.backupSave.buildings, []);
  assert.equal(repB.backupSave.ownedCreatures[0].name, 'Pippin');
  assert.ok(mockStorage.getItem(storeV8.SAVE_STORAGE_KEY_V8) !== null);
  assert.ok(mockStorage.getItem(storeV8.SAVE_BACKUP_KEY_V8) !== null);
});

runTest('Failed v9 migration write preserves existing v8 source keys and rejects bad payloads safely', () => {
  const v8Good = makeRichV8Save();
  resetMockStorage({
    [storeV8.SAVE_STORAGE_KEY_V8]: v8Good,
    [storeV8.SAVE_BACKUP_KEY_V8]: v8Good,
  });

  mockStorage.throwOnSet = true;
  const rep = storeV9.loadV9SaveWithReport();
  assert.equal(rep.status, 'migrated');
  assert.ok(rep.warning);
  assert.equal(rep.save.schemaVersion, 9);
  assert.equal(mockStorage.getItem(storeV9.SAVE_STORAGE_KEY_V9), null);
  assert.ok(mockStorage.getItem(storeV8.SAVE_STORAGE_KEY_V8) !== null);
  assert.ok(mockStorage.getItem(storeV8.SAVE_BACKUP_KEY_V8) !== null);
  mockStorage.throwOnSet = false;

  assert.equal(
    storeV9.parseAndMigrateToV9Save(JSON.stringify({ schemaVersion: 8, plots: 'bad' })),
    null
  );
  assert.equal(storeV9.parseAndMigrateToV9Save('not-json'), null);
});

runTest('M1 scope boundary: live App stays on v8 and no M2-M4 building gameplay or UI leaked yet', () => {
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const v9Source = fs.readFileSync(path.join(repoRoot, 'src/state/saveV9Store.ts'), 'utf8');

  assert.equal(appSource.includes('saveV9Store'), false);
  assert.equal(fs.existsSync(path.join(repoRoot, 'src/components/BuildingsModal.tsx')), false);
  assert.equal(v9Source.includes('constructBuilding'), false);
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 4 M1 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
