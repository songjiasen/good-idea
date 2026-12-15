import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const TRAIN_INDEX = path.join(ROOT_DIR, 'pattern-train', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in pattern-train/index.html`);
  }
  return match[1];
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function createSeededRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function loadTrainRuntime() {
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  const context = {
    globalThis: null,
    Math,
    JSON,
    Number,
    Array,
    Object,
    String,
    Boolean,
    Set,
    Map,
    Error,
    setTimeout,
    clearTimeout,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'train-engine'), context);
  vm.runInContext(extractScriptById(html, 'train-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

function assertSequenceMatchesPattern(puzzle) {
  const { patternType, sequence, missingIndex, answerId } = puzzle;
  assert.ok(Array.isArray(sequence) && sequence.length >= 4, 'sequence must have at least 4 cars');
  assert.ok(
    Number.isInteger(missingIndex) && missingIndex >= 0 && missingIndex < sequence.length,
    `invalid missingIndex ${missingIndex}`
  );
  assert.equal(answerId, sequence[missingIndex], 'answerId must match sequence[missingIndex]');

  if (patternType === 'ABAB') {
    assert.notEqual(sequence[0], sequence[1], 'ABAB needs 2 distinct tokens');
    for (let i = 0; i < sequence.length; i += 1) {
      assert.equal(sequence[i], sequence[i % 2], `ABAB mismatch at ${i}`);
    }
    assert.ok(missingIndex >= 2, 'ABAB missingIndex must appear after first full AB cycle');
  } else if (patternType === 'AAB') {
    assert.equal(sequence.length, 6);
    assert.equal(sequence[0], sequence[1]);
    assert.notEqual(sequence[0], sequence[2]);
    for (let i = 0; i < sequence.length; i += 1) {
      assert.equal(sequence[i], sequence[i % 3], `AAB mismatch at ${i}`);
    }
    assert.ok(missingIndex >= 3, 'AAB missingIndex must appear after first full AAB cycle');
  } else if (patternType === 'ABB') {
    assert.equal(sequence.length, 6);
    assert.equal(sequence[1], sequence[2]);
    assert.notEqual(sequence[0], sequence[1]);
    for (let i = 0; i < sequence.length; i += 1) {
      assert.equal(sequence[i], sequence[i % 3], `ABB mismatch at ${i}`);
    }
    assert.ok(missingIndex >= 3, 'ABB missingIndex must appear after first full ABB cycle');
  } else if (patternType === 'AABB') {
    assert.equal(sequence.length, 6);
    assert.equal(sequence[0], sequence[1]);
    assert.equal(sequence[2], sequence[3]);
    assert.notEqual(sequence[0], sequence[2]);
    for (let i = 0; i < sequence.length; i += 1) {
      assert.equal(sequence[i], sequence[i % 4], `AABB mismatch at ${i}`);
    }
    assert.ok(missingIndex >= 4, 'AABB missingIndex must appear after first full AABB cycle');
  } else if (patternType === 'ABC') {
    assert.equal(sequence.length, 6);
    const distinct = new Set(sequence.slice(0, 3));
    assert.equal(distinct.size, 3, 'ABC needs 3 distinct tokens');
    for (let i = 0; i < sequence.length; i += 1) {
      assert.equal(sequence[i], sequence[i % 3], `ABC mismatch at ${i}`);
    }
    assert.ok(missingIndex >= 3, 'ABC missingIndex must appear after first full ABC cycle');
  } else if (patternType === 'COUNT_1234') {
    assert.deepEqual(plain(sequence), ['dot-1', 'dot-2', 'dot-3', 'dot-4']);
    assert.ok(missingIndex >= 2, 'COUNT_1234 missingIndex must be 2 or 3 for clarity');
  } else {
    assert.fail(`Unexpected patternType: ${patternType}`);
  }
}

test('test_pattern_train_page_is_standalone_single_file_with_required_ui_shell', () => {
  assert.ok(fs.existsSync(TRAIN_INDEX), 'good-idea/pattern-train/index.html must exist');
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');

  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'pattern-train/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'pattern-train/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'pattern-train/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'must declare mobile viewport-fit=cover');
  assert.ok(html.includes('100dvh'), 'must use 100dvh mobile portrait layout');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'must include relative back link to ../');
  assert.ok(html.includes('<title>规律小火车 · Good Idea</title>'), 'must include expected page title');
  assert.ok(html.includes('id="btn-sound"'), 'must include sound toggle button');
  assert.ok(html.includes('id="btn-next"'), 'must include next/restart train button');
  assert.ok(html.includes('data-tier="easy"'), 'must include easy tier selector');
  assert.ok(html.includes('data-tier="medium"'), 'must include medium tier selector');
  assert.ok(html.includes('data-tier="hard"'), 'must include hard tier selector');
  assert.ok(html.includes('AB 简单'), 'must show AB 简单 label');
  assert.ok(html.includes('AAB 进阶'), 'must show AAB 进阶 label');
  assert.ok(html.includes('ABC 挑战'), 'must show ABC 挑战 label');
  assert.ok(html.includes('pattern_train_config_v1'), 'must use dedicated storage key pattern_train_config_v1');
  assert.ok(html.includes('prefers-reduced-motion'), 'must support prefers-reduced-motion');
});

test('test_pattern_train_supports_ipad_landscape_and_non_distorting_scenery', () => {
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'pattern-train/index.html must contain inline style block');
  const css = styleMatch[1];

  const shortMedia = '@media (max-height: 660px)';
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(shortMedia), 'pattern-train must keep short-height breakpoint');
  assert.ok(css.includes(splitMedia), 'pattern-train must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'pattern-train must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(
    css.indexOf(splitMedia) > css.indexOf(shortMedia) && css.indexOf(ipadMedia) > css.indexOf(splitMedia),
    'tablet and iPad landscape rules must cascade after short-height rule'
  );

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*960px/, 'iPad landscape must widen .app-shell to 960px');
  assert.match(afterIpad, /data-car-count="4"[\s\S]*?118px/, 'iPad landscape must scale up 4-car train width');
  assert.match(afterIpad, /data-car-count="6"[\s\S]*?94px/, 'iPad landscape must scale up 6-car train width');
  assert.match(afterIpad, /\.choice-grid[\s\S]*?max-width:\s*740px/, 'iPad landscape must cap choice-grid at 740px');
  assert.match(afterIpad, /\.tier-bar[\s\S]*?max-width:\s*740px/, 'iPad landscape must cap tier-bar at 740px');

  assert.match(html, /class="scenery-sky"[^>]*preserveAspectRatio="xMidYMin meet"/, 'sky SVG must preserve aspect ratio');
  assert.match(html, /cx="580" cy="52"/, 'sun must sit left of top-right theme chip to prevent overlap on compact landscape');
  assert.match(html, /class="track-bed"[\s\S]*?viewBox="0 0 960 52"[^>]*preserveAspectRatio="xMidYMid slice"/, 'track-bed SVG must cover 960px width without stretching sleepers');

  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  assert.ok(css.includes(phoneLandscapeMedia), 'pattern-train must compact stage/dock for ultra-short phone landscape (844x390)');
  assert.ok(css.indexOf(phoneLandscapeMedia) > css.indexOf(shortMedia), 'phone landscape rule must override max-height: 660px');
});

test('test_pattern_train_help_modal_markup', () => {
  const html = fs.readFileSync(TRAIN_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'pattern-train must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'pattern-train must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'pattern-train must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('形状、水果、动物、点数 4 大主题'), 'pattern-train help copy must match actual themes');
});

test('test_train_engine_validates_tiers_and_generates_unambiguous_puzzles_for_all_tiers', () => {
  const { runtime } = loadTrainRuntime();
  const { TIERS, DEFAULT_TIER, THEMES, validateTier, generatePuzzle } = runtime.TrainEngine;

  assert.deepEqual(plain(TIERS), ['easy', 'medium', 'hard']);
  assert.equal(DEFAULT_TIER, 'easy');
  assert.equal(validateTier('easy').valid, true);
  assert.equal(validateTier('medium').valid, true);
  assert.equal(validateTier('hard').valid, true);
  assert.equal(validateTier('expert').valid, false);
  assert.equal(validateTier(null).valid, false);

  const rng = createSeededRng(42);
  const seenHardPatterns = new Set();
  const seenMediumPatterns = new Set();
  const seenThemes = new Set();

  for (const tier of TIERS) {
    for (let i = 0; i < 36; i += 1) {
      const puzzle = generatePuzzle(tier, rng);
      assert.equal(puzzle.tier, tier);
      assert.ok(THEMES[puzzle.themeId], `unknown themeId ${puzzle.themeId}`);
      assert.equal(puzzle.status, 'playing');
      assert.deepEqual(plain(puzzle.wrongChoices), []);

      assertSequenceMatchesPattern(puzzle);

      // Choices validation: 3 unique tokens from same theme, including answerId
      assert.equal(puzzle.choices.length, 3);
      assert.equal(new Set(puzzle.choices).size, 3, 'choices must be 3 unique tokens');
      assert.ok(puzzle.choices.includes(puzzle.answerId), 'choices must contain answerId');
      const themeTokens = THEMES[puzzle.themeId].tokens;
      for (const c of puzzle.choices) {
        assert.ok(themeTokens.includes(c), `choice ${c} must belong to theme ${puzzle.themeId}`);
      }

      if (tier === 'easy') {
        assert.equal(puzzle.patternType, 'ABAB');
      } else if (tier === 'medium') {
        assert.ok(['AAB', 'ABB', 'AABB'].includes(puzzle.patternType));
        seenMediumPatterns.add(puzzle.patternType);
      } else if (tier === 'hard') {
        assert.ok(['ABC', 'COUNT_1234'].includes(puzzle.patternType));
        seenHardPatterns.add(puzzle.patternType);
      }
      seenThemes.add(puzzle.themeId);
    }
  }

  assert.ok(seenMediumPatterns.size >= 2, 'medium tier should vary between AAB/ABB/AABB patterns');
  assert.ok(seenHardPatterns.has('ABC') && seenHardPatterns.has('COUNT_1234'), 'hard tier should generate both ABC and COUNT_1234');
  assert.equal(seenThemes.size, 4, 'all 4 themes (shapes, fruits, animals, dots) should appear');
});

test('test_train_engine_pick_choice_handles_wrong_duplicate_right_and_post_solve_states', () => {
  const { runtime } = loadTrainRuntime();
  const { createGameState, pickChoice, advanceToNextTrain, changeTier } = runtime.TrainEngine;

  const rng = createSeededRng(99);
  const s0 = createGameState({ tier: 'easy', stars: 2 }, rng);
  assert.equal(s0.status, 'playing');
  assert.equal(s0.stars, 2);
  assert.equal(s0.trainsSolved, 0);
  assert.equal(s0.perfectCount, 0);

  const wrongIds = s0.choices.filter((id) => id !== s0.answerId);
  assert.equal(wrongIds.length, 2);

  // Unknown token ignored
  const sUnknown = pickChoice(s0, 'nonexistent-token');
  assert.deepEqual(plain(sUnknown.wrongChoices), []);
  assert.equal(sUnknown.status, 'playing');

  // First wrong pick
  const s1 = pickChoice(s0, wrongIds[0]);
  assert.equal(s1.status, 'playing');
  assert.deepEqual(plain(s1.wrongChoices), [wrongIds[0]]);
  assert.equal(s1.stars, 2);
  assert.equal(s1.trainsSolved, 0);

  // Duplicate wrong pick ignored
  const s1Dup = pickChoice(s1, wrongIds[0]);
  assert.deepEqual(plain(s1Dup.wrongChoices), [wrongIds[0]]);

  // Correct pick after wrong pick awards star & trainsSolved, does not increment perfectCount
  const s2 = pickChoice(s1, s1.answerId);
  assert.equal(s2.status, 'solved');
  assert.equal(s2.stars, 3);
  assert.equal(s2.trainsSolved, 1);
  assert.equal(s2.perfectCount, 0);

  // Picks after solved are ignored
  const sAfter = pickChoice(s2, wrongIds[1]);
  assert.equal(sAfter.status, 'solved');
  assert.equal(sAfter.stars, 3);
  assert.equal(sAfter.trainsSolved, 1);

  // Next train preserves progression and resets round fields
  const s3 = advanceToNextTrain(s2, rng);
  assert.equal(s3.status, 'playing');
  assert.deepEqual(plain(s3.wrongChoices), []);
  assert.equal(s3.stars, 3);
  assert.equal(s3.trainsSolved, 1);

  // First-try correct increments perfectCount as well
  const s4 = pickChoice(s3, s3.answerId);
  assert.equal(s4.status, 'solved');
  assert.equal(s4.stars, 4);
  assert.equal(s4.trainsSolved, 2);
  assert.equal(s4.perfectCount, 1);

  // Change tier preserves stars and rejects invalid tier
  const s5 = changeTier(s4, 'hard', rng);
  assert.equal(s5.tier, 'hard');
  assert.equal(s5.status, 'playing');
  assert.equal(s5.stars, 4);
  assert.throws(() => changeTier(s5, 'impossible', rng));
});

test('test_train_engine_safe_storage_handles_missing_corrupt_and_valid_payloads', () => {
  const { runtime } = loadTrainRuntime();
  const { safeLoadConfig, safeSaveConfig, STORAGE_KEY } = runtime.TrainEngine;

  assert.equal(STORAGE_KEY, 'pattern_train_config_v1');

  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });

  // Corrupt JSON
  storage.setItem(STORAGE_KEY, '{corrupt');
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });

  // Invalid fields inside valid JSON
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ tier: 'bad-tier', soundEnabled: 'yes', stars: -5 })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });

  // Valid save & reload
  assert.equal(
    safeSaveConfig(storage, STORAGE_KEY, {
      tier: 'medium',
      soundEnabled: false,
      stars: 14,
    }),
    true
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'medium',
    soundEnabled: false,
    stars: 14,
  });

  // Throwing storage fails safely
  const brokenStorage = {
    getItem: () => {
      throw new Error('quota');
    },
    setItem: () => {
      throw new Error('quota');
    },
  };
  assert.deepEqual(plain(safeLoadConfig(brokenStorage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });
  assert.equal(safeSaveConfig(brokenStorage, STORAGE_KEY, { tier: 'easy', soundEnabled: true, stars: 1 }), false);
});

test('test_train_art_renders_distinct_crisp_svgs_for_locomotive_missing_slot_and_all_16_tokens', () => {
  const { runtime } = loadTrainRuntime();
  const { THEMES } = runtime.TrainEngine;
  const {
    TOKEN_META,
    TIER_META,
    renderLocomotiveSvg,
    renderMissingSlotSvg,
    renderCarSvg,
    renderTokenSymbolSvg,
  } = runtime.TrainArt;

  assert.equal(TIER_META.easy.label, 'AB 简单');
  assert.equal(TIER_META.medium.label, 'AAB 进阶');
  assert.equal(TIER_META.hard.label, 'ABC 挑战');

  const locoSvg = renderLocomotiveSvg();
  assert.ok(locoSvg.includes('<svg') && locoSvg.includes('viewBox='), 'locomotive must be SVG with viewBox');
  assert.ok(locoSvg.includes('steam-puff'), 'locomotive SVG must include steam puffs');

  const missingSvg = renderMissingSlotSvg();
  assert.ok(missingSvg.includes('<svg') && missingSvg.includes('?'), 'missing slot SVG must show ?');

  const allTokens = Object.values(THEMES).flatMap((t) => t.tokens);
  assert.equal(allTokens.length, 16);

  const symbolMarkups = new Set();
  for (const tokenId of allTokens) {
    assert.ok(TOKEN_META[tokenId], `missing TOKEN_META for ${tokenId}`);
    const symbolSvg = renderTokenSymbolSvg(tokenId);
    assert.ok(symbolSvg.includes('<svg') && symbolSvg.includes('</svg>'), `${tokenId} symbol must be crisp SVG`);
    symbolMarkups.add(symbolSvg);

    const carSvg = renderCarSvg(tokenId);
    assert.ok(carSvg.includes('<svg') && carSvg.includes('viewBox='), `${tokenId} car must be SVG with viewBox`);
    assert.equal(/https?:\/\//i.test(carSvg.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')), false);
  }
  assert.equal(symbolMarkups.size, 16, 'each of the 16 tokens must produce a distinct SVG symbol');
});

test('test_train_app_controller_handles_depart_timer_double_tap_lock_tier_switch_and_storage', () => {
  const { runtime } = loadTrainRuntime();
  const { TrainEngine, TrainArt, TrainApp } = runtime;

  assert.equal(TrainApp.DEPART_DURATION_MS, 1150);

  const store = new Map();
  store.set(
    'pattern_train_config_v1',
    JSON.stringify({ tier: 'easy', soundEnabled: true, stars: 5 })
  );
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const timers = [];
  const cues = [];
  let latestVm = null;

  const controller = TrainApp.createAppController({
    engineApi: TrainEngine,
    artApi: TrainArt,
    storage,
    storageKey: 'pattern_train_config_v1',
    audioCue: {
      playBoop: (enabled) => cues.push({ type: 'boop', enabled }),
      playSuccess: (enabled) => cues.push({ type: 'success', enabled }),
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
    rng: createSeededRng(777),
    onRender: (vmSnapshot) => {
      latestVm = vmSnapshot;
    },
  });

  controller.init();
  assert.equal(latestVm.game.tier, 'easy');
  assert.equal(latestVm.game.stars, 5);
  assert.equal(latestVm.trainNumber, 1);
  assert.equal(latestVm.isDeparting, false);
  assert.equal(latestVm.soundEnabled, true);

  // Wrong tap plays boop, keeps playing, duplicate wrong tap is ignored
  const wrongChoice = latestVm.game.choices.find((c) => c !== latestVm.game.answerId);
  assert.equal(controller.selectChoice(wrongChoice), true);
  assert.equal(latestVm.game.status, 'playing');
  assert.equal(latestVm.lastWrongTokenId, wrongChoice);
  assert.deepEqual(plain(latestVm.game.wrongChoices), [wrongChoice]);
  assert.deepEqual(cues, [{ type: 'boop', enabled: true }]);

  assert.equal(controller.selectChoice(wrongChoice), false);
  assert.equal(cues.length, 1);

  // Right tap starts depart sequence, plays success whistle, persists stars immediately
  const rightChoice = latestVm.game.answerId;
  assert.equal(controller.selectChoice(rightChoice), true);
  assert.equal(latestVm.game.status, 'solved');
  assert.equal(latestVm.lastWrongTokenId, null);
  assert.equal(latestVm.isDeparting, true);
  assert.equal(latestVm.game.stars, 6);
  assert.deepEqual(cues[1], { type: 'success', enabled: true });
  assert.equal(JSON.parse(store.get('pattern_train_config_v1')).stars, 6);

  // Double-tap during depart is blocked
  const otherWrong = latestVm.game.choices.find((c) => c !== rightChoice && c !== wrongChoice);
  assert.equal(controller.selectChoice(otherWrong), false);
  assert.equal(controller.selectChoice(rightChoice), false);

  // Fire depart timer -> rolls in train #2
  const prevRoundId = latestVm.game.roundId;
  const departTimer = timers.find((t) => !t.cancelled && t.ms === TrainApp.DEPART_DURATION_MS);
  assert.ok(departTimer, 'must schedule depart timer');
  departTimer.fn();
  assert.equal(latestVm.isDeparting, false);
  assert.equal(latestVm.game.status, 'playing');
  assert.equal(latestVm.trainNumber, 2);
  assert.ok(latestVm.game.roundId > prevRoundId, 'roundId must advance on next train');

  // Solve again, then switch tier mid-depart -> cancels pending timer & updates storage
  assert.equal(controller.selectChoice(latestVm.game.answerId), true);
  assert.equal(latestVm.isDeparting, true);
  const secondTimer = timers[timers.length - 1];
  assert.equal(secondTimer.cancelled, false);

  assert.equal(controller.changeTier('hard'), true);
  assert.equal(secondTimer.cancelled, true, 'tier change must cancel pending depart timer');
  assert.equal(latestVm.isDeparting, false);
  assert.equal(latestVm.game.tier, 'hard');
  assert.equal(latestVm.game.status, 'playing');

  // Toggle sound & verify persisted config
  controller.toggleSound();
  assert.equal(latestVm.soundEnabled, false);
  assert.deepEqual(JSON.parse(store.get('pattern_train_config_v1')), {
    tier: 'hard',
    soundEnabled: false,
    stars: 7,
  });

  // Next train manually cancels nothing if idle, or works cleanly during depart
  assert.equal(controller.selectChoice(latestVm.game.answerId), true);
  const thirdTimer = timers[timers.length - 1];
  assert.equal(controller.nextTrain(), true);
  assert.equal(thirdTimer.cancelled, true);
  assert.equal(latestVm.isDeparting, false);
  assert.equal(latestVm.game.status, 'playing');

  // Audio cue fallback when AudioContext throws
  const brokenAudio = TrainApp.createAudioCue(() => {
    throw new Error('blocked');
  });
  assert.doesNotThrow(() => {
    brokenAudio.playBoop(true);
    brokenAudio.playSuccess(true);
  });
});
