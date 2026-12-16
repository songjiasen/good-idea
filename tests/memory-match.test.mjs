import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MEMORY_INDEX = path.join(ROOT_DIR, 'memory-match', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in memory-match/index.html`);
  }
  return match[1];
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function loadMemoryRuntime() {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  const context = {
    globalThis: null,
    Math,
    JSON,
    Number,
    Array,
    Object,
    String,
    Boolean,
    Error,
    RangeError,
    Set,
    Map,
    setTimeout,
    clearTimeout,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'memory-engine'), context);
  vm.runInContext(extractScriptById(html, 'memory-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

function makeCycleRng(seq) {
  let idx = 0;
  return () => {
    const val = seq[idx % seq.length];
    idx += 1;
    return val;
  };
}

function findMismatchPair(cards) {
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      if (!cards[i].matched && !cards[j].matched && cards[i].animalId !== cards[j].animalId) {
        return [i, j];
      }
    }
  }
  throw new Error('Expected at least one mismatch pair');
}

function findMatchingPair(cards) {
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      if (!cards[i].matched && !cards[j].matched && cards[i].animalId === cards[j].animalId) {
        return [i, j];
      }
    }
  }
  throw new Error('Expected at least one matching pair');
}

function findThirdUnmatchedIndex(cards, excludedA, excludedB) {
  for (let i = 0; i < cards.length; i += 1) {
    if (i !== excludedA && i !== excludedB && !cards[i].matched) {
      return i;
    }
  }
  throw new Error('Expected third unmatched card');
}

test('test_memory_match_page_is_standalone_single_file_with_relative_home_link', () => {
  assert.ok(fs.existsSync(MEMORY_INDEX), 'good-idea/memory-match/index.html must exist');
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'memory-match/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'memory-match/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'memory-match/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'memory-match/index.html must declare mobile viewport-fit=cover');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'memory-match/index.html must include relative back link to ../');
  assert.ok(html.includes('<title>动物翻翻乐 · Good Idea</title>'), 'must use expected title');
  assert.ok(html.includes('100dvh'), 'must lock height to 100dvh');
  assert.ok(html.includes('touch-action: manipulation'), 'must set touch-action: manipulation');
  assert.ok(html.includes('prefers-reduced-motion'), 'must respect prefers-reduced-motion');
  assert.ok(html.includes('id="btn-sound"'), 'must include #btn-sound');
  assert.ok(html.includes('id="btn-restart"'), 'must include #btn-restart');
  assert.ok(html.includes('4×4') && html.includes('4×5') && html.includes('4×6'), 'must render upgraded grid pills');
  assert.equal(html.includes('data-grid="2x3"'), false, 'must retire legacy 2x3 grid button');
  assert.equal(html.includes('data-grid="3x4"'), false, 'must retire legacy 3x4 grid button');
  assert.ok(html.includes('单人闯关') && html.includes('亲子 PK'), 'must render player mode toggles');
  assert.ok(html.includes('memory_match_config_v1'), 'must use independent storage key');

  // Regression guard: .card-inner must be block-level (never display:inline on <span>, which ignores width/height and rotateY)
  const cardInnerCss = html.match(/\.card-inner\s*\{([^}]*)\}/);
  assert.ok(cardInnerCss, 'must define .card-inner CSS rule');
  assert.match(cardInnerCss[1], /display\s*:\s*block\s*;/, '.card-inner must declare display: block so rotateY(180deg) works');

  // .card-scene must host 3D perspective outside <button> and separate front/back in Z space for Safari/WKWebView
  const cardSceneCss = html.match(/\.card-scene\s*\{([^}]*)\}/);
  assert.ok(cardSceneCss, 'must define .card-scene wrapper CSS rule for 3D perspective');
  assert.match(cardSceneCss[1], /display\s*:\s*block\s*;/);
  assert.match(cardSceneCss[1], /perspective\s*:/);
  assert.match(html, /\.card-cover[\s\S]*?translateZ\(/, '.card-cover must use translateZ separation');
  assert.match(html, /\.card-reveal[\s\S]*?translateZ\(/, '.card-reveal must use translateZ separation');
  assert.match(html, /\.pk-scoreboard\s*\{[^}]*minmax\(0,\s*1fr\)\s+auto\s+minmax\(0,\s*1fr\)/, '.pk-scoreboard must keep equal columns under multi-digit scores');
  assert.match(html, /\.team-score\s*\{[^}]*white-space:\s*nowrap/, '.team-score must stay single-line');
  assert.match(html, /@media\s*\(max-width:\s*400px\)[\s\S]*?\.team-card[\s\S]*?\.team-score/, 'narrow portrait must compact PK team cards and scores');
});

test('test_memory_match_supports_tablet_and_ipad_landscape_grid_reflow', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'memory-match/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'memory-match must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'memory-match must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*900px/, 'iPad landscape must widen .app-shell to 900px');
  assert.match(
    afterIpad,
    /\.board-grid\[data-grid="4x5"\][\s\S]*?grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
    '4x5 grid must reflow via CSS to 5 columns by 4 rows in iPad landscape'
  );
  assert.match(
    afterIpad,
    /\.board-grid\[data-grid="4x6"\][\s\S]*?grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
    '4x6 grid must reflow via CSS to 6 columns by 4 rows in iPad landscape'
  );
  assert.match(afterIpad, /\.animal-art[\s\S]*?max-width:\s*124px/, 'iPad landscape must raise .animal-art cap to 124px');
  assert.match(afterIpad, /\.win-card[\s\S]*?max-width:\s*400px/, 'iPad landscape must widen .win-card to 400px');
  assert.doesNotMatch(
    afterIpad,
    /max-height:\s*min\(\s*100%/,
    'iPad landscape .board-grid max-height must avoid % inside min() inside flex container for WebKit reliability'
  );
});

test('test_memory_match_supports_short_and_mobile_landscape_layout', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'memory-match/index.html must contain inline style block');
  const css = styleMatch[1];

  assert.match(
    css,
    /\.stage\s*\{[^}]*flex-direction:\s*column[\s\S]*?\.board-grid\s*\{[^}]*flex:\s*1\s+1\s+0%/,
    '.stage column flex + .board-grid flex: 1 1 0% provides definite track height without nested % collapse'
  );

  const shortLandscapeMedia = '@media (orientation: landscape) and (max-height: 539px)';
  assert.ok(css.includes(shortLandscapeMedia), 'memory-match must handle short/mobile landscape heights < 540px');
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  assert.ok(css.indexOf(shortLandscapeMedia) < css.indexOf(splitMedia), 'short landscape rules must precede tablet split breakpoint');

  const shortBlock = css.slice(css.indexOf(shortLandscapeMedia), css.indexOf(splitMedia));
  assert.match(shortBlock, /\.app-shell\s*\{[^}]*max-width:\s*920px/, 'short landscape must widen .app-shell beyond portrait 480px');
  assert.match(shortBlock, /\.home-link,\s*\.icon-btn\s*\{[^}]*width:\s*32px/, 'short landscape must compact topbar buttons');
  assert.match(
    shortBlock,
    /\.board-grid\[data-grid="4x4"\][\s\S]*?grid-template-columns:\s*repeat\(8,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    'short wide landscape must reflow 4x4 to 8 cols x 2 rows so animal art is not crushed'
  );
  assert.match(
    shortBlock,
    /\.board-grid\[data-grid="4x5"\][\s\S]*?grid-template-columns:\s*repeat\(10,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    'short wide landscape must reflow 4x5 to 10 cols x 2 rows'
  );
  assert.match(
    shortBlock,
    /\.board-grid\[data-grid="4x6"\][\s\S]*?grid-template-columns:\s*repeat\(8,\s*minmax\(0,\s*1fr\)\)[\s\S]*?grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    'short wide landscape must reflow 4x6 to 8 cols x 3 rows'
  );
  assert.match(shortBlock, /\.win-card\s*\{[^}]*padding:\s*14px\s+18px/, 'short landscape must compact win-card to avoid clipping');
  assert.match(
    css.slice(css.lastIndexOf('.help-close-btn:active')),
    /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*539px\)[\s\S]*?\.help-modal-panel/,
    'short landscape help modal compaction must cascade after base help styles'
  );
});

test('test_memory_engine_validates_grids_and_player_modes', () => {
  const { runtime } = loadMemoryRuntime();
  const { DEFAULT_GRID_ID, GRID_CONFIGS, validateGridId, validatePlayerMode } = runtime.MemoryEngine;

  assert.equal(DEFAULT_GRID_ID, '4x4');

  assert.deepEqual(plain(GRID_CONFIGS['4x4']), {
    id: '4x4',
    label: '4×4',
    cols: 4,
    rows: 4,
    pairs: 8,
    cards: 16,
    basePoints: 20,
    mismatchPenalty: 5,
    threeStarMoves: 14,
    twoStarMoves: 18,
  });
  assert.deepEqual(plain(GRID_CONFIGS['4x5']), {
    id: '4x5',
    label: '4×5',
    cols: 4,
    rows: 5,
    pairs: 10,
    cards: 20,
    basePoints: 25,
    mismatchPenalty: 8,
    threeStarMoves: 17,
    twoStarMoves: 23,
  });
  assert.deepEqual(plain(GRID_CONFIGS['4x6']), {
    id: '4x6',
    label: '4×6',
    cols: 4,
    rows: 6,
    pairs: 12,
    cards: 24,
    basePoints: 30,
    mismatchPenalty: 10,
    threeStarMoves: 20,
    twoStarMoves: 27,
  });

  for (const id of ['4x4', '4x5', '4x6']) {
    const res = validateGridId(id);
    assert.equal(res.valid, true);
    assert.equal(res.gridId, id);
  }
  for (const bad of ['2x3', '3x4', '1x2', '5x4', '', null, undefined, 12]) {
    assert.equal(validateGridId(bad).valid, false, `expected ${String(bad)} to be invalid gridId`);
  }

  for (const mode of ['solo', 'pk']) {
    const res = validatePlayerMode(mode);
    assert.equal(res.valid, true);
    assert.equal(res.playerMode, mode);
  }
  for (const bad of ['2p', 'coop', '', null, undefined, 0]) {
    assert.equal(validatePlayerMode(bad).valid, false, `expected ${String(bad)} to be invalid mode`);
  }
});

test('test_memory_engine_create_deck_produces_exact_pairs_and_shuffles', () => {
  const { runtime } = loadMemoryRuntime();
  const { ANIMAL_IDS, createDeck } = runtime.MemoryEngine;

  assert.equal(ANIMAL_IDS.length, 12);

  for (const pairCount of [8, 10, 12]) {
    const deck = createDeck(pairCount, makeCycleRng([0.13, 0.71, 0.42, 0.89, 0.27]));
    assert.equal(deck.length, pairCount * 2);

    const counts = new Map();
    const uids = new Set();
    for (const card of deck) {
      assert.equal(ANIMAL_IDS.includes(card.animalId), true);
      assert.equal(card.matched, false);
      assert.equal(uids.has(card.uid), false);
      uids.add(card.uid);
      counts.set(card.animalId, (counts.get(card.animalId) || 0) + 1);
    }
    assert.equal(counts.size, pairCount);
    for (const count of counts.values()) {
      assert.equal(count, 2);
    }
  }

  const deckA = createDeck(10, makeCycleRng([0.11, 0.83, 0.37, 0.61]));
  const deckB = createDeck(10, makeCycleRng([0.92, 0.04, 0.55, 0.29]));
  assert.notDeepEqual(
    deckA.map((c) => c.animalId),
    deckB.map((c) => c.animalId),
    'different RNG sequences should shuffle cards differently'
  );

  for (const bad of [0, -1, 13, 2.5, '4', null]) {
    assert.throws(() => createDeck(bad));
  }
});

test('test_memory_engine_flip_card_enforces_rules_and_rejects_invalid_taps', () => {
  const { runtime } = loadMemoryRuntime();
  const { createGameState, flipCard, resolveTurn } = runtime.MemoryEngine;

  let state = createGameState({
    gridId: '4x4',
    playerMode: 'solo',
    bestScore: 90,
    rng: makeCycleRng([0.17, 0.64, 0.31, 0.88]),
  });

  assert.equal(state.gridId, '4x4');
  assert.equal(state.cols, 4);
  assert.equal(state.rows, 4);
  assert.equal(state.cards.length, 16);
  assert.equal(state.totalPairs, 8);
  assert.equal(state.matchedCount, 0);
  assert.equal(state.moves, 0);
  assert.equal(state.score, 0);
  assert.equal(state.combo, 0);
  assert.equal(state.mistakes, 0);
  assert.equal(state.bestScore, 90);
  assert.equal(state.isNewRecord, false);
  assert.equal(state.starRating, null);
  assert.equal(state.playerMode, 'solo');
  assert.equal(state.currentPlayer, 0);
  assert.deepEqual(plain(state.scores), [0, 0]);
  assert.deepEqual(plain(state.pairCounts), [0, 0]);
  assert.deepEqual(plain(state.teamCombos), [0, 0]);
  assert.equal(state.isComplete, false);
  assert.equal(state.winner, null);

  for (const badIdx of [-1, 16, 99, 1.2, NaN, '0', null, undefined]) {
    const res = flipCard(state, badIdx);
    assert.equal(res.accepted, false);
    assert.equal(res.needsResolve, false);
    assert.equal(res.isMatch, null);
  }

  const [mA, mB] = findMatchingPair(state.cards);
  const third = findThirdUnmatchedIndex(state.cards, mA, mB);

  // First flip succeeds
  const f1 = flipCard(state, mA);
  assert.equal(f1.accepted, true);
  assert.equal(f1.needsResolve, false);
  assert.equal(f1.isMatch, null);
  state = f1.state;
  assert.deepEqual(plain(state.flippedIndices), [mA]);

  // Re-flipping the same card is ignored
  const sameTap = flipCard(state, mA);
  assert.equal(sameTap.accepted, false);
  assert.deepEqual(plain(sameTap.state.flippedIndices), [mA]);

  // Second flip triggers resolve needed + detects match
  const f2 = flipCard(state, mB);
  assert.equal(f2.accepted, true);
  assert.equal(f2.needsResolve, true);
  assert.equal(f2.isMatch, true);
  state = f2.state;
  assert.deepEqual(plain(state.flippedIndices), [mA, mB]);

  // Third flip while two cards are flipped is ignored
  const f3 = flipCard(state, third);
  assert.equal(f3.accepted, false);
  assert.deepEqual(plain(f3.state.flippedIndices), [mA, mB]);

  // Resolve match, then tapping matched card is ignored
  state = resolveTurn(state).state;
  assert.equal(state.cards[mA].matched, true);
  assert.equal(state.cards[mB].matched, true);
  assert.equal(flipCard(state, mA).accepted, false);
  assert.equal(flipCard(state, mB).accepted, false);
});

test('test_memory_engine_resolve_turn_handles_solo_and_pk_scoring_turns_and_winners', () => {
  const { runtime } = loadMemoryRuntime();
  const { createGameState, flipCard, resolveTurn } = runtime.MemoryEngine;

  // 1) Solo scoring, combo, penalty floor, star ratings, and completion-only bestScore update
  let solo = createGameState({
    gridId: '4x4',
    playerMode: 'solo',
    bestScore: 50,
    rng: makeCycleRng([0.23, 0.77, 0.41, 0.91]),
  });

  // Safe no-op when fewer than 2 flipped
  assert.equal(resolveTurn(solo).resolved, false);

  // Mismatch at score 0 clamps at 0
  const [mis0A, mis0B] = findMismatchPair(solo.cards);
  solo = flipCard(solo, mis0A).state;
  solo = flipCard(solo, mis0B).state;
  const mis0Res = resolveTurn(solo);
  assert.equal(mis0Res.resolved, true);
  assert.equal(mis0Res.isMatch, false);
  assert.equal(mis0Res.pointsDelta, -5);
  solo = mis0Res.state;
  assert.equal(solo.score, 0, 'solo score must clamp at 0 on early mismatch');
  assert.equal(solo.combo, 0);
  assert.equal(solo.mistakes, 1);

  // Two consecutive matches -> +20 then +30 (total 50)
  const [m1A, m1B] = findMatchingPair(solo.cards);
  solo = flipCard(solo, m1A).state;
  solo = flipCard(solo, m1B).state;
  const m1Res = resolveTurn(solo);
  assert.equal(m1Res.pointsDelta, 20);
  solo = m1Res.state;
  assert.equal(solo.score, 20);
  assert.equal(solo.combo, 1);

  const [m2A, m2B] = findMatchingPair(solo.cards);
  solo = flipCard(solo, m2A).state;
  solo = flipCard(solo, m2B).state;
  const m2Res = resolveTurn(solo);
  assert.equal(m2Res.pointsDelta, 30);
  solo = m2Res.state;
  assert.equal(solo.score, 50);
  assert.equal(solo.combo, 2);

  // Third match raises score to 90 > bestScore 50, but mid-game bestScore MUST NOT update yet!
  const [m3A, m3B] = findMatchingPair(solo.cards);
  solo = flipCard(solo, m3A).state;
  solo = flipCard(solo, m3B).state;
  solo = resolveTurn(solo).state;
  assert.equal(solo.score, 90);
  assert.equal(solo.bestScore, 50, 'bestScore must not update mid-board before completion');
  assert.equal(solo.isNewRecord, false);

  // Mismatch drops score by 5 -> 85 and resets combo to 0
  const [mis1A, mis1B] = findMismatchPair(solo.cards);
  solo = flipCard(solo, mis1A).state;
  solo = flipCard(solo, mis1B).state;
  solo = resolveTurn(solo).state;
  assert.equal(solo.score, 85);
  assert.equal(solo.combo, 0);
  assert.equal(solo.mistakes, 2);

  // Complete remaining 5 pairs -> moves = 10 <= 14 -> 3 stars, bestScore updates only at isComplete
  while (!solo.isComplete) {
    const [a, b] = findMatchingPair(solo.cards);
    solo = flipCard(solo, a).state;
    solo = flipCard(solo, b).state;
    solo = resolveTurn(solo).state;
  }
  assert.equal(solo.matchedCount, 8);
  assert.equal(solo.moves, 10);
  assert.equal(solo.isComplete, true);
  assert.equal(solo.starRating, 3);
  assert.equal(solo.score, 285);
  assert.equal(solo.bestScore, 285);
  assert.equal(solo.isNewRecord, true);
  assert.equal(solo.winner, null);
  assert.equal(flipCard(solo, 0).accepted, false, 'completed game rejects flips');

  // Verify 2-star (15..18 moves) and 1-star (>= 19 moves) thresholds on 4x4, plus mid-peak (> bestScore) then drop below bestScore
  let twoStar = createGameState({ gridId: '4x4', playerMode: 'solo', bestScore: 500, rng: makeCycleRng([0.1, 0.6, 0.3]) });
  for (let i = 0; i < 8; i += 1) {
    const [x, y] = findMismatchPair(twoStar.cards);
    twoStar = resolveTurn(flipCard(flipCard(twoStar, x).state, y).state).state;
  }
  while (!twoStar.isComplete) {
    const [a, b] = findMatchingPair(twoStar.cards);
    twoStar = resolveTurn(flipCard(flipCard(twoStar, a).state, b).state).state;
  }
  assert.equal(twoStar.moves, 16);
  assert.equal(twoStar.starRating, 2);
  assert.equal(twoStar.isNewRecord, false);
  assert.equal(twoStar.bestScore, 500);

  let oneStar = createGameState({ gridId: '4x4', playerMode: 'solo', bestScore: 260, rng: makeCycleRng([0.2, 0.7, 0.5]) });
  for (let i = 0; i < 6; i += 1) {
    const [a, b] = findMatchingPair(oneStar.cards);
    oneStar = resolveTurn(flipCard(flipCard(oneStar, a).state, b).state).state;
  }
  assert.equal(oneStar.score, 270);
  assert.equal(oneStar.bestScore, 260, 'mid-board peak above 260 must not persist early');
  for (let i = 0; i < 14; i += 1) {
    const [x, y] = findMismatchPair(oneStar.cards);
    oneStar = resolveTurn(flipCard(flipCard(oneStar, x).state, y).state).state;
  }
  while (!oneStar.isComplete) {
    const [a, b] = findMatchingPair(oneStar.cards);
    oneStar = resolveTurn(flipCard(flipCard(oneStar, a).state, b).state).state;
  }
  assert.equal(oneStar.moves, 22);
  assert.equal(oneStar.score, 250);
  assert.equal(oneStar.starRating, 1);
  assert.equal(oneStar.isNewRecord, false);
  assert.equal(oneStar.bestScore, 260);

  // 2) PK mode: team with FEWER pairs but higher combo / fewer penalties wins by points!
  let pk = createGameState({
    gridId: '4x4',
    playerMode: 'pk',
    bestScore: 50,
    rng: makeCycleRng([0.35, 0.12, 0.87, 0.49]),
  });
  // Team 0 matches 5 pairs individually with mismatches in between -> 5*20 = 100, minus 5 mismatches -> 75 pts (5 pairs)
  for (let i = 0; i < 5; i += 1) {
    const [a, b] = findMatchingPair(pk.cards);
    pk = resolveTurn(flipCard(flipCard(pk, a).state, b).state).state; // Team 0 matches (+20)
    if (i < 4) {
      const [mA, mB] = findMismatchPair(pk.cards);
      pk = resolveTurn(flipCard(flipCard(pk, mA).state, mB).state).state; // Team 0 misses (-5) -> Team 1
      const [mC, mD] = findMismatchPair(pk.cards);
      pk = resolveTurn(flipCard(flipCard(pk, mC).state, mD).state).state; // Team 1 misses (0) -> Team 0
    }
  }
  // One more mismatch by Team 0 to pass turn to Team 1 (Team 0 now at 5 pairs, 75 pts)
  const [passA, passB] = findMismatchPair(pk.cards);
  pk = resolveTurn(flipCard(flipCard(pk, passA).state, passB).state).state;
  assert.equal(pk.currentPlayer, 1);
  assert.equal(pk.pairCounts[0], 5);
  assert.equal(pk.scores[0], 75);

  // Team 1 sweeps remaining 3 pairs in a row -> +20 +30 +40 = 90 pts (3 pairs) -> Team 1 wins 90 > 75!
  while (!pk.isComplete) {
    const [a, b] = findMatchingPair(pk.cards);
    pk = resolveTurn(flipCard(flipCard(pk, a).state, b).state).state;
  }
  assert.equal(pk.isComplete, true);
  assert.deepEqual(plain(pk.pairCounts), [5, 3]);
  assert.deepEqual(plain(pk.scores), [75, 90]);
  assert.equal(pk.winner, 1, 'PK winner must be decided by total points rather than pair count');
  assert.equal(pk.bestScore, 50, 'PK mode must not mutate solo bestScore');
});

test('test_memory_engine_safe_storage_handles_corruption_and_valid_persistence', () => {
  const { runtime } = loadMemoryRuntime();
  const { STORAGE_KEY, safeLoadConfig, safeSaveConfig } = runtime.MemoryEngine;

  assert.equal(STORAGE_KEY, 'memory_match_config_v1');

  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  // Missing -> defaults
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'solo',
    soundEnabled: true,
    bestScore: 0,
  });

  // Corrupt JSON -> defaults
  storage.setItem(STORAGE_KEY, '{not-valid-json');
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'solo',
    soundEnabled: true,
    bestScore: 0,
  });

  // Legacy 2x3 / 3x4 grids migrate cleanly to 4x4 while preserving mode/sound
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ gridId: '2x3', playerMode: 'pk', soundEnabled: false })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'pk',
    soundEnabled: false,
    bestScore: 0,
  });
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ gridId: '3x4', playerMode: 'solo', soundEnabled: true, bestScore: 160 })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'solo',
    soundEnabled: true,
    bestScore: 160,
  });

  // Invalid values inside JSON -> field-level fallbacks
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ gridId: '9x9', playerMode: 'cpu', soundEnabled: false, bestScore: -10 })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'solo',
    soundEnabled: false,
    bestScore: 0,
  });

  // Save valid payload -> reloads intact
  assert.equal(
    safeSaveConfig(storage, STORAGE_KEY, {
      gridId: '4x6',
      playerMode: 'pk',
      soundEnabled: false,
      bestScore: 320,
    }),
    true
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    gridId: '4x6',
    playerMode: 'pk',
    soundEnabled: false,
    bestScore: 320,
  });

  // Broken storage throws safely on save
  const brokenStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
  assert.equal(safeSaveConfig(brokenStorage, STORAGE_KEY, { gridId: '4x4' }), false);
  assert.deepEqual(plain(safeLoadConfig(brokenStorage, STORAGE_KEY)), {
    gridId: '4x4',
    playerMode: 'solo',
    soundEnabled: true,
    bestScore: 0,
  });
});

test('test_memory_art_renders_12_distinct_animals_and_card_back_svgs', () => {
  const { runtime } = loadMemoryRuntime();
  const { ANIMALS, ANIMAL_BY_ID, renderAnimalSvg, renderCardBackSvg, renderCardHtml } = runtime.MemoryArt;

  const expectedIds = ['cat', 'dog', 'bunny', 'bear', 'frog', 'duck', 'pig', 'dino', 'panda', 'fox', 'lion', 'owl'];
  assert.equal(ANIMALS.length, 12);

  const seenSvgs = new Set();
  const seenColors = new Set();

  for (const id of expectedIds) {
    const meta = ANIMAL_BY_ID[id];
    assert.ok(meta, `missing animal metadata for ${id}`);
    assert.ok(typeof meta.name === 'string' && meta.name.length >= 2, `missing Chinese caption for ${id}`);
    assert.ok(typeof meta.bgColor === 'string' && meta.bgColor.startsWith('#'), `missing bgColor for ${id}`);
    assert.equal(seenColors.has(meta.bgColor), false, `duplicate bgColor for ${id}`);
    seenColors.add(meta.bgColor);

    const svg = renderAnimalSvg(id);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `invalid SVG for ${id}`);
    assert.ok(/<(path|circle|ellipse|polygon|rect)\b/i.test(svg), `empty SVG artwork for ${id}`);
    assert.equal(seenSvgs.has(svg), false, `duplicate SVG artwork for ${id}`);
    seenSvgs.add(svg);
  }

  assert.throws(() => renderAnimalSvg('unicorn'));

  const backSvg = renderCardBackSvg();
  assert.ok(backSvg.includes('<svg') && backSvg.includes('</svg>'));
  assert.ok(/<(path|circle|polygon|rect)\b/i.test(backSvg));

  const cardHtml = renderCardHtml({ uid: 'cat-0', animalId: 'cat', matched: false }, 2);
  assert.ok(cardHtml.includes('data-index="2"'));
  assert.ok(cardHtml.includes('data-animal="cat"'));
  assert.ok(cardHtml.includes('小猫'));
  assert.ok(cardHtml.includes('<svg'));
});

test('test_memory_app_controller_locks_during_timers_cancels_on_restart_and_persists_settings', () => {
  const { runtime } = loadMemoryRuntime();
  const { MemoryEngine, MemoryArt, MemoryApp } = runtime;

  assert.equal(MemoryApp.MISMATCH_DELAY_MS, 850);

  const store = new Map();
  store.set(MemoryEngine.STORAGE_KEY, JSON.stringify({ gridId: '4x4', playerMode: 'solo', soundEnabled: true, bestScore: 30 }));
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const timers = [];
  const cues = [];
  let latestVm = null;

  const controller = MemoryApp.createAppController({
    engineApi: MemoryEngine,
    artApi: MemoryArt,
    storage,
    storageKey: MemoryEngine.STORAGE_KEY,
    audioCue: {
      playFlip: (enabled) => cues.push({ type: 'flip', enabled }),
      playMatch: (enabled) => cues.push({ type: 'match', enabled }),
      playMismatch: (enabled) => cues.push({ type: 'mismatch', enabled }),
      playWin: (enabled) => cues.push({ type: 'win', enabled }),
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
    rng: makeCycleRng([0.14, 0.79, 0.43, 0.62, 0.25]),
    onRender: (vm) => {
      latestVm = vm;
    },
  });

  controller.init();
  assert.equal(latestVm.game.gridId, '4x4');
  assert.equal(latestVm.game.playerMode, 'solo');
  assert.equal(latestVm.game.bestScore, 30);
  assert.equal(latestVm.isResolving, false);
  assert.equal(latestVm.soundEnabled, true);
  const initialRound = latestVm.roundNumber;

  // 1) Mismatch flow + rapid double-tap locking
  const [misA, misB] = findMismatchPair(latestVm.game.cards);
  const thirdIdx = findThirdUnmatchedIndex(latestVm.game.cards, misA, misB);

  assert.equal(controller.handleCardTap(misA), true);
  assert.equal(latestVm.isResolving, false);
  assert.equal(controller.handleCardTap(misA), false, 're-tapping flipped card must be blocked');

  assert.equal(controller.handleCardTap(misB), true);
  assert.equal(latestVm.isResolving, true);
  assert.equal(latestVm.feedback.type, 'mismatch');
  assert.equal(
    controller.handleCardTap(thirdIdx),
    false,
    'rapid 3rd tap during mismatch reveal must be locked'
  );

  const mismatchTimer = timers.find((t) => !t.cancelled && t.ms === MemoryApp.MISMATCH_DELAY_MS);
  assert.ok(mismatchTimer, 'expected mismatch timer to be scheduled');
  mismatchTimer.fn();
  assert.equal(latestVm.isResolving, false);
  assert.equal(latestVm.feedback, null);
  assert.equal(latestVm.game.moves, 1);
  assert.deepEqual(plain(latestVm.game.flippedIndices), []);

  // 2) Match flow: even when score (20+30=50) exceeds stored bestScore (30) mid-board, bestScore in storage stays 30 until completion!
  for (let i = 0; i < 2; i += 1) {
    const [matA, matB] = findMatchingPair(latestVm.game.cards);
    assert.equal(controller.handleCardTap(matA), true);
    assert.equal(controller.handleCardTap(matB), true);
    timers[timers.length - 1].fn();
  }
  assert.equal(latestVm.game.score, 50);
  assert.equal(JSON.parse(store.get(MemoryEngine.STORAGE_KEY)).bestScore, 30, 'mid-board match must not overwrite stored bestScore');

  // 3) Restart cancels pending mismatch timer & leaves stored bestScore untouched
  const [misC, misD] = findMismatchPair(latestVm.game.cards);
  controller.handleCardTap(misC);
  controller.handleCardTap(misD);
  const pendingBeforeRestart = timers[timers.length - 1];
  assert.equal(pendingBeforeRestart.cancelled, false);
  assert.equal(latestVm.isResolving, true);

  controller.restart();
  assert.equal(pendingBeforeRestart.cancelled, true, 'restart must cancel active timer');
  assert.equal(latestVm.isResolving, false);
  assert.equal(latestVm.game.moves, 0);
  assert.equal(latestVm.game.score, 0);
  assert.equal(latestVm.game.matchedCount, 0);
  assert.equal(latestVm.roundNumber > initialRound, true);

  // 4) Finish solo 4x4 cleanly -> bestScore updates and persists on completion!
  while (!latestVm.game.isComplete) {
    const [a, b] = findMatchingPair(latestVm.game.cards);
    assert.equal(controller.handleCardTap(a), true);
    assert.equal(controller.handleCardTap(b), true);
    timers[timers.length - 1].fn();
  }
  const soloRecord = latestVm.game.score;
  assert.ok(soloRecord > 30);
  assert.equal(latestVm.game.bestScore, soloRecord);
  assert.equal(JSON.parse(store.get(MemoryEngine.STORAGE_KEY)).bestScore, soloRecord);

  // 5) Change grid to 4x5, toggle sound & PK mode -> completes PK without overwriting solo bestScore
  assert.equal(controller.changeGrid('4x5'), true);
  assert.equal(latestVm.game.gridId, '4x5');
  assert.equal(latestVm.game.cards.length, 20);

  assert.equal(controller.changePlayerMode('pk'), true);
  assert.equal(latestVm.game.playerMode, 'pk');

  controller.toggleSound();
  assert.equal(latestVm.soundEnabled, false);

  const persisted = JSON.parse(store.get(MemoryEngine.STORAGE_KEY));
  assert.deepEqual(persisted, {
    gridId: '4x5',
    playerMode: 'pk',
    soundEnabled: false,
    bestScore: soloRecord,
  });

  // Complete entire PK board -> Team 1 wins after Team 0 mismatches first
  const [pkMisA, pkMisB] = findMismatchPair(latestVm.game.cards);
  assert.equal(latestVm.game.currentPlayer, 0);
  controller.handleCardTap(pkMisA);
  controller.handleCardTap(pkMisB);
  timers[timers.length - 1].fn();
  assert.equal(latestVm.game.currentPlayer, 1, 'PK mismatch switches turn to player 1');

  while (!latestVm.game.isComplete) {
    const [a, b] = findMatchingPair(latestVm.game.cards);
    assert.equal(controller.handleCardTap(a), true);
    assert.equal(controller.handleCardTap(b), true);
    timers[timers.length - 1].fn();
  }
  assert.equal(latestVm.game.isComplete, true);
  assert.equal(latestVm.game.winner, 1);
  assert.equal(JSON.parse(store.get(MemoryEngine.STORAGE_KEY)).bestScore, soloRecord);
  assert.ok(cues.some((c) => c.type === 'win' && c.enabled === false));
});

test('test_memory_audio_cue_handles_muted_and_missing_or_throwing_audiocontext', () => {
  const { runtime } = loadMemoryRuntime();
  const { createAudioCue } = runtime.MemoryApp;

  let created = 0;
  const fakeOscs = [];
  const cue = createAudioCue(() => {
    created += 1;
    return {
      state: 'running',
      currentTime: 0,
      destination: {},
      createOscillator: () => {
        const osc = {
          type: 'sine',
          frequency: {
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => {},
          start: () => {},
          stop: () => {},
        };
        fakeOscs.push(osc);
        return osc;
      },
      createGain: () => ({
        gain: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      }),
    };
  });

  // Muted calls should not touch AudioContext
  cue.playFlip(false);
  cue.playMatch(false);
  cue.playMismatch(false);
  cue.playWin(false);
  assert.equal(created, 0);

  // Enabled calls should schedule oscillators cleanly
  cue.playFlip(true);
  cue.playMatch(true);
  cue.playMismatch(true);
  cue.playWin(true);
  assert.equal(created, 1);
  assert.equal(fakeOscs.length >= 6, true);

  // Throwing factory must never throw out of cue methods
  const brokenCue = createAudioCue(() => {
    throw new Error('AudioContext blocked');
  });
  assert.doesNotThrow(() => {
    brokenCue.playFlip(true);
    brokenCue.playMatch(true);
    brokenCue.playMismatch(true);
    brokenCue.playWin(true);
  });
});

test('test_memory_browser_mount_toggles_is_flipped_and_is_matched_on_card_clicks', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');

  function makeNode(id = '', attrsObj = {}) {
    const classes = new Set();
    const attrs = new Map(Object.entries(attrsObj));
    const listeners = new Map();
    const styles = new Map();
    const node = {
      id,
      textContent: '',
      _innerHTML: '',
      children: [],
      disabled: false,
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, force) => {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
            return classes.has(c);
          }
          if (force) classes.add(c);
          else classes.delete(c);
          return force;
        },
        contains: (c) => classes.has(c),
      },
      style: {
        setProperty: (k, v) => styles.set(k, String(v)),
        getPropertyValue: (k) => styles.get(k) || '',
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      closest: (selector) => {
        if (selector.includes('.memory-card') && classes.has('memory-card')) return node;
        if (selector.includes('[data-grid]') && attrs.has('data-grid')) return node;
        if (selector.includes('[data-mode]') && attrs.has('data-mode')) return node;
        return null;
      },
      querySelectorAll: () => [],
      dispatchClick: (targetNode) => {
        for (const fn of listeners.get('click') || []) {
          fn({ target: targetNode || node });
        }
      },
    };
    return node;
  }

  const cardNodes = [];
  const cardBoardNode = makeNode('card-board');
  Object.defineProperty(cardBoardNode, 'innerHTML', {
    get: () => cardBoardNode._innerHTML,
    set: (val) => {
      cardBoardNode._innerHTML = val;
      cardNodes.length = 0;
      const matches = [...val.matchAll(/<button[^>]*class="memory-card"[^>]*data-index="(\d+)"[^>]*data-animal="([^"]+)"/g)];
      for (const m of matches) {
        const cardNode = makeNode('', { 'data-index': m[1], 'data-animal': m[2] });
        cardNode.classList.add('memory-card');
        cardNodes.push(cardNode);
      }
      cardBoardNode.children = cardNodes;
    },
  });
  cardBoardNode.querySelectorAll = (sel) => (sel === '.memory-card' ? cardNodes : []);

  const gridBtns = ['4x4', '4x5', '4x6'].map((g) => makeNode('', { 'data-grid': g }));
  const modeBtns = ['solo', 'pk'].map((m) => makeNode('', { 'data-mode': m }));
  const gridPills = makeNode('grid-pills');
  gridPills.querySelectorAll = () => gridBtns;
  const modePills = makeNode('mode-pills');
  modePills.querySelectorAll = () => modeBtns;

  const domMap = new Map([
    ['app', makeNode('app')],
    ['status-dot', makeNode('status-dot')],
    ['status-text', makeNode('status-text')],
    ['btn-sound', makeNode('btn-sound')],
    ['btn-restart', makeNode('btn-restart')],
    ['grid-pills', gridPills],
    ['mode-pills', modePills],
    ['solo-banner', makeNode('solo-banner')],
    ['hud-message', makeNode('hud-message')],
    ['solo-pairs-chip', makeNode('solo-pairs-chip')],
    ['pk-scoreboard', makeNode('pk-scoreboard')],
    ['team-red', makeNode('team-red')],
    ['team-blue', makeNode('team-blue')],
    ['score-red', makeNode('score-red')],
    ['score-blue', makeNode('score-blue')],
    ['card-board', cardBoardNode],
    ['win-overlay', makeNode('win-overlay')],
    ['win-stars', makeNode('win-stars')],
    ['win-title', makeNode('win-title')],
    ['win-subtitle', makeNode('win-subtitle')],
    ['btn-play-again', makeNode('btn-play-again')],
  ]);

  const timers = [];
  const store = new Map();
  const context = {
    globalThis: null,
    Math,
    JSON,
    Number,
    Array,
    Object,
    String,
    Boolean,
    Error,
    RangeError,
    Set,
    Map,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    },
    navigator: { vibrate: () => {} },
    document: {
      getElementById: (id) => domMap.get(id) || null,
    },
    setTimeout: (fn, ms) => {
      const id = timers.length + 1;
      timers.push({ id, fn, ms, cancelled: false });
      return id;
    },
    clearTimeout: (id) => {
      const t = timers.find((item) => item.id === id);
      if (t) t.cancelled = true;
    },
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'memory-engine'), context);
  vm.runInContext(extractScriptById(html, 'memory-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);

  assert.equal(cardNodes.length, 16);
  // Check rendered markup includes .card-scene wrapper
  assert.ok(cardBoardNode.innerHTML.includes('class="card-scene"'), 'rendered card must include .card-scene wrapper');

  // Tap first card (simulate tap bubbling from inner SVG/span child!)
  const firstAnimal = cardNodes[0].getAttribute('data-animal');
  const innerChildTarget = { closest: (sel) => cardNodes[0].closest(sel) };
  cardBoardNode.dispatchClick(innerChildTarget);

  assert.equal(cardNodes[0].classList.contains('is-flipped'), true, 'tapped card must gain .is-flipped');
  assert.equal(cardNodes[0].getAttribute('aria-pressed'), 'true');

  // Tap a matching card
  const matchIdx = cardNodes.findIndex((n, i) => i > 0 && n.getAttribute('data-animal') === firstAnimal);
  assert.ok(matchIdx > 0);
  cardBoardNode.dispatchClick(cardNodes[matchIdx]);
  assert.equal(cardNodes[matchIdx].classList.contains('is-flipped'), true, 'second tapped card must gain .is-flipped');

  // Resolve match timer -> both stay revealed via .is-matched
  const activeTimer = timers.find((t) => !t.cancelled);
  assert.ok(activeTimer);
  activeTimer.fn();
  assert.equal(cardNodes[0].classList.contains('is-matched'), true);
  assert.equal(cardNodes[matchIdx].classList.contains('is-matched'), true);
  assert.equal(cardNodes[0].disabled, true);
});

test('test_memory_match_help_modal_markup_and_dom_toggle', () => {
  const html = fs.readFileSync(MEMORY_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'memory-match must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'memory-match must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'memory-match must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.match(
    html,
    /#status-text\s*\{[^}]*min-width:\s*0[^}]*overflow:\s*hidden[^}]*text-overflow:\s*ellipsis/,
    'memory-match #status-text child inside inline-flex pill must handle ellipsis cleanly'
  );
  assert.match(
    html,
    /@media\s*\(max-width:\s*400px\)\s*\{[\s\S]*?\.home-link,\s*\.icon-btn\s*\{[\s\S]*?width:\s*3[456]px/,
    'memory-match must compact topbar buttons on narrow <=400px phones so PK status fits'
  );
  assert.ok(html.includes('配对成功得分并继续连翻，翻错则换另一队'), 'memory-match help copy must explain PK turn rule');

  // Verify mount works safely with minimal mock document (no document.addEventListener) and toggles modal
  const domMap = new Map();
  for (const m of html.matchAll(/id="([^"]+)"/g)) {
    const id = m[1];
    const classes = new Set();
    const listeners = new Map();
    const styles = new Map();
    const node = {
      id,
      _innerHTML: '',
      children: [],
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, force) => {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) classes.add(c);
          else classes.delete(c);
        },
        contains: (c) => classes.has(c),
      },
      style: { setProperty: (k, v) => styles.set(k, v) },
      setAttribute: () => {},
      getAttribute: () => null,
      querySelectorAll: () => [],
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatchClick: () => {
        for (const fn of listeners.get('click') || []) fn({ target: node });
      },
    };
    domMap.set(id, node);
  }
  const context = {
    globalThis: null, Math, JSON, Number, Array, Object, String, Boolean, Error, RangeError, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { vibrate: () => {} },
    document: { getElementById: (id) => domMap.get(id) || null },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'memory-engine'), context);
  vm.runInContext(extractScriptById(html, 'memory-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);

  const modal = domMap.get('modal-help');
  assert.equal(modal.classList.contains('is-open'), false);
  domMap.get('btn-help').dispatchClick();
  assert.equal(modal.classList.contains('is-open'), true);
  domMap.get('btn-help-close').dispatchClick();
  assert.equal(modal.classList.contains('is-open'), false);
});
