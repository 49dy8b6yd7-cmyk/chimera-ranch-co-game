import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-stage5-test-'));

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
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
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

// 1. Default destination and exact 4-destination primary navigation config
runTest('Defaults to Ranch section and exposes exactly four primary destinations', () => {
  assert.equal(nav.DEFAULT_NAV_SECTION, 'ranch');
  assert.deepEqual(
    nav.PRIMARY_NAV_ITEMS.map((item) => item.id),
    ['ranch', 'inventory', 'stable', 'codex']
  );
  assert.deepEqual(
    nav.PRIMARY_NAV_ITEMS.map((item) => item.label),
    ['Ranch', 'Inventory', 'Stable', 'Codex']
  );
});

// 2. Navigation transitions handle valid, repeated, rapid, and invalid targets cleanly
runTest('Navigation transitions settle cleanly across all destinations and reject unknown sections', () => {
  let current = nav.DEFAULT_NAV_SECTION;
  const rapidSequence = [
    'inventory',
    'inventory',
    'stable',
    'codex',
    'ranch',
    'codex',
    'unknown_screen',
    'inventory',
    'ranch',
  ];

  for (const target of rapidSequence) {
    current = nav.resolveNextNavSection(current, target);
    assert.equal(nav.isNavSection(current), true);
  }

  assert.equal(current, 'ranch');
  assert.equal(nav.resolveNextNavSection('stable', null), 'stable');
  assert.equal(nav.resolveNextNavSection('invalid_current', undefined), 'ranch');

  assert.deepEqual(nav.getNavigationResetState(), {
    activeSection: 'ranch',
    stableSubView: 'roster',
  });
});

// 3. Switching destinations leaves Ranch save state, selected plot, crop progress & v7 schema intact
runTest('Navigation changes do not alter Ranch plot selection, crop state, or v7 save schema', () => {
  resetMockStorage();
  let save = store.loadGameSaveWithReport().save;
  assert.equal(save.schemaVersion, 7);

  save = store.persistGameSaveSafe({ ...save, selectedPlotId: 'plot-01' }).save;
  save = store.preparePlotInSave(save, 'plot-01').nextSave;
  save = store.plantCropInSave(save, 'plot-01', 'convergence_sprout').nextSave;
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;

  // Simulate moving through Inventory -> Stable -> Codex -> Ranch
  let section = nav.DEFAULT_NAV_SECTION;
  section = nav.resolveNextNavSection(section, 'inventory');
  const invSnap = store.getInventorySnapshot(save);
  assert.equal(invSnap.totalSeedCount, 0);

  section = nav.resolveNextNavSection(section, 'stable');
  const stableSnap = store.getStableSnapshot(save);
  assert.equal(stableSnap.totalOwnedCount, 0);

  section = nav.resolveNextNavSection(section, 'codex');
  assert.equal(save.codex.convergence_creature.unlocked, false);

  section = nav.resolveNextNavSection(section, 'ranch');
  assert.equal(section, 'ranch');
  assert.equal(save.selectedPlotId, 'plot-01');
  assert.equal(save.plots[0].status, 'growing');
  assert.equal(save.plots[0].crop?.cropId, 'convergence_sprout');
  assert.equal(save.plots[0].crop?.stage, 2);

  // Finish harvest and verify all downstream views see updated state
  save = store.advancePlotGrowthInSave(save, 'plot-01').nextSave;
  save = store.triggerPlotEmergenceInSave(save, 'plot-01').nextSave;
  save = store.collectCreatureFromSave(save, 'plot-01').nextSave;

  assert.equal(store.getInventorySnapshot(save).resources.balance, 10);
  assert.equal(store.getInventorySnapshot(save).totalOwnedCreatures, 1);
  assert.equal(store.getStableSnapshot(save).totalOwnedCount, 1);
  assert.equal(save.codex.convergence_creature.unlocked, true);
  assert.equal(save.codex.convergence_creature.timesCollected, 1);
  assert.equal(save.schemaVersion, 7);
});

// 4. Component architecture check: duplicate Stage 3/4 HUD navigation triggers removed cleanly
runTest('HUD and App shell replace duplicate modal triggers with unified BottomNav shell', () => {
  const hudSource = fs.readFileSync(path.join(repoRoot, 'src/components/HudOverlay.tsx'), 'utf8');
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');

  for (const legacyProp of [
    'onOpenInventory',
    'onOpenCollection',
    'onOpenStable',
    'onOpenCodex',
  ]) {
    assert.equal(
      hudSource.includes(legacyProp),
      false,
      `HudOverlay should not retain temporary Stage 3/4 trigger: ${legacyProp}`
    );
    assert.equal(
      appSource.includes(legacyProp),
      false,
      `App should not pass temporary Stage 3/4 trigger: ${legacyProp}`
    );
  }

  assert.equal(appSource.includes('<BottomNav'), true);
  assert.equal(appSource.includes('<TopHudBar'), true);
  assert.equal(appSource.includes('<RanchPlotDock'), true);
});

console.log(`\nStage 5 Test Summary: ${passed} passed, ${failed} failed`);
fs.rmSync(tmpDir, { recursive: true, force: true });
if (failed > 0) {
  process.exit(1);
}
