import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const GAME_INDEX = path.join(ROOT_DIR, 'listen-qa', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in listen-qa/index.html`);
  }
  return match[1];
}

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

function makeCycleRng(seq) {
  let idx = 0;
  return () => {
    const val = seq[idx % seq.length];
    idx += 1;
    return val;
  };
}

function loadListenRuntime() {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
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
  vm.runInContext(extractScriptById(html, 'listen-engine'), context);
  vm.runInContext(extractScriptById(html, 'listen-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

test('test_listen_qa_page_is_standalone_single_file_with_required_ui_shell', () => {
  assert.ok(fs.existsSync(GAME_INDEX), 'good-idea/listen-qa/index.html must exist');
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'listen-qa/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'listen-qa/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'listen-qa/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'must declare mobile viewport-fit=cover');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'must include relative back link to ../');
  assert.ok(html.includes('<title>听句答一答 · Good Idea</title>'), 'must declare expected title');
  assert.ok(html.includes('100dvh'), 'must fit 100dvh viewport');
  assert.ok(html.includes('touch-action: manipulation'), 'must declare touch-action: manipulation');
  assert.ok(html.includes('prefers-reduced-motion'), 'must support prefers-reduced-motion');
  assert.ok(html.includes('id="btn-sound"'), 'must include #btn-sound');
  assert.ok(html.includes('id="btn-next"'), 'must include #btn-next');
  assert.ok(html.includes('listen_qa_config_v1'), 'must use independent storage key');
  assert.ok(html.includes('小明的妈妈带着小明出去玩了'), 'must include user example story');
});

test('test_listen_qa_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'listen-qa/index.html must contain inline style block');
  const css = styleMatch[1];

  const shortMedia = '@media (max-height: 670px)';
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(shortMedia), 'listen-qa must keep short-height breakpoint');
  assert.ok(css.includes(splitMedia), 'listen-qa must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'listen-qa must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(
    css.indexOf(splitMedia) > css.indexOf(shortMedia) && css.indexOf(ipadMedia) > css.indexOf(splitMedia),
    'tablet and iPad landscape rules must cascade after short-height rule'
  );

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*620px/, 'tablet portrait/split must widen .app-shell to 620px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*900px/, 'iPad landscape must widen .app-shell to 900px');
  assert.match(afterIpad, /\.ear-hero[\s\S]*?170px/, 'iPad landscape must raise .ear-hero cap to 170px');
  assert.match(afterIpad, /\.sentence-bubble[\s\S]*?max-width:\s*720px/, 'iPad landscape must center .sentence-bubble within 720px');
  assert.match(afterIpad, /\.primary-cta[\s\S]*?max-width:\s*520px/, 'iPad landscape must cap .primary-cta width at 520px');
  assert.match(afterIpad, /\.option-icon-wrap[\s\S]*?112px/, 'iPad landscape must raise option icon cap to 112px');

  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  assert.ok(css.includes(phoneLandscapeMedia), 'listen-qa must compact quiz cards for ultra-short phone landscape (844x390)');
  assert.ok(css.indexOf(phoneLandscapeMedia) > css.indexOf(shortMedia), 'phone landscape rule must override max-height: 670px');
});

test('test_listen_qa_help_modal_markup_and_dom_toggle', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'listen-qa must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'listen-qa must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'listen-qa must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible dialog');
  assert.match(html, /\.help-modal-panel[\s\S]*?overflow-y:\s*auto/, 'help modal panel must scroll on short viewports');
  assert.ok(html.includes('每句共 3–4 题'), 'listen-qa help copy must accurately match 3/3/4 story bank counts');
});

test('test_listen_engine_validates_tiers_and_story_bank_integrity', () => {
  const { runtime } = loadListenRuntime();
  const { TIERS, STORY_BANK, validateTier, getStoriesByTier } = runtime.ListenEngine;

  assert.deepEqual(plain(TIERS), ['easy', 'medium', 'hard']);
  for (const tier of TIERS) {
    assert.deepEqual(plain(validateTier(tier)), { valid: true, tier });
    const stories = getStoriesByTier(tier);
    assert.ok(stories.length >= 6, `tier ${tier} must provide at least 6 stories`);

    for (const story of stories) {
      assert.ok(typeof story.id === 'string' && story.id.length > 0);
      assert.ok(typeof story.sentence === 'string' && story.sentence.length >= 6);
      assert.ok(Array.isArray(story.questions) && story.questions.length >= 3, `story ${story.id} must have >= 3 questions`);

      for (const q of story.questions) {
        assert.ok(typeof q.prompt === 'string' && q.prompt.length >= 4);
        assert.ok(Array.isArray(q.options) && q.options.length === 3, `question ${q.prompt} must have 3 options`);
        const ids = q.options.map((o) => o.id);
        assert.equal(new Set(ids).size, 3, `question ${q.prompt} options must be unique`);
        assert.ok(ids.includes(q.answerId), `question ${q.prompt} answerId must be in options`);
        for (const opt of q.options) {
          assert.ok(typeof opt.label === 'string' && opt.label.length >= 1);
          assert.ok(typeof opt.icon === 'string' && opt.icon.length >= 1);
        }
      }
    }
  }

  for (const bad of ['expert', '', null, undefined, 1]) {
    assert.equal(validateTier(bad).valid, false);
  }
  assert.ok(STORY_BANK.some((s) => s.tier === 'easy' && s.sentence.includes('小明的妈妈带着小明出去玩了')));
});

test('test_listen_engine_round_lifecycle_flip_peek_wrong_retry_and_summary', () => {
  const { runtime } = loadListenRuntime();
  const {
    createGameState,
    flipToQuestions,
    peekSentence,
    answerQuestion,
    nextStory,
    changeTier,
  } = runtime.ListenEngine;

  let state = createGameState(
    { tier: 'easy', stars: 2, completedCount: 1 },
    makeCycleRng([0.0, 0.4, 0.8, 0.2])
  );
  assert.equal(state.phase, 'listen');
  assert.equal(state.tier, 'easy');
  assert.equal(state.questionIndex, 0);
  assert.equal(state.stars, 2);
  assert.equal(state.completedCount, 1);
  assert.equal(state.story.questions.length >= 3, true);
  assert.equal(state.currentOptions.length, 3);

  // Answering before flipping to question page is rejected
  const premature = answerQuestion(state, state.story.questions[0].answerId);
  assert.equal(premature.accepted, false);
  assert.equal(premature.state.phase, 'listen');

  // Flip to question page
  state = flipToQuestions(state);
  assert.equal(state.phase, 'quiz');
  assert.equal(state.questionIndex, 0);

  // Peek back to sentence and flip forward again without resetting progress
  const q0 = state.story.questions[0];
  const wrongOpt = state.currentOptions.find((o) => o.id !== q0.answerId);
  const wrongRes = answerQuestion(state, wrongOpt.id);
  assert.equal(wrongRes.accepted, true);
  assert.equal(wrongRes.isCorrect, false);
  state = wrongRes.state;
  assert.equal(state.phase, 'quiz');
  assert.equal(state.questionIndex, 0);
  assert.deepEqual(plain(state.wrongOptionIds), [wrongOpt.id]);
  assert.equal(state.hadMistakeThisStory, true);

  // Duplicate wrong answer is ignored
  const dupWrong = answerQuestion(state, wrongOpt.id);
  assert.equal(dupWrong.accepted, false);

  // Peek back to listen & return to quiz preserves questionIndex and wrongOptionIds
  state = peekSentence(state);
  assert.equal(state.phase, 'listen');
  state = flipToQuestions(state);
  assert.equal(state.phase, 'quiz');
  assert.equal(state.questionIndex, 0);
  assert.deepEqual(plain(state.wrongOptionIds), [wrongOpt.id]);

  // Answer all questions correctly through summary
  const totalQ = state.story.questions.length;
  for (let i = 0; i < totalQ; i += 1) {
    const activeQ = state.story.questions[state.questionIndex];
    const okRes = answerQuestion(state, activeQ.answerId, makeCycleRng([0.5, 0.2, 0.9]));
    assert.equal(okRes.accepted, true);
    assert.equal(okRes.isCorrect, true);
    state = okRes.state;
    if (i < totalQ - 1) {
      assert.equal(state.phase, 'quiz');
      assert.equal(state.questionIndex, i + 1);
      assert.deepEqual(plain(state.wrongOptionIds), []);
    } else {
      assert.equal(state.phase, 'summary');
      assert.equal(state.completedCount, 2);
      assert.equal(state.stars, 3);
    }
  }

  // Advance to next story avoids repeating the exact previous story id when alternatives exist
  const prevId = state.story.id;
  const nextState = nextStory(state, makeCycleRng([0.0, 0.6, 0.3]));
  assert.equal(nextState.phase, 'listen');
  assert.equal(nextState.questionIndex, 0);
  assert.notEqual(nextState.story.id, prevId);

  // Change tier resets to fresh listen card in new tier and preserves stars
  const hardState = changeTier(nextState, 'hard', makeCycleRng([0.1, 0.5, 0.9]));
  assert.equal(hardState.tier, 'hard');
  assert.equal(hardState.phase, 'listen');
  assert.equal(hardState.stars, 3);
});

test('test_listen_engine_safe_storage_handles_corruption_and_valid_persistence', () => {
  const { runtime } = loadListenRuntime();
  const { STORAGE_KEY, safeLoadConfig, safeSaveConfig } = runtime.ListenEngine;

  assert.equal(STORAGE_KEY, 'listen_qa_config_v1');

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

  storage.setItem(STORAGE_KEY, '{broken');
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ tier: 'invalid', soundEnabled: false, stars: -5 })
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: false,
    stars: 0,
  });

  assert.equal(
    safeSaveConfig(storage, STORAGE_KEY, {
      tier: 'medium',
      soundEnabled: false,
      stars: 12,
    }),
    true
  );
  assert.deepEqual(plain(safeLoadConfig(storage, STORAGE_KEY)), {
    tier: 'medium',
    soundEnabled: false,
    stars: 12,
  });

  const brokenStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
  };
  assert.equal(safeSaveConfig(brokenStorage, STORAGE_KEY, { tier: 'hard' }), false);
  assert.deepEqual(plain(safeLoadConfig(brokenStorage, STORAGE_KEY)), {
    tier: 'easy',
    soundEnabled: true,
    stars: 0,
  });
});

test('test_listen_art_renders_distinct_svgs_for_all_story_option_icons_and_cover', () => {
  const { runtime } = loadListenRuntime();
  const { STORY_BANK } = runtime.ListenEngine;
  const { ICON_IDS, renderIconSvg, renderEarHeroSvg, renderOptionButtonHtml } = runtime.ListenArt;

  const usedIcons = new Set();
  for (const story of STORY_BANK) {
    for (const q of story.questions) {
      for (const opt of q.options) {
        usedIcons.add(opt.icon);
      }
    }
  }

  assert.ok(usedIcons.size >= 15, `expected rich icon variety, found ${usedIcons.size}`);
  const renderedSet = new Set();
  for (const icon of usedIcons) {
    assert.ok(ICON_IDS.includes(icon), `missing ICON_IDS registration for ${icon}`);
    const svg = renderIconSvg(icon);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `invalid SVG for ${icon}`);
    assert.ok(/<(path|circle|ellipse|polygon|rect)\b/i.test(svg), `empty SVG for ${icon}`);
    assert.equal(renderedSet.has(svg), false, `duplicate SVG artwork for ${icon}`);
    renderedSet.add(svg);
  }

  const earSvg = renderEarHeroSvg();
  assert.ok(earSvg.includes('<svg') && earSvg.includes('</svg>'));

  const btnHtml = renderOptionButtonHtml({ id: 'mom', label: '妈妈', icon: 'mom' }, {});
  assert.ok(btnHtml.includes('data-option-id="mom"'));
  assert.ok(btnHtml.includes('妈妈'));
  assert.ok(btnHtml.includes('<svg'));
});

test('test_listen_app_controller_drives_flip_answer_transition_and_persistence', () => {
  const { runtime } = loadListenRuntime();
  const { ListenEngine, ListenArt, ListenApp } = runtime;

  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const timers = [];
  const cues = [];
  const spoken = [];
  let latestVm = null;

  const controller = ListenApp.createAppController({
    engineApi: ListenEngine,
    artApi: ListenArt,
    storage,
    storageKey: ListenEngine.STORAGE_KEY,
    audioCue: {
      playFlip: (enabled) => cues.push({ type: 'flip', enabled }),
      playCorrect: (enabled) => cues.push({ type: 'correct', enabled }),
      playWrong: (enabled) => cues.push({ type: 'wrong', enabled }),
      playWin: (enabled) => cues.push({ type: 'win', enabled }),
    },
    speechSpeaker: {
      isSupported: () => true,
      speak: (text, enabled) => {
        spoken.push({ text, enabled });
        return true;
      },
      stop: () => {
        spoken.push({ stopped: true });
      },
    },
    scheduleTimer: (fn, ms) => {
      const id = timers.length + 1;
      const entry = {
        id,
        ms,
        cancelled: false,
        fired: false,
        fn: () => {
          entry.fired = true;
          fn();
        },
      };
      timers.push(entry);
      return id;
    },
    cancelTimer: (id) => {
      const t = timers.find((item) => item.id === id);
      if (t) t.cancelled = true;
    },
    rng: makeCycleRng([0.0, 0.3, 0.6, 0.9]),
    onRender: (vm) => {
      latestVm = vm;
    },
  });

  controller.init();
  assert.equal(latestVm.game.phase, 'listen');
  assert.equal(latestVm.speechSupported, true);

  // Read aloud sentence
  assert.equal(controller.speakCurrent(), true);
  assert.equal(spoken[0].text, latestVm.game.story.sentence);

  // Flip to question page
  assert.equal(controller.flipToQuestions(), true);
  assert.equal(latestVm.game.phase, 'quiz');
  assert.ok(cues.some((c) => c.type === 'flip'));

  // Speak active question (after flip called stop())
  assert.equal(controller.speakCurrent(), true);
  assert.equal(spoken[1].stopped, true);
  assert.equal(spoken[2].text, latestVm.game.story.questions[0].prompt);

  // Wrong answer locks wobble state temporarily and stays on question 0
  const q0 = latestVm.game.story.questions[0];
  const wrongOpt = latestVm.game.currentOptions.find((o) => o.id !== q0.answerId);
  assert.equal(controller.selectOption(wrongOpt.id), true);
  assert.equal(latestVm.lastWrongOptionId, wrongOpt.id);
  assert.equal(latestVm.game.questionIndex, 0);
  const wobbleTimer = timers.find((t) => !t.cancelled && !t.fired && t.ms === ListenApp.WOBBLE_DURATION_MS);
  assert.ok(wobbleTimer);
  wobbleTimer.fn();
  assert.equal(latestVm.lastWrongOptionId, null);

  // Correct answer locks briefly during CELEBRATE_STEP_MS then advances to next question
  assert.equal(controller.selectOption(q0.answerId), true);
  assert.equal(latestVm.isAdvancing, true);
  assert.equal(latestVm.lastCorrectOptionId, q0.answerId);
  // Rapid tap during advancing is ignored
  assert.equal(controller.selectOption(q0.answerId), false);
  const stepTimer = timers.find((t) => !t.cancelled && !t.fired && t.ms === ListenApp.STEP_ADVANCE_MS);
  assert.ok(stepTimer);
  stepTimer.fn();
  assert.equal(latestVm.isAdvancing, false);
  assert.equal(latestVm.game.questionIndex, 1);

  // Complete remaining questions to reach summary & earn star
  let guard = 0;
  while (latestVm.game.phase === 'quiz') {
    guard += 1;
    assert.ok(guard <= 10, 'quiz loop exceeded expected question count');
    const q = latestVm.game.story.questions[latestVm.game.questionIndex];
    assert.equal(controller.selectOption(q.answerId), true);
    const activeAdvance = timers.find((t) => !t.cancelled && !t.fired && t.ms === ListenApp.STEP_ADVANCE_MS);
    if (activeAdvance) activeAdvance.fn();
  }
  assert.equal(latestVm.game.phase, 'summary');
  assert.equal(latestVm.game.stars, 1);
  assert.ok(cues.some((c) => c.type === 'win'));

  // Change tier & toggle sound -> persists
  controller.changeTier('medium');
  controller.toggleSound();
  const saved = JSON.parse(store.get(ListenEngine.STORAGE_KEY));
  assert.deepEqual(saved, {
    tier: 'medium',
    soundEnabled: false,
    stars: 1,
  });
});

test('test_listen_browser_mount_binds_all_elements_and_flips_cleanly', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');

  function makeNode(id = '', attrsObj = {}) {
    const classes = new Set();
    const attrs = new Map(Object.entries(attrsObj));
    const listeners = new Map();
    const node = {
      id,
      textContent: '',
      _innerHTML: '',
      disabled: false,
      hidden: false,
      children: [],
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
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      closest: (sel) => {
        if (sel.includes('[data-option-id]') && attrs.has('data-option-id')) return node;
        if (sel.includes('[data-tier]') && attrs.has('data-tier')) return node;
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

  const domIds = [...new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]))];
  const domMap = new Map(domIds.map((id) => [id, makeNode(id)]));

  const optionNodes = [];
  const optionsGrid = domMap.get('options-grid');
  assert.ok(optionsGrid, 'must declare #options-grid in HTML');
  Object.defineProperty(optionsGrid, 'innerHTML', {
    get: () => optionsGrid._innerHTML,
    set: (val) => {
      optionsGrid._innerHTML = val;
      optionNodes.length = 0;
      const matches = [...val.matchAll(/<button[^>]*data-option-id="([^"]+)"/g)];
      for (const m of matches) {
        optionNodes.push(makeNode('', { 'data-option-id': m[1] }));
      }
      optionsGrid.children = optionNodes;
    },
  });

  const tierBar = domMap.get('tier-bar');
  assert.ok(tierBar, 'must declare #tier-bar in HTML');
  const tierBtns = ['easy', 'medium', 'hard'].map((t) => makeNode('', { 'data-tier': t }));
  tierBar.querySelectorAll = () => tierBtns;

  const store = new Map();
  const timers = [];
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
  vm.runInContext(extractScriptById(html, 'listen-engine'), context);
  vm.runInContext(extractScriptById(html, 'listen-art'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);

  // Verify every getElementById in JS exists in HTML markup
  const queriedIds = [...html.matchAll(/document\.getElementById\(["']([^"']+)["']\)/g)].map((m) => m[1]);
  for (const id of queriedIds) {
    assert.ok(domMap.has(id), `HTML missing element id="${id}" queried by JS`);
  }

  // Flip from sentence card to question card
  const pageFlipper = domMap.get('story-book');
  assert.ok(pageFlipper, 'must declare #story-book container');
  assert.equal(pageFlipper.classList.contains('is-flipped'), false);

  domMap.get('btn-flip-quiz').dispatchClick();
  assert.equal(pageFlipper.classList.contains('is-flipped'), true);
  assert.equal(optionNodes.length, 3);

  // Help modal open & close
  const modalHelp = domMap.get('modal-help');
  assert.ok(modalHelp, 'must declare #modal-help dialog');
  assert.equal(modalHelp.classList.contains('is-open'), false);
  domMap.get('btn-help').dispatchClick();
  assert.equal(modalHelp.classList.contains('is-open'), true);
  domMap.get('btn-help-close').dispatchClick();
  assert.equal(modalHelp.classList.contains('is-open'), false);
});
