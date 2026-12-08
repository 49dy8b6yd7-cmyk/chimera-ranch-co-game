import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const repoRoot = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chimera-phase3-m5-test-'));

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
transpileTsFile('src/state/navigation.ts', 'state/navigation.mjs');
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

const storeV8 = await import(pathToFileURL(saveV8Path).href);
const nav = await import(pathToFileURL(path.join(tmpDir, 'state/navigation.mjs')).href);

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

function growToEmerged(save, plotId) {
  const g1 = storeV8.advancePlotGrowthInV8Save(save, plotId);
  assert.equal(g1.ok, true);
  const g2 = storeV8.advancePlotGrowthInV8Save(g1.nextSave, plotId);
  assert.equal(g2.ok, true);
  const em = storeV8.triggerPlotEmergenceInV8Save(g2.nextSave, plotId);
  assert.equal(em.ok, true);
  return em.nextSave;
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
// 1. COMPLETE END-TO-END PHASE 3 GAMEPLAY LOOP ACCEPTANCE (STEPS 1-11)
// =========================================================================

runTest('Full M5 end-to-end ranch loop executes plant -> grow -> collect -> work -> tend -> batch refresh -> assign/switch/unassign -> nickname -> reload consistently', () => {
  resetMockStorage();

  // Step 1 & 2: Fresh load, prepare plot, plant, grow, emerge
  const boot = storeV8.loadV8SaveWithReport();
  assert.equal(boot.status, 'fresh');
  let save = boot.save;

  const prep1 = storeV8.preparePlotInV8Save(save, 'plot-01');
  assert.equal(prep1.ok, true);
  const plant1 = storeV8.plantCropInV8Save(prep1.nextSave, 'plot-01', 'convergence_sprout');
  assert.equal(plant1.ok, true);
  const emerged1 = growToEmerged(plant1.nextSave, 'plot-01');

  // Step 3: Collect creature -> +10 Ranch Resource, +1 renewable seed, starter unlock seed (mandrake_root), Codex unlock
  const col1 = storeV8.executeAtomicHarvestTransactionV8(emerged1, 'plot-01');
  assert.equal(col1.ok, true);
  assert.equal(col1.rewardAmount, 10);
  assert.equal(col1.returnedSeedCropId, 'convergence_sprout');
  assert.deepEqual(col1.grantedStarterSeedCropIds, ['mandrake_root']);
  assert.equal(col1.newlyUnlockedSpecies, true);
  assert.equal(col1.totalMaterialsProduced, 0);
  save = col1.nextSave;
  const c1Id = col1.ownedCreature.instanceId;

  // Step 6 & 9: Tend creature & set persistent nickname
  const tend1 = storeV8.tendCreatureInV8Save(save, c1Id);
  assert.equal(tend1.ok, true);
  assert.equal(tend1.careCount, 1);
  assert.equal(tend1.bondLevel, 1);
  assert.equal(tend1.careReady, false);
  save = tend1.nextSave;

  const rename1 = storeV8.updateCreatureNicknameInV8Save(save, c1Id, 'Pip');
  assert.equal(rename1.ok, true);
  assert.equal(rename1.name, 'Pip');
  save = rename1.nextSave;

  // Step 8: Assign worker to Convergence Anchor (unlocked at 0)
  const assign1 = storeV8.assignCreatureToWorkStation(save, c1Id, 'convergence_anchor');
  assert.equal(assign1.ok, true);
  save = assign1.nextSave;

  // Step 4, 5, 7: Plant 2-crop batch (plot-01 + plot-02) -> verify production once per crop & care refresh at batch completion
  save = storeV8.preparePlotInV8Save(save, 'plot-01').nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-01', 'convergence_sprout').nextSave;
  save = storeV8.preparePlotInV8Save(save, 'plot-02').nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-02', 'mandrake_root').nextSave;

  save = growToEmerged(save, 'plot-01');
  const col2 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-01');
  assert.equal(col2.ok, true);
  assert.equal(col2.careBatchRefreshed, false);
  assert.equal(col2.productionOutputs.length, 1);
  assert.equal(col2.productionOutputs[0].materialId, 'aether_dust');
  assert.equal(col2.productionOutputs[0].quantity, 2);
  save = col2.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1Id).workCycleCounter, 1);
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1Id).careReady, false);

  save = growToEmerged(save, 'plot-02');
  const col3 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-02');
  assert.equal(col3.ok, true);
  assert.equal(col3.careBatchRefreshed, true);
  assert.equal(col3.productionOutputs[0].quantity, 2);
  save = col3.nextSave;
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1Id).workCycleCounter, 2);
  assert.equal(save.ownedCreatures.find((c) => c.instanceId === c1Id).careReady, true);
  assert.equal(save.inventory.materials.aether_dust, 4);

  // Tend again -> reaches Bond Lv2 (careCount=2)
  const tend2 = storeV8.tendCreatureInV8Save(save, c1Id);
  assert.equal(tend2.ok, true);
  assert.equal(tend2.bondLevel, 2);
  save = tend2.nextSave;

  // Step 8: Switch worker to Earthwork Terrace (off-affinity, unlocked at 1 collection) & verify +1 Rich Loam yield
  const sw = storeV8.switchCreatureWorkStation(save, c1Id, 'earthwork');
  assert.equal(sw.ok, true);
  save = sw.nextSave;

  save = storeV8.preparePlotInV8Save(save, 'plot-03').nextSave;
  save = storeV8.plantCropInV8Save(save, 'plot-03', 'hearthgrain').nextSave;
  save = growToEmerged(save, 'plot-03');
  const col4 = storeV8.executeAtomicHarvestTransactionV8(save, 'plot-03');
  assert.equal(col4.ok, true);
  assert.equal(col4.productionOutputs[0].materialId, 'rich_loam');
  assert.equal(col4.productionOutputs[0].quantity, 1);
  assert.equal(col4.productionOutputs[0].isNativeAffinity, false);
  save = col4.nextSave;

  // Unassign worker cleanly
  const unassign1 = storeV8.unassignCreatureFromWorkStation(save, c1Id);
  assert.equal(unassign1.ok, true);
  save = unassign1.nextSave;

  // Step 10 & 11: Reload & verify Inventory, Stable, Collection, and Codex consistency
  const reloadedReport = storeV8.loadV8SaveWithReport();
  assert.equal(reloadedReport.status, 'loaded');
  const reloaded = reloadedReport.save;

  const invSnap = storeV8.getInventorySnapshotV8(reloaded);
  const stableSnap = storeV8.getStableSnapshotV8(reloaded);

  assert.equal(invSnap.resources.balance, 40);
  assert.equal(invSnap.resources.isSynchronized, true);
  assert.equal(invSnap.materials.length, 4); // All 4 canonical materials always present
  assert.equal(invSnap.materials.find((m) => m.materialId === 'aether_dust')?.quantity, 4);
  assert.equal(invSnap.materials.find((m) => m.materialId === 'rich_loam')?.quantity, 1);
  assert.equal(invSnap.materials.find((m) => m.materialId === 'woven_charm')?.quantity, 0);
  assert.equal(invSnap.materials.find((m) => m.materialId === 'ember_spark')?.quantity, 0);

  assert.equal(invSnap.totalOwnedCreatures, 4);
  assert.equal(stableSnap.totalOwnedCount, 4);
  assert.equal(stableSnap.assignedCount, 0);
  assert.equal(stableSnap.unassignedCount, 4);

  const pip = stableSnap.creatures.find((c) => c.instanceId === c1Id);
  assert.equal(pip?.name, 'Pip');
  assert.equal(pip?.careCount, 2);
  assert.equal(pip?.bondLevel, 2);
  assert.equal(pip?.workCycleCounter, 3);
  assert.equal(reloaded.codex.convergence_creature.timesCollected, 2);
  assert.equal(reloaded.codex.mandrake_grunt.timesCollected, 1);
  assert.equal(reloaded.codex.domovoi_caretaker.timesCollected, 1);
});

// =========================================================================
// 2. NAVIGATION, SIMPLICITY, MOBILE ACCESSIBILITY & OFFLINE PWA CHECKS
// =========================================================================

runTest('M5 preserves 4-section navigation, mobile iPhone layout guards, offline PWA manifest, and strict Phase 3 scope', () => {
  // Strictly 4 navigation sections
  assert.deepEqual(
    nav.PRIMARY_NAV_ITEMS.map((item) => item.id),
    ['ranch', 'inventory', 'stable', 'codex']
  );

  const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  const indexCss = fs.readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8');
  const viteConfig = fs.readFileSync(path.join(repoRoot, 'vite.config.ts'), 'utf8');
  const bottomNav = fs.readFileSync(path.join(repoRoot, 'src/components/BottomNav.tsx'), 'utf8');
  const hud = fs.readFileSync(path.join(repoRoot, 'src/components/HudOverlay.tsx'), 'utf8');
  const stable = fs.readFileSync(path.join(repoRoot, 'src/components/StableModal.tsx'), 'utf8');
  const inventory = fs.readFileSync(path.join(repoRoot, 'src/components/InventoryModal.tsx'), 'utf8');
  const codex = fs.readFileSync(path.join(repoRoot, 'src/components/CodexModal.tsx'), 'utf8');
  const collection = fs.readFileSync(
    path.join(repoRoot, 'src/components/CreatureCollectionModal.tsx'),
    'utf8'
  );
  const app = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');

  // Mobile / iOS Safari safeguards
  assert.ok(indexHtml.includes('viewport-fit=cover'));
  assert.ok(indexCss.includes('100dvh'));
  assert.ok(indexCss.includes('user-select: text'));
  assert.ok(stable.includes('text-base sm:text-sm')); // 16px input on mobile prevents iOS zoom
  assert.ok(bottomNav.includes('env(safe-area-inset-bottom)'));
  assert.ok(bottomNav.includes('min-w-0'));
  assert.ok(bottomNav.includes('min-h-[50px]'));

  // Non-truncating Ranch reward summary banner
  assert.ok(hud.includes('data-testid="ranch-collection-notice"'));
  assert.ok(hud.includes('data-testid="ranch-production-notice"'));
  assert.ok(hud.includes('data-testid="ranch-care-refresh-notice"'));

  // Inventory displays all 4 materials cleanly with zero-count entries & zero spend/craft UI
  assert.ok(inventory.includes('snapshot.materials.map'));
  assert.ok(inventory.includes('tabular-nums'));

  // Offline PWA precaching & GitHub Pages support preserved
  assert.ok(viteConfig.includes('VitePWA'));
  assert.ok(viteConfig.includes("navigateFallback: 'index.html'"));
  assert.ok(viteConfig.includes('/chimera-ranch-co-game/'));

  // Strict scope check: no banned post-Phase-3 / M5 forbidden mechanics anywhere in UI
  const forbiddenPatterns = [
    /\bCraft(ing)?\b/i,
    /\bRecipe(s)?\b/i,
    /\bSell\s+(Material|Creature|Seed)/i,
    /\bUpgrade\s+Building/i,
    /\bMutation\b/i,
    /\bFusion\b/i,
    /\bStarvation\b/i,
    /\bCombat\b/i,
  ];
  for (const src of [hud, stable, inventory, codex, collection, bottomNav, app]) {
    for (const pattern of forbiddenPatterns) {
      assert.equal(pattern.test(src), false, `Forbidden M5+ pattern ${pattern} found`);
    }
  }
});

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\nPhase 3 M5 Final Acceptance Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
