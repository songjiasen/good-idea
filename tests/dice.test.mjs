import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DICE_INDEX = path.join(ROOT_DIR, 'dice', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in dice/index.html`);
  }
  return match[1];
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function loadDiceRuntime() {
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  const context = {
    globalThis: null,
    Math,
    JSON,
    Number,
    Array,
    Object,
    Error,
    setTimeout,
    clearTimeout,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'dice-engine'), context);
  vm.runInContext(extractScriptById(html, 'dice-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

test('test_dice_page_is_standalone_single_file_with_relative_home_link', () => {
  assert.ok(fs.existsSync(DICE_INDEX), 'good-idea/dice/index.html must exist');
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'dice/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'dice/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'dice/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'dice/index.html must declare mobile viewport-fit=cover');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'dice/index.html must include relative back link to ../');
  assert.ok(/<body[^>]*data-theme=["']felt["']/.test(html), 'dice/index.html must default to felt theme');
  assert.equal(html.includes('id="btn-roll"'), false, 'dice/index.html must not render a separate roll button');
  assert.equal(html.includes('下方按钮'), false, 'dice/index.html must not refer to a bottom roll button');
});

test('test_dice_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'dice/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'dice must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'dice must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*600px/, 'tablet portrait/split must widen .app-shell to 600px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*860px/, 'iPad landscape must widen .app-shell to 860px');
  assert.match(afterIpad, /\.dice-tray-btn[\s\S]*?max-height:\s*760px/, 'iPad landscape must raise tray max-height to 760px');
  assert.match(afterIpad, /data-count="1"[\s\S]*?196px/, 'iPad landscape must raise 1-die size limit');
  assert.match(afterIpad, /data-count="6"[\s\S]*?124px/, 'iPad landscape must raise 5-6 dice size limit');

  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  assert.ok(css.includes(phoneLandscapeMedia), 'dice must include compact phone-landscape breakpoint for 844x390');
  const afterPhoneLandscape = css.slice(css.indexOf(phoneLandscapeMedia), css.indexOf(splitMedia));
  assert.match(afterPhoneLandscape, /\.dice-tray-btn[\s\S]*?min-height:\s*0/, 'phone landscape must drop 220px tray min-height so history-bar is not clipped');
  assert.match(afterPhoneLandscape, /data-count="4"[\s\S]*?max-width:\s*none/, 'phone landscape must un-wrap 4-6 dice into a single row to fit short height');
});

test('test_dice_help_modal_markup_and_theme_contrast', () => {
  const html = fs.readFileSync(DICE_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'dice must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'dice must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'dice must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.match(html, /\.help-modal-panel[\s\S]*?background:\s*#ffffff[\s\S]*?color:\s*#1e293b/, 'help modal panel must explicitly lock light high-contrast text colors across all 3 themes');
  assert.ok(html.includes('翡翠桌布') && html.includes('暖木象牙') && html.includes('暗夜鎏金'), 'dice help copy must match exact theme labels');
  assert.ok(html.includes('豹子'), 'dice help copy must mention all-same bonus tag');
  assert.match(html, /@media \(max-width:\s*400px\)[\s\S]*?\.icon-btn[\s\S]*?width:\s*36px/, 'dice must compact topbar buttons below 400px so status pill does not overlap #btn-sound');
});

test('test_dice_engine_validates_dice_counts_from_1_to_6', () => {
  const { runtime } = loadDiceRuntime();
  const { validateDiceCount } = runtime.DiceEngine;

  for (const n of [1, 2, 3, 4, 5, 6]) {
    assert.deepEqual(plain(validateDiceCount(n)), { valid: true, count: n });
  }
  for (const bad of [0, 7, -1, 1.5, NaN, '2', null, undefined]) {
    const res = validateDiceCount(bad);
    assert.equal(res.valid, false, `expected ${String(bad)} to be invalid`);
  }
});

test('test_dice_engine_maps_rng_uniformly_to_faces_1_through_6', () => {
  const { runtime } = loadDiceRuntime();
  const { rollFace } = runtime.DiceEngine;

  const boundaries = [
    [0.0, 1],
    [0.16, 1],
    [0.17, 2],
    [0.34, 3],
    [0.51, 4],
    [0.68, 5],
    [0.84, 6],
    [0.999999, 6],
  ];

  for (const [r, want] of boundaries) {
    assert.equal(rollFace(() => r), want);
  }
});

test('test_dice_engine_performs_roll_and_records_history_and_spins', () => {
  const { runtime } = loadDiceRuntime();
  const { createGameState, performRoll, HISTORY_LIMIT } = runtime.DiceEngine;

  const seq = [0.05, 0.9, 0.05, 0.9]; // rolls [1, 6] then [1, 6] again
  let idx = 0;
  const rng = () => {
    const v = seq[idx % seq.length];
    idx += 1;
    return v;
  };

  let state = createGameState({ diceCount: 2 });
  assert.equal(state.diceCount, 2);
  assert.equal(state.rollCount, 0);
  assert.deepEqual(plain(state.values), [1, 1]);
  assert.equal(state.total, null);

  const first = performRoll(state, rng);
  state = first.state;
  assert.deepEqual(plain(first.values), [1, 6]);
  assert.equal(first.total, 7);
  assert.equal(first.isAllSame, false);
  assert.equal(state.rollCount, 1);
  assert.equal(state.history.length, 1);
  assert.deepEqual(plain(state.history[0]), { values: [1, 6], total: 7 });

  const spinBefore = state.spins.map((s) => ({ ...s }));
  const second = performRoll(state, rng);
  state = second.state;
  assert.deepEqual(plain(second.values), [1, 6]);
  assert.equal(state.rollCount, 2);
  assert.equal(state.history.length, 2);
  // Spins must strictly advance even when identical faces are rolled
  assert.ok(state.spins[0].x > spinBefore[0].x, 'x turns must advance on repeat face');
  assert.ok(state.spins[1].y > spinBefore[1].y, 'y turns must advance on repeat face');

  // Verify history cap
  for (let i = 0; i < HISTORY_LIMIT + 4; i += 1) {
    state = performRoll(state, () => 0.5).state;
  }
  assert.equal(state.history.length, HISTORY_LIMIT);
});

test('test_dice_engine_detects_all_same_only_for_multiple_dice', () => {
  const { runtime } = loadDiceRuntime();
  const { createGameState, performRoll } = runtime.DiceEngine;

  const single = performRoll(createGameState({ diceCount: 1 }), () => 0.4);
  assert.equal(single.isAllSame, false);

  const triple = performRoll(createGameState({ diceCount: 3 }), () => 0.7); // all 5s
  assert.deepEqual(plain(triple.values), [5, 5, 5]);
  assert.equal(triple.total, 15);
  assert.equal(triple.isAllSame, true);
});

test('test_dice_engine_set_dice_count_resizes_dice_array_and_rejects_invalid', () => {
  const { runtime } = loadDiceRuntime();
  const { createGameState, setDiceCount } = runtime.DiceEngine;

  const s1 = createGameState({ diceCount: 1 });
  const s4 = setDiceCount(s1, 4);
  assert.equal(s4.diceCount, 4);
  assert.equal(s4.values.length, 4);
  assert.equal(s4.spins.length, 4);
  assert.equal(s4.total, null);

  assert.throws(() => setDiceCount(s4, 7));
});

test('test_dice_engine_safe_storage_load_and_save_handles_corruption_and_valid_data', () => {
  const { runtime } = loadDiceRuntime();
  const { safeLoadConfig, safeSaveConfig } = runtime.DiceEngine;

  const memory = new Map();
  const storage = {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => memory.set(k, v),
  };

  // Missing -> defaults
  assert.deepEqual(plain(safeLoadConfig(storage, 'dice_config_v1')), {
    diceCount: 1,
    soundEnabled: true,
    theme: 'felt',
  });

  // Corrupt JSON -> defaults
  storage.setItem('dice_config_v1', '{bad-json');
  assert.deepEqual(plain(safeLoadConfig(storage, 'dice_config_v1')), {
    diceCount: 1,
    soundEnabled: true,
    theme: 'felt',
  });

  // Save valid payload -> reloads intact
  assert.equal(
    safeSaveConfig(storage, 'dice_config_v1', {
      diceCount: 5,
      soundEnabled: false,
      theme: 'obsidian',
    }),
    true
  );
  assert.deepEqual(plain(safeLoadConfig(storage, 'dice_config_v1')), {
    diceCount: 5,
    soundEnabled: false,
    theme: 'obsidian',
  });

  // Invalid theme/count inside storage falls back safely
  storage.setItem(
    'dice_config_v1',
    JSON.stringify({ diceCount: 99, soundEnabled: false, theme: 'unknown' })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, 'dice_config_v1')), {
    diceCount: 1,
    soundEnabled: false,
    theme: 'felt',
  });
});

test('test_dice_art_renders_exact_pips_for_each_face_and_distinct_rotations', () => {
  const { runtime } = loadDiceRuntime();
  const { FACE_ROTATIONS, getCubeTransform, renderDieCubeHtml } = runtime.DiceArt;

  const seen = new Set();
  for (let face = 1; face <= 6; face += 1) {
    const rot = FACE_ROTATIONS[face];
    assert.ok(rot, `missing rotation for face ${face}`);
    const key = `${rot.x},${rot.y}`;
    assert.equal(seen.has(key), false, `duplicate rotation for face ${face}`);
    seen.add(key);
    assert.equal(getCubeTransform(face, { x: 2, y: 1 }), `rotateX(${720 + rot.x}deg) rotateY(${360 + rot.y}deg)`);
  }

  const cubeHtml = renderDieCubeHtml(4, { x: 0, y: 0 }, 0);
  // Cube must contain all 6 faces, with total 1+2+3+4+5+6 = 21 pips
  const faceMatches = cubeHtml.match(/data-face="/g) || [];
  assert.equal(faceMatches.length, 6);
  const pipMatches = cubeHtml.match(/class="pip[\s"]/g) || [];
  assert.equal(pipMatches.length, 21);
});

test('test_dice_app_controller_blocks_double_roll_during_animation_and_persists_settings', () => {
  const { runtime } = loadDiceRuntime();
  const { DiceEngine, DiceArt, DiceApp } = runtime;

  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const timers = [];
  const played = [];
  let latestVm = null;

  const controller = DiceApp.createAppController({
    engineApi: DiceEngine,
    artApi: DiceArt,
    storage,
    storageKey: 'dice_roller_config_v1',
    audioCue: {
      playRoll: (count, enabled) => played.push({ count, enabled }),
    },
    scheduleTimer: (fn, ms) => {
      const id = timers.length + 1;
      timers.push({ id, fn, ms, cancelled: false });
      return id;
    },
    cancelTimer: (id) => {
      const t = timers.find((item) => item.id === id);
      if (t) t.cancelled = true;
    },
    rng: () => 0.5, // face 4
    onRender: (vm) => {
      latestVm = vm;
    },
  });

  controller.init();
  assert.equal(latestVm.game.diceCount, 1);
  assert.equal(latestVm.isRolling, false);

  // First roll succeeds and enters rolling cooldown
  assert.equal(controller.handleRoll(), true);
  assert.equal(latestVm.isRolling, true);
  assert.deepEqual(plain(latestVm.game.values), [4]);
  assert.equal(played.length, 1);
  assert.deepEqual(played[0], { count: 1, enabled: true });

  // Second roll while rolling is ignored
  assert.equal(controller.handleRoll(), false);
  assert.equal(latestVm.game.rollCount, 1);

  // Finish roll timer
  const activeRollTimer = timers.find((t) => !t.cancelled && t.ms === DiceApp.ROLL_DURATION_MS);
  assert.ok(activeRollTimer);
  activeRollTimer.fn();
  assert.equal(latestVm.isRolling, false);

  // Change dice count & toggle sound & cycle theme -> persists to storage
  controller.changeDiceCount(3);
  controller.toggleSound();
  controller.cycleTheme();
  assert.equal(latestVm.game.diceCount, 3);
  assert.equal(latestVm.soundEnabled, false);
  assert.equal(latestVm.theme, 'ivory');

  const persisted = JSON.parse(store.get('dice_roller_config_v1'));
  assert.deepEqual(persisted, {
    diceCount: 3,
    soundEnabled: false,
    theme: 'ivory',
  });
});
