import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MISSING_INDEX = path.join(ROOT_DIR, 'whats-missing', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in whats-missing/index.html`);
  }
  return match[1];
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function createFakeTimers() {
  let nextId = 1;
  const timers = [];
  return {
    timers,
    scheduleTimer(fn, ms) {
      const id = nextId++;
      timers.push({ id, fn, ms, cancelled: false, fired: false });
      return id;
    },
    cancelTimer(id) {
      const target = timers.find((t) => t.id === id);
      if (target) target.cancelled = true;
    },
    activeTimers() {
      return timers.filter((t) => !t.cancelled && !t.fired);
    },
    fireNext(msFilter) {
      const target = timers.find(
        (t) => !t.cancelled && !t.fired && (msFilter === undefined || t.ms === msFilter)
      );
      assert.ok(target, `Expected active timer${msFilter ? ` with ${msFilter}ms` : ''}`);
      target.fired = true;
      target.fn();
      return target;
    },
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

function loadMissingRuntime() {
  const html = fs.readFileSync(MISSING_INDEX, 'utf8');
  const context = {
    globalThis: null,
    Math,
    JSON,
    Number,
    Array,
    Object,
    Set,
    Map,
    Error,
    setTimeout,
    clearTimeout,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'missing-engine'), context);
  vm.runInContext(extractScriptById(html, 'missing-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

test('test_whats_missing_page_is_standalone_single_file_with_required_ui_shell', () => {
  assert.ok(fs.existsSync(MISSING_INDEX), 'good-idea/whats-missing/index.html must exist');
  const html = fs.readFileSync(MISSING_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');

  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'whats-missing/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'whats-missing/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'whats-missing/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'must declare mobile viewport-fit=cover');
  assert.ok(html.includes('100dvh'), 'must fit within 100dvh viewport');
  assert.ok(html.includes('touch-action: manipulation'), 'must include touch-action: manipulation');
  assert.ok(html.includes('user-select: none'), 'must include user-select: none');
  assert.ok(html.includes('prefers-reduced-motion'), 'must support prefers-reduced-motion');
  assert.ok(/<title>少了一个魔术盒 · Good Idea<\/title>/.test(html), 'must declare exact Chinese title');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'must include relative home link ../');
  assert.ok(html.includes('id="btn-sound"'), 'must include sound toggle button #btn-sound');
  assert.ok(html.includes('id="btn-restart"'), 'must include restart button #btn-restart');
  assert.ok(html.includes('6个 · 简单'), 'must include 6-item easy difficulty pill');
  assert.ok(html.includes('8个 · 进阶'), 'must include 8-item medium difficulty pill');
  assert.ok(html.includes('10个 · 挑战'), 'must include 10-item hard difficulty pill');
  assert.equal(/<button[^>]*data-count=["']4["']/.test(html), false, 'must retire legacy 4-item difficulty button');
  assert.ok(html.includes('data-choice-count="4"'), 'must style 4-choice grid');
  assert.ok(html.includes('data-choice-count="6"'), 'must style 6-choice grid');
  assert.ok(html.includes('data-count="10"'), 'must style 10-item stage layout');
  assert.ok(html.includes('whats_missing_config_v1'), 'must use independent localStorage key whats_missing_config_v1');
});

test('test_whats_missing_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(MISSING_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'whats-missing/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'whats-missing must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'whats-missing must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*920px/, 'iPad landscape must widen .app-shell to 920px');
  assert.match(afterIpad, /\.stage-item[\s\S]*?clamp\(96px,\s*16\.5dvh,\s*172px\)/, '5-6 items must cap height to fit 660px viewports without clipping');
  assert.match(afterIpad, /data-count="3"[\s\S]*?max-width:\s*220px/, '3-item stage must size for horizontal row');
  assert.match(afterIpad, /data-count="4"[\s\S]*?width:\s*calc\(25%\s*-\s*14px\)/, '4-item stage must arrange in single horizontal row');
  assert.match(afterIpad, /\.choice-grid[\s\S]*?max-width:\s*720px/, 'iPad landscape must center choice grid within 720px');
  assert.match(afterIpad, /\.primary-action-btn[\s\S]*?max-width:\s*520px/, 'iPad landscape must cap primary action button width');

  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  assert.ok(css.includes(phoneLandscapeMedia), 'whats-missing must compact layout for ultra-short phone landscape (844x390)');
  const afterPhoneLandscape = css.slice(css.indexOf(phoneLandscapeMedia), css.indexOf(splitMedia));
  assert.match(afterPhoneLandscape, /\.items-stage\[data-count="10"\][\s\S]*?flex-wrap:\s*wrap/, 'phone landscape 7-10 items stage must wrap across 2 rows without horizontal overflow');

  assert.match(afterIpad, /\.item-art[\s\S]*?clamp\(54px,\s*8\.5dvh,\s*96px\)/, 'iPad landscape item-art floor must allow internal card breathing room at 660px');
  const shortIpadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px) and (max-height: 645px)';
  assert.ok(css.includes(shortIpadMedia), 'whats-missing must guard 540-645px iPad Safari multi-bar landscape heights');
  const afterShortIpad = css.slice(css.indexOf(shortIpadMedia));
  assert.match(afterShortIpad, /\.items-stage\[data-count="7"\][\s\S]*?\.item-art/, '540-645px iPad multi-bar landscape must shrink data-count 7/8 item-art inside fixed height');
  assert.match(afterShortIpad, /\.items-stage\[data-count="8"\][\s\S]*?\.item-label/, '540-645px iPad multi-bar landscape must compact data-count 7/8 item-label');
});

test('test_missing_engine_validates_item_counts_6_8_10', () => {
  const { runtime } = loadMissingRuntime();
  const { validateItemCount, VALID_ITEM_COUNTS, DEFAULT_ITEM_COUNT, DIFFICULTY_CONFIGS } = runtime.MissingEngine;

  assert.deepEqual(plain(VALID_ITEM_COUNTS), [6, 8, 10]);
  assert.equal(DEFAULT_ITEM_COUNT, 6);
  assert.deepEqual(plain(DIFFICULTY_CONFIGS[6]), {
    itemCount: 6,
    label: '6个 · 简单',
    memorizeSec: 5,
    choiceCount: 3,
    basePoints: 30,
    wrongPenalty: 15,
  });
  assert.deepEqual(plain(DIFFICULTY_CONFIGS[8]), {
    itemCount: 8,
    label: '8个 · 进阶',
    memorizeSec: 4,
    choiceCount: 4,
    basePoints: 50,
    wrongPenalty: 20,
  });
  assert.deepEqual(plain(DIFFICULTY_CONFIGS[10]), {
    itemCount: 10,
    label: '10个 · 挑战',
    memorizeSec: 4,
    choiceCount: 6,
    basePoints: 80,
    wrongPenalty: 25,
  });

  for (const n of [6, 8, 10]) {
    assert.deepEqual(plain(validateItemCount(n)), { valid: true, count: n });
  }
  for (const bad of [0, 1, 2, 3, 4, 5, 7, 9, 11, -6, 6.5, NaN, '6', null, undefined, {}]) {
    const res = validateItemCount(bad);
    assert.equal(res.valid, false, `expected ${String(bad)} to be rejected`);
  }
});

test('test_missing_engine_create_round_guarantees_valid_subsets_and_distractors', () => {
  const { runtime } = loadMissingRuntime();
  const { createRound, ITEM_IDS, DIFFICULTY_CONFIGS } = runtime.MissingEngine;

  assert.equal(ITEM_IDS.length, 16);

  let seed = 1337;
  const pseudoRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rngVariants = [() => 0, () => 0.999999, pseudoRng];

  for (const rng of rngVariants) {
    for (const itemCount of [6, 8, 10]) {
      const cfg = DIFFICULTY_CONFIGS[itemCount];
      const round = createRound(
        { itemCount, roundNumber: 2, streak: 3, bestStreak: 5, roundsSolved: 4, score: 100, bestScore: 150 },
        rng
      );

      assert.equal(round.itemCount, itemCount);
      assert.equal(round.memorizeSec, cfg.memorizeSec);
      assert.equal(round.roundNumber, 2);
      assert.equal(round.streak, 3);
      assert.equal(round.bestStreak, 5);
      assert.equal(round.roundsSolved, 4);
      assert.equal(round.score, 100);
      assert.equal(round.bestScore, 150);
      assert.equal(round.phase, 'memorize');
      assert.deepEqual(plain(round.wrongGuesses), []);
      assert.equal(round.hadMistakeThisRound, false);

      // shownItems has exact distinct itemCount items from catalog
      assert.equal(round.shownItems.length, itemCount);
      assert.equal(new Set(round.shownItems).size, itemCount);
      for (const id of round.shownItems) {
        assert.ok(ITEM_IDS.includes(id), `${id} must be in catalog`);
      }

      // missingItemId is in shownItems and NOT in remainingItems
      assert.ok(round.shownItems.includes(round.missingItemId), 'missingItemId must be in shownItems');
      assert.equal(round.remainingItems.includes(round.missingItemId), false, 'missingItemId must NOT be in remainingItems');

      // remainingItems has itemCount - 1 unique items
      assert.equal(round.remainingItems.length, itemCount - 1);
      assert.equal(new Set(round.remainingItems).size, itemCount - 1);
      const expectedRemaining = new Set(round.shownItems.filter((id) => id !== round.missingItemId));
      assert.deepEqual(new Set(round.remainingItems), expectedRemaining);

      // choices has length cfg.choiceCount (3/4/6), unique, contains missingItemId and distractors NOT in shownItems
      assert.equal(round.choices.length, cfg.choiceCount);
      assert.equal(new Set(round.choices).size, cfg.choiceCount);
      assert.ok(round.choices.includes(round.missingItemId), 'choices must contain missingItemId');
      const distractors = round.choices.filter((id) => id !== round.missingItemId);
      assert.equal(distractors.length, cfg.choiceCount - 1);
      for (const distractor of distractors) {
        assert.equal(round.shownItems.includes(distractor), false, `distractor ${distractor} must NOT be in shownItems`);
      }
    }
  }
});

test('test_missing_engine_phase_transitions_and_guess_scoring', () => {
  const { runtime } = loadMissingRuntime();
  const { createRound, startCurtain, openCurtain, submitGuess, nextRound, setItemCount } = runtime.MissingEngine;

  // 1) Verify strict < 0 net points after even 1 mistake across all 3 tiers [6, 8, 10]
  const expectedMistakeMath = [
    [6, 15, 9, -6],
    [8, 20, 15, -5],
    [10, 25, 24, -1],
  ];
  for (const [count, penalty, payout, expectedNet] of expectedMistakeMath) {
    let r = createRound({ itemCount: count, score: 100, bestScore: 100 }, () => 0.3);
    r = openCurtain(startCurtain(r));
    const wrongId = r.choices.find((id) => id !== r.missingItemId);
    const wrongRes = submitGuess(r, wrongId);
    assert.equal(wrongRes.pointsDelta, -penalty);
    assert.equal(wrongRes.state.score, 100 - penalty);
    const rightRes = submitGuess(wrongRes.state, wrongRes.state.missingItemId);
    assert.equal(rightRes.pointsDelta, payout);
    assert.equal(rightRes.state.score - 100, expectedNet);
    assert.ok(rightRes.state.score < 100, `1 mistake on ${count} items must yield net < 0`);
    assert.equal(rightRes.state.lastRoundStars, 2, '1 mistake yields 2 stars');
  }

  // 2) Floor at 0 on penalty + 2+ mistakes yields 1 star + guard checks
  let round = createRound({ itemCount: 8, roundNumber: 1, streak: 2, bestStreak: 2, roundsSolved: 2, score: 10, bestScore: 50 }, () => 0.3);
  const wrongChoices = round.choices.filter((id) => id !== round.missingItemId);
  assert.ok(wrongChoices.length >= 2);

  // Guard: guess rejected in memorize phase
  const earlyGuess = submitGuess(round, round.missingItemId);
  assert.equal(earlyGuess.accepted, false);
  assert.equal(earlyGuess.state.phase, 'memorize');
  assert.equal(openCurtain(round).phase, 'memorize');

  round = startCurtain(round);
  assert.equal(round.phase, 'curtain');
  assert.equal(startCurtain(round).phase, 'curtain');
  round = openCurtain(round);
  assert.equal(round.phase, 'guess');

  // First wrong guess drops score 10 -> 0 (never negative) and resets streak to 0
  const firstWrong = submitGuess(round, wrongChoices[0]);
  assert.equal(firstWrong.accepted, true);
  assert.equal(firstWrong.correct, false);
  assert.equal(firstWrong.duplicate, false);
  round = firstWrong.state;
  assert.equal(round.score, 0);
  assert.equal(round.streak, 0);
  assert.equal(round.hadMistakeThisRound, true);
  assert.deepEqual(plain(round.wrongGuesses), [wrongChoices[0]]);

  // Duplicate wrong guess is ignored
  const dupWrong = submitGuess(round, wrongChoices[0]);
  assert.equal(dupWrong.accepted, false);
  assert.equal(dupWrong.duplicate, true);

  // Second wrong guess stays at 0 floor
  round = submitGuess(round, wrongChoices[1]).state;
  assert.equal(round.score, 0);

  // Unknown item ID outside choices is rejected
  const outsideId = runtime.MissingEngine.ITEM_IDS.find((id) => !round.choices.includes(id));
  assert.equal(submitGuess(round, outsideId).accepted, false);

  // Correct guess after 2 mistakes: +15 (30% of 50), 1 star, streak stays 0
  const winAfterMistakes = submitGuess(round, round.missingItemId);
  assert.equal(winAfterMistakes.accepted, true);
  assert.equal(winAfterMistakes.correct, true);
  round = winAfterMistakes.state;
  assert.equal(round.phase, 'reveal');
  assert.equal(round.score, 15);
  assert.equal(round.lastRoundStars, 1);
  assert.equal(round.roundsSolved, 3);
  assert.equal(round.streak, 0);
  assert.equal(round.bestStreak, 2);

  // Clean consecutive guesses on 8 items: +50 (streak=1), +60 (streak=2), +70 (streak=3)
  let cleanRound = nextRound(round, () => 0.7);
  cleanRound = openCurtain(startCurtain(cleanRound));
  cleanRound = submitGuess(cleanRound, cleanRound.missingItemId).state;
  assert.equal(cleanRound.streak, 1);
  assert.equal(cleanRound.score, 65);
  assert.equal(cleanRound.lastRoundStars, 3);
  assert.equal(cleanRound.bestScore, 65);

  let r2 = openCurtain(startCurtain(nextRound(cleanRound, () => 0.2)));
  r2 = submitGuess(r2, r2.missingItemId).state;
  assert.equal(r2.streak, 2);
  assert.equal(r2.score, 125); // 65 + 50 + 10
  let r3 = openCurtain(startCurtain(nextRound(r2, () => 0.4)));
  r3 = submitGuess(r3, r3.missingItemId).state;
  assert.equal(r3.streak, 3);
  assert.equal(r3.bestStreak, 3);
  assert.equal(r3.score, 195); // 125 + 50 + 20
  assert.equal(r3.bestScore, 195);

  // setItemCount resets round/score/streak/roundsSolved, preserves bestStreak & bestScore, rejects invalid
  const resized = setItemCount(r3, 10, () => 0.4);
  assert.equal(resized.itemCount, 10);
  assert.equal(resized.roundNumber, 1);
  assert.equal(resized.score, 0);
  assert.equal(resized.streak, 0);
  assert.equal(resized.roundsSolved, 0);
  assert.equal(resized.bestStreak, 3);
  assert.equal(resized.bestScore, 195);
  assert.throws(() => setItemCount(resized, 5));
});

test('test_missing_engine_safe_storage_handles_corruption_and_valid_persistence', () => {
  const { runtime } = loadMissingRuntime();
  const { safeLoadConfig, safeSaveConfig, STORAGE_KEY } = runtime.MissingEngine;

  assert.equal(STORAGE_KEY, 'whats_missing_config_v1');
  const storage = createMemoryStorage();

  // Missing storage -> defaults
  assert.deepEqual(plain(safeLoadConfig(null, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 0,
    bestScore: 0,
  });

  // Missing key -> defaults
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 0,
    bestScore: 0,
  });

  // Legacy 4/5 itemCount migrates cleanly to 6 while preserving sound & bestStreak
  storage.setItem(STORAGE_KEY, JSON.stringify({ itemCount: 4, soundEnabled: false, bestStreak: 3 }));
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: false,
    bestStreak: 3,
    bestScore: 0,
  });
  storage.setItem(STORAGE_KEY, JSON.stringify({ itemCount: 5, soundEnabled: true, bestStreak: 2, bestScore: 90 }));
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 2,
    bestScore: 90,
  });

  // Corrupt JSON -> defaults
  storage.setItem(STORAGE_KEY, '{broken-json');
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 0,
    bestScore: 0,
  });

  // Non-object JSON -> defaults
  storage.setItem(STORAGE_KEY, '["not","an","object"]');
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 0,
    bestScore: 0,
  });

  // Partial / invalid values fallback cleanly per field
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ itemCount: 99, soundEnabled: false, bestStreak: -3, bestScore: -9 })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: false,
    bestStreak: 0,
    bestScore: 0,
  });

  // Valid round-trip save/load
  assert.equal(
    safeSaveConfig(storage, STORAGE_KEY, {
      itemCount: 10,
      soundEnabled: false,
      bestStreak: 8,
      bestScore: 420,
    }),
    true
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    itemCount: 10,
    soundEnabled: false,
    bestStreak: 8,
    bestScore: 420,
  });

  // Throwing storage fails gracefully
  const brokenStorage = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(plain(safeLoadConfig(brokenStorage, STORAGE_KEY)), {
    itemCount: 6,
    soundEnabled: true,
    bestStreak: 0,
    bestScore: 0,
  });
  assert.equal(safeSaveConfig(brokenStorage, STORAGE_KEY, { itemCount: 6, soundEnabled: true, bestStreak: 1, bestScore: 30 }), false);
});

test('test_missing_art_renders_all_16_distinct_inline_svgs_and_cards', () => {
  const { runtime } = loadMissingRuntime();
  const { MissingArt, MissingEngine } = runtime;

  const expectedIds = [
    'apple',
    'banana',
    'car',
    'ball',
    'sun',
    'cake',
    'rocket',
    'flower',
    'umbrella',
    'icecream',
    'star',
    'robot',
    'crown',
    'train',
    'butterfly',
    'clock',
  ];

  assert.deepEqual(plain(MissingArt.ITEM_IDS), expectedIds);
  assert.deepEqual(plain(MissingEngine.ITEM_IDS), expectedIds);

  const renderedSvgs = new Set();
  for (const id of expectedIds) {
    const meta = MissingArt.getItemMeta(id);
    assert.ok(meta && typeof meta.label === 'string' && meta.label.length >= 2, `missing Chinese label for ${id}`);

    const svg = MissingArt.renderItemSvg(id);
    assert.ok(svg.includes('<svg'), `expected inline <svg> for ${id}`);
    assert.ok(svg.includes('</svg>'), `expected closing </svg> for ${id}`);
    assert.equal(renderedSvgs.has(svg), false, `SVG for ${id} must be unique`);
    renderedSvgs.add(svg);

    const stageCard = MissingArt.renderStageItemHtml(id, { isMissingReveal: true });
    assert.ok(stageCard.includes(meta.label), `stage card for ${id} must show Chinese label`);
    assert.ok(stageCard.includes('is-revealed'), 'revealed missing item must include highlight class');

    const choiceBtn = MissingArt.renderChoiceButtonHtml(id, { isWrong: true, isWobbling: true });
    assert.ok(choiceBtn.includes(`data-item-id="${id}"`));
    assert.ok(choiceBtn.includes('is-wrong'));
    assert.ok(choiceBtn.includes('is-wobbling'));
    assert.ok(choiceBtn.includes(meta.label));
  }
});

test('test_missing_app_controller_countdown_curtain_guess_and_reveal_flow', () => {
  const { runtime } = loadMissingRuntime();
  const { MissingEngine, MissingArt, MissingApp } = runtime;

  const storage = createMemoryStorage();
  storage.setItem(
    MissingApp.STORAGE_KEY,
    JSON.stringify({ itemCount: 6, soundEnabled: true, bestStreak: 1, bestScore: 20 })
  );

  const timers = createFakeTimers();
  const audioLog = [];
  const vibrateLog = [];
  let latestVm = null;

  const controller = MissingApp.createAppController({
    engineApi: MissingEngine,
    artApi: MissingArt,
    storage,
    storageKey: MissingApp.STORAGE_KEY,
    audioCue: {
      playStart: (enabled) => audioLog.push(['start', enabled]),
      playCurtain: (enabled) => audioLog.push(['curtain', enabled]),
      playReadyToGuess: (enabled) => audioLog.push(['ready', enabled]),
      playWrong: (enabled) => audioLog.push(['wrong', enabled]),
      playWin: (enabled) => audioLog.push(['win', enabled]),
    },
    vibrate: (kind) => vibrateLog.push(kind),
    scheduleTimer: timers.scheduleTimer,
    cancelTimer: timers.cancelTimer,
    rng: () => 0.25,
    onRender: (vm) => {
      latestVm = vm;
    },
  });

  controller.init();
  assert.equal(latestVm.game.itemCount, 6);
  assert.equal(latestVm.game.bestStreak, 1);
  assert.equal(latestVm.game.bestScore, 20);
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 5);
  assert.equal(timers.activeTimers().length, 1);

  // Tick 5 -> 4 -> 3 -> 2 -> 1 -> auto curtain
  for (const expectedSec of [4, 3, 2, 1]) {
    timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
    assert.equal(latestVm.game.phase, 'memorize');
    assert.equal(latestVm.memorizeRemainingSec, expectedSec);
  }
  timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
  assert.equal(latestVm.game.phase, 'curtain');
  assert.equal(latestVm.memorizeRemainingSec, 0);
  assert.deepEqual(audioLog[audioLog.length - 1], ['curtain', true]);

  // Rapid tap on handleReady during curtain is ignored
  assert.equal(controller.handleReady(), false);

  // Curtain timer finishes -> opens into guess phase
  timers.fireNext(MissingApp.CURTAIN_DURATION_MS);
  assert.equal(latestVm.game.phase, 'guess');
  assert.deepEqual(audioLog[audioLog.length - 1], ['ready', true]);

  // Wrong guess triggers gentle wobble and deducts points (0 floor)
  const wrongId = latestVm.game.choices.find((id) => id !== latestVm.game.missingItemId);
  assert.equal(controller.handleGuess(wrongId), true);
  assert.equal(latestVm.game.phase, 'guess');
  assert.equal(latestVm.lastWrongItemId, wrongId);
  assert.equal(latestVm.game.score, 0);
  assert.deepEqual(audioLog[audioLog.length - 1], ['wrong', true]);

  // Duplicate wrong guess is ignored
  assert.equal(controller.handleGuess(wrongId), false);

  timers.fireNext(MissingApp.WOBBLE_DURATION_MS);
  assert.equal(latestVm.lastWrongItemId, null);

  // NextRound rejected before reveal
  assert.equal(controller.handleNextRound(), false);

  // Right guess after mistake reveals missing item, awards 9 pts (30% of 30)
  assert.equal(controller.handleGuess(latestVm.game.missingItemId), true);
  assert.equal(latestVm.game.phase, 'reveal');
  assert.equal(latestVm.game.roundsSolved, 1);
  assert.equal(latestVm.game.score, 9);
  assert.equal(latestVm.game.streak, 0);
  assert.deepEqual(audioLog[audioLog.length - 1], ['win', true]);

  // Next round starts round 2 cleanly
  assert.equal(controller.handleNextRound(), true);
  assert.equal(latestVm.game.roundNumber, 2);
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 5);

  // Early skip "我记住啦！" cancels countdown timer immediately
  assert.equal(timers.activeTimers().length, 1);
  assert.equal(controller.handleReady(), true);
  assert.equal(latestVm.game.phase, 'curtain');
  assert.equal(timers.activeTimers().length, 1);
  assert.equal(timers.activeTimers()[0].ms, MissingApp.CURTAIN_DURATION_MS);

  timers.fireNext(MissingApp.CURTAIN_DURATION_MS);
  assert.equal(latestVm.game.phase, 'guess');

  // Two clean guesses raise streak to 2, score = 9 + 30 + 40 = 79 > 20 and persist bestScore
  assert.equal(controller.handleGuess(latestVm.game.missingItemId), true);
  assert.equal(latestVm.game.streak, 1);
  assert.equal(controller.handleNextRound(), true);
  assert.equal(controller.handleReady(), true);
  timers.fireNext(MissingApp.CURTAIN_DURATION_MS);
  assert.equal(controller.handleGuess(latestVm.game.missingItemId), true);
  assert.equal(latestVm.game.streak, 2);
  assert.equal(latestVm.game.bestStreak, 2);
  assert.equal(latestVm.game.score, 79);
  assert.equal(latestVm.game.bestScore, 79);

  const persistedAfterWin = JSON.parse(storage.getItem(MissingApp.STORAGE_KEY));
  assert.equal(persistedAfterWin.bestStreak, 2);
  assert.equal(persistedAfterWin.bestScore, 79);
});

test('test_missing_app_controller_difficulty_change_restart_and_sound_cancel_timers_and_persist', () => {
  const { runtime } = loadMissingRuntime();
  const { MissingEngine, MissingArt, MissingApp } = runtime;

  const storage = createMemoryStorage();
  const timers = createFakeTimers();
  let latestVm = null;

  const controller = MissingApp.createAppController({
    engineApi: MissingEngine,
    artApi: MissingArt,
    storage,
    storageKey: MissingApp.STORAGE_KEY,
    audioCue: {
      playStart: () => {},
      playCurtain: () => {},
      playReadyToGuess: () => {},
      playWrong: () => {},
      playWin: () => {},
    },
    scheduleTimer: timers.scheduleTimer,
    cancelTimer: timers.cancelTimer,
    rng: () => 0.45,
    onRender: (vm) => {
      latestVm = vm;
    },
  });

  controller.init();
  assert.equal(controller.handleReady(), true);
  assert.equal(latestVm.game.phase, 'curtain');
  assert.equal(timers.activeTimers().length, 1);

  // Changing difficulty mid-curtain cancels curtain timer, persists itemCount=10, starts 4s memorize round
  assert.equal(controller.changeItemCount(10), true);
  assert.equal(latestVm.game.itemCount, 10);
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 4);
  assert.equal(timers.activeTimers().length, 1);
  assert.equal(timers.activeTimers()[0].ms, MissingApp.COUNTDOWN_STEP_MS);

  // Same or invalid difficulty change returns false
  assert.equal(controller.changeItemCount(10), false);
  assert.equal(controller.changeItemCount(5), false);
  assert.equal(controller.changeItemCount(99), false);

  // Toggle sound preserves active timer and persists config
  const timerIdBeforeToggle = timers.activeTimers()[0].id;
  controller.toggleSound();
  assert.equal(latestVm.soundEnabled, false);
  assert.equal(timers.activeTimers().length, 1);
  assert.equal(timers.activeTimers()[0].id, timerIdBeforeToggle);

  const persisted = JSON.parse(storage.getItem(MissingApp.STORAGE_KEY));
  assert.deepEqual(persisted, {
    itemCount: 10,
    soundEnabled: false,
    bestStreak: 0,
    bestScore: 0,
  });

  // Win 1 round then restart -> round resets to 1, score=0, streak=0, bestStreak/bestScore preserved
  controller.handleReady();
  timers.fireNext(MissingApp.CURTAIN_DURATION_MS);
  controller.handleGuess(latestVm.game.missingItemId);
  assert.equal(latestVm.game.bestStreak, 1);
  assert.equal(latestVm.game.bestScore, 80);

  controller.handleRestart();
  assert.equal(latestVm.game.roundNumber, 1);
  assert.equal(latestVm.game.score, 0);
  assert.equal(latestVm.game.streak, 0);
  assert.equal(latestVm.game.roundsSolved, 0);
  assert.equal(latestVm.game.bestStreak, 1);
  assert.equal(latestVm.game.bestScore, 80);
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 4);
  assert.equal(timers.activeTimers().length, 1);

  // Dispose cleans up active timers
  controller.dispose();
  assert.equal(timers.activeTimers().length, 0);
});

test('test_missing_app_audio_cue_handles_missing_or_broken_audio_context', () => {
  const { runtime } = loadMissingRuntime();
  const { createAudioCue } = runtime.MissingApp;

  const noCtxCue = createAudioCue(() => null);
  assert.doesNotThrow(() => {
    noCtxCue.playStart(true);
    noCtxCue.playCurtain(true);
    noCtxCue.playReadyToGuess(true);
    noCtxCue.playWrong(true);
    noCtxCue.playWin(true);
  });

  const throwingCue = createAudioCue(() => {
    throw new Error('AudioContext blocked');
  });
  assert.doesNotThrow(() => {
    throwingCue.playWin(true);
    throwingCue.playWin(false);
  });
});

test('test_whats_missing_help_modal_pauses_and_resumes_memorize_countdown', () => {
  const { html, runtime } = loadMissingRuntime();
  assert.ok(html.includes('id="btn-help"'), 'whats-missing must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'whats-missing must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'whats-missing must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.match(
    html,
    /@media\s*\(max-width:\s*420px\)\s*\{[\s\S]*?\.home-link,\s*\.icon-btn\s*\{[\s\S]*?width:\s*3[456]px/,
    'whats-missing must compact topbar buttons on narrow <=420px phones to prevent status-pill clipping'
  );
  assert.match(
    html,
    /#status-round\s*\{[^}]*text-overflow:\s*ellipsis[\s\S]*?\.best-badge\s*\{[^}]*flex-shrink:\s*0/,
    'whats-missing #status-round must truncate cleanly without clipping .best-badge'
  );
  assert.ok(html.includes('我记住啦！🪄'), 'whats-missing help copy must match exact ready button text');

  const { MissingEngine, MissingArt, MissingApp } = runtime;
  const timers = createFakeTimers();
  const storage = createMemoryStorage();
  let latestVm = null;
  const controller = MissingApp.createAppController({
    engineApi: MissingEngine,
    artApi: MissingArt,
    storage,
    scheduleTimer: timers.scheduleTimer,
    cancelTimer: timers.cancelTimer,
    rng: () => 0.25,
    onRender: (vm) => { latestVm = vm; },
  });

  controller.init();
  assert.equal(latestVm.game.phase, 'memorize');
  assert.equal(latestVm.memorizeRemainingSec, 5);
  assert.equal(timers.activeTimers().length, 1);

  // Tick 1 second -> 4s remaining
  timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
  assert.equal(latestVm.memorizeRemainingSec, 4);

  // Opening help pauses memorize countdown timer
  controller.openHelp();
  assert.equal(latestVm.showHelpModal, true);
  assert.equal(timers.activeTimers().length, 0, 'memorize countdown timer must pause while help modal is open');

  // Closing help resumes countdown from preserved remaining seconds
  controller.closeHelp();
  assert.equal(latestVm.showHelpModal, false);
  assert.equal(latestVm.memorizeRemainingSec, 4);
  assert.equal(timers.activeTimers().length, 1, 'memorize countdown timer must resume when help modal closes');
  timers.fireNext(MissingApp.COUNTDOWN_STEP_MS);
  assert.equal(latestVm.memorizeRemainingSec, 3);

  controller.dispose();
});
