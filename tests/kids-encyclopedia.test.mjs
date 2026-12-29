import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PAGE_INDEX = path.join(ROOT_DIR, 'kids-encyclopedia', 'index.html');

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in kids-encyclopedia/index.html`);
  }
  return match[1];
}

function loadRuntime() {
  const html = fs.readFileSync(PAGE_INDEX, 'utf8');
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
    Set,
    Map,
    setTimeout,
    clearTimeout,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(extractScriptById(html, 'encyclopedia-data'), context);
  vm.runInContext(extractScriptById(html, 'encyclopedia-art'), context);
  vm.runInContext(extractScriptById(html, 'encyclopedia-engine'), context);
  vm.runInContext(extractScriptById(html, 'app-ui'), context);
  return { html, runtime: context };
}

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

test('test_kids_encyclopedia_page_is_local_with_required_ui_shell', () => {
  assert.ok(fs.existsSync(PAGE_INDEX), 'kids-encyclopedia/index.html must exist');
  const html = fs.readFileSync(PAGE_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'must declare viewport-fit=cover');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'must include relative back link to ../');
  assert.ok(html.includes('<title>口袋儿童百科 · Good Idea</title>'), 'must declare title');
  assert.ok(html.includes('100dvh'), 'must fit 100dvh viewport');
  assert.ok(html.includes('touch-action: manipulation'), 'must declare touch-action: manipulation');
  assert.ok(html.includes('prefers-reduced-motion'), 'must support prefers-reduced-motion');
  assert.ok(html.includes('kids_encyclopedia_state_v1'), 'must use unique storage key');
  assert.ok(html.includes('id="catalog-search"'), 'must include catalog search input');
  assert.ok(html.includes('id="modal-catalog"') && html.includes('id="modal-help"'), 'must include catalog and help modals');
  assert.match(html, /id="modal-catalog"[^>]*role="dialog"[^>]*aria-modal="true"/, 'catalog modal must be accessible dialog');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, 'help modal must be accessible dialog');
});

test('test_kids_encyclopedia_supports_phone_landscape_tablet_and_ipad_spread_layout', () => {
  const html = fs.readFileSync(PAGE_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'must contain inline style block');
  const css = styleMatch[1];

  const shortMedia = '@media (max-height: 670px)';
  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';

  assert.ok(css.includes(shortMedia), 'must include short-height breakpoint');
  assert.ok(css.includes(phoneLandscapeMedia), 'must include phone landscape breakpoint');
  assert.ok(css.includes(splitMedia), 'must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'must include iPad landscape breakpoint');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after split rules');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*1440px/, 'iPad landscape must widen .app-shell to 1440px for maximum photo space');
  assert.match(afterIpad, /\.front-meta[\s\S]*?flex-direction:\s*row/, 'iPad landscape must place front caption strip horizontally under the hero photo');
  assert.match(afterIpad, /\.topbar[\s\S]*?flex-wrap:\s*nowrap/, 'iPad landscape must merge theme strip into the single top bar');
  assert.match(afterIpad, /#btn-prev[\s\S]*?position:\s*absolute|#btn-prev[\s\S]*?left:\s*10px/, 'iPad landscape must move navigation buttons into side gutters');
  assert.match(css, /\.card-flipper\.is-flipped \.card-front[\s\S]*?visibility:\s*hidden/, 'flipped front face must hide via visibility: hidden to prevent Safari GPU layer bleed-through');
  assert.match(css, /\.card-flipper\.is-flipped \.art-frame img[\s\S]*?filter:\s*none/, 'flipped front image filters must be cleared for WebKit compositing safety');
  assert.match(css, /\.read-stamp[\s\S]*?z-index:\s*3/, 'read stamp must stack above cover-photo (z-index: 2)');
  assert.match(afterIpad, /\.theme-strip[\s\S]*?contain:\s*paint/, 'iPad landscape theme strip must contain paint to keep chips clipped before top actions');
});

test('test_encyclopedia_catalog_integrity_and_scientific_notes', () => {
  const { runtime } = loadRuntime();
  const report = runtime.EncyclopediaEngine.validateCatalog();
  assert.equal(report.total, 303, 'must ship 303 encyclopedia cards');
  const expectedCounts = {
    animals: 26,
    ocean: 27,
    bugs: 25,
    dinosaurs: 25,
    plants: 25,
    space: 25,
    nature: 25,
    body: 25,
    inventions: 25,
    china: 25,
    world: 25,
    science: 25,
  };
  for (const [themeId, count] of Object.entries(expectedCounts)) {
    assert.equal(report.themeCounts[themeId], count, `theme ${themeId} must contain ${count} cards`);
  }

  const pterosaur = runtime.EncyclopediaData.getEntry('pterosaur');
  assert.ok(pterosaur.funFact.includes('并不是真正的恐龙'), 'pterosaur entry must clarify it is not a true dinosaur');

  const blueWhale = runtime.EncyclopediaData.getEntry('blue-whale');
  assert.equal(blueWhale.funFact.includes('小汽车'), false, 'blue whale heart fact must avoid car myth');

  const spider = runtime.EncyclopediaData.getEntry('spider');
  assert.ok(spider.summary.includes('不是昆虫'), 'spider entry must clarify it is not an insect');

  const mosasaurus = runtime.EncyclopediaData.getEntry('mosasaurus');
  assert.ok(mosasaurus.summary.includes('不是恐龙'), 'mosasaurus entry must clarify it is not a dinosaur');
});

test('test_encyclopedia_art_loads_local_full_resolution_covers_and_thumbnails', () => {
  const { runtime } = loadRuntime();
  const { ENTRIES } = runtime.EncyclopediaData;
  const { renderIllustration, hasPhoto, getPhotoCount } = runtime.EncyclopediaArt;
  let photoCount = 0;
  let placeholderCount = 0;
  const seenPhotos = new Set();

  for (const entry of ENTRIES) {
    const html = renderIllustration(entry.id, 'front');
    if (hasPhoto(entry.id)) {
      photoCount += 1;
      assert.ok(html.startsWith('<img') && html.includes(`src="images/${entry.id}.webp"`), `${entry.id} must load its local full-resolution cover`);
      assert.ok(html.includes(`class="cover-preview" src="thumbnails/${entry.id}.webp"`), `${entry.id} front view must use thumbnail as progressive preview`);
      assert.ok(html.includes(`class="cover-bg" src="thumbnails/${entry.id}.webp"`), `${entry.id} ambient blurred backdrop must reuse lightweight thumbnail`);
      assert.ok(html.includes('fetchpriority="high"'), `${entry.id} active cover must prioritize loading`);
      assert.ok(!seenPhotos.has(html), `${entry.id} photo must be unique`);
      seenPhotos.add(html);
      const imagePath = path.join(ROOT_DIR, 'kids-encyclopedia', 'images', `${entry.id}.webp`);
      const thumbnailPath = path.join(ROOT_DIR, 'kids-encyclopedia', 'thumbnails', `${entry.id}.webp`);
      assert.ok(fs.existsSync(imagePath), `${entry.id} full-resolution cover must exist`);
      assert.ok(fs.existsSync(thumbnailPath), `${entry.id} catalog thumbnail must exist`);
      assert.ok(renderIllustration(entry.id, 'mini').includes(`src="thumbnails/${entry.id}.webp"`), `${entry.id} catalog must use the thumbnail`);

      // VP8 stores the lossy image dimensions in its frame header.
      const header = Buffer.alloc(30);
      const fd = fs.openSync(imagePath, 'r');
      try {
        assert.equal(fs.readSync(fd, header, 0, header.length, 0), header.length);
      } finally {
        fs.closeSync(fd);
      }
      assert.equal(header.toString('ascii', 0, 4), 'RIFF', `${entry.id} must be a WebP file`);
      assert.equal(header.toString('ascii', 8, 16), 'WEBPVP8 ', `${entry.id} must use WebP`);
      assert.equal(header.subarray(23, 26).toString('hex'), '9d012a', `${entry.id} must have a valid image header`);
      const width = header.readUInt16LE(26) & 0x3fff;
      const height = header.readUInt16LE(28) & 0x3fff;
      assert.ok(Math.max(width, height) >= 1152 && Math.max(width, height) <= 1672, `${entry.id} cover must retain its original detail within the size limit`);
      if (entry.id === 'zebra') assert.equal(Math.max(width, height), 1536, 'zebra cover must use the higher-resolution original');
    } else {
      placeholderCount += 1;
      assert.ok(html.includes('photo-placeholder') && html.includes('待补充'), `${entry.id} pending cover must render reserved archival plate`);
    }
    assert.equal(/https?:\/\//i.test(html), false, `${entry.id} media must contain zero external URLs`);
  }

  assert.equal(photoCount, 303, 'all encyclopedia entries must have covers');
  assert.equal(photoCount, fs.readdirSync(path.join(ROOT_DIR, 'kids-encyclopedia', 'images')).filter((name) => name.endsWith('.webp')).length, 'every full-resolution cover must be registered');
  assert.equal(photoCount, getPhotoCount(), 'photoCount must match getPhotoCount()');
  assert.equal(placeholderCount, ENTRIES.length - photoCount, 'remaining entries must stay reserved pending photos');
});

test('test_encyclopedia_engine_navigation_search_favorites_and_storage', () => {
  const { runtime } = loadRuntime();
  const Engine = runtime.EncyclopediaEngine;
  const Art = runtime.EncyclopediaArt;
  const storage = makeMemoryStorage({ [Engine.STORAGE_KEY]: '{broken-json' });

  let state = Engine.createInitialState(Engine.safeLoadState(storage));
  assert.equal(state.activeTheme, 'all');
  assert.equal(state.currentCardId, 'panda');

  // Search and photo filters
  assert.equal(Engine.searchCatalog('with-photo', '', Art.hasPhoto).length, Art.getPhotoCount());
  assert.equal(Engine.searchCatalog('no-photo', '', Art.hasPhoto).length, runtime.EncyclopediaData.ENTRIES.length - Art.getPhotoCount());
  assert.ok(Engine.searchCatalog('all', 'moon', Art.hasPhoto).some((e) => e.id === 'moon'));
  assert.ok(Engine.searchCatalog('all', '长颈鹿', Art.hasPhoto).some((e) => e.id === 'giraffe'));
  assert.ok(Engine.searchCatalog('china', '故宫', Art.hasPhoto).length >= 1);

  // Flip marks card read
  state = Engine.toggleFlip(state, true);
  assert.equal(state.isFlipped, true);
  assert.ok(state.readIds.includes('panda'));

  // Step forward resets flip and quiz
  state = Engine.toggleQuiz(state);
  state = Engine.stepCard(state, 1);
  assert.equal(state.currentCardId, 'blue-whale');
  assert.equal(state.isFlipped, false);
  assert.equal(state.quizOpen, false);

  // Step backward wraps cleanly to last card
  state = Engine.stepCard(state, -2);
  assert.equal(state.currentCardId, 'sound-speed');

  // Filter theme picks first card in theme
  state = Engine.setTheme(state, 'space');
  assert.equal(state.currentCardId, 'sun');
  assert.equal(Engine.getFilteredEntries(state).length, 25);

  // Random card never repeats current card when >1 card in pool
  const nextRand = Engine.pickRandomCard(state, () => 0.5);
  assert.notEqual(nextRand.currentCardId, 'sun');

  // Favorites add/remove and auto-switch when jumping to related card
  state = Engine.toggleFavorite(state, 'sun');
  state = Engine.setTheme(state, 'favorites');
  assert.equal(Engine.getFilteredEntries(state).length, 1);
  state = Engine.selectCard(state, 'panda', true);
  assert.equal(state.activeTheme, 'all');
  assert.equal(state.currentCardId, 'panda');

  // Persistence round-trip + invalid ID filtering
  assert.equal(Engine.safeSaveState(storage, state), true);
  const reloaded = Engine.safeLoadState(storage);
  assert.deepEqual(Array.from(reloaded.readIds), ['panda']);

  const dirtyStorage = makeMemoryStorage({
    [Engine.STORAGE_KEY]: JSON.stringify({
      activeTheme: 'nope',
      currentCardId: 'ghost',
      readIds: ['panda', 'panda', 'ghost'],
      favoriteIds: ['moon', 123],
      soundEnabled: false,
    }),
  });
  const sanitized = Engine.safeLoadState(dirtyStorage);
  assert.equal(sanitized.activeTheme, 'all');
  assert.equal(sanitized.currentCardId, 'panda');
  assert.deepEqual(Array.from(sanitized.readIds), ['panda']);
  assert.deepEqual(Array.from(sanitized.favoriteIds), ['moon']);
  assert.equal(sanitized.soundEnabled, false);
});

test('test_encyclopedia_app_auto_reads_aloud_on_card_switch_and_respects_mute', () => {
  const { runtime } = loadRuntime();
  const spoken = [];
  let cancelCount = 0;

  function FakeUtterance(text) {
    this.text = text;
    this.lang = '';
    this.rate = 1;
    this.onend = null;
    this.onerror = null;
  }

  runtime.SpeechSynthesisUtterance = FakeUtterance;
  runtime.speechSynthesis = {
    cancel() { cancelCount += 1; },
    speak(utter) { spoken.push(utter); },
  };

  const makeEl = () => ({
    textContent: '',
    innerHTML: '',
    disabled: false,
    scrollTop: 0,
    style: { setProperty() {}, display: '' },
    classList: {
      toggle() {},
      add() {},
      remove() {},
      contains() { return false; },
    },
    setAttribute() {},
    addEventListener() {},
    appendChild() {},
    querySelector() { return null; },
  });
  const elements = new Map();
  const fakeDoc = {
    documentElement: { style: { setProperty() {} } },
    body: {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl());
      return elements.get(id);
    },
    createElement() { return makeEl(); },
    addEventListener() {},
  };

  const app = runtime.EncyclopediaApp.createAppController({
    document: fakeDoc,
    storage: makeMemoryStorage(),
    playCue() {},
    rng: () => 0.4,
  });
  app.mount();
  assert.equal(spoken.length, 0, 'must not auto-read before user gesture on mount');

  app.handleStep(1);
  assert.equal(spoken.length, 1, 'next card must auto-read aloud');
  assert.ok(spoken[0].text.includes('蓝鲸'), 'auto-read must speak the new card');

  const firstUtter = spoken[0];
  app.handleRandom();
  assert.equal(spoken.length, 2, 'random card must auto-read aloud');
  assert.ok(cancelCount >= 2, 'switching cards must cancel prior utterance');

  // Stale onend from the previous utterance must not clear the speaking state of the active utterance
  const speakBtn = fakeDoc.getElementById('btn-speak-front');
  const states = [];
  speakBtn.classList.toggle = (cls, force) => { if (cls === 'is-speaking') states.push(force); };
  firstUtter.onend();
  assert.equal(states.includes(false), false, 'stale onend must not stop active speaking state');

  app.handleSelectCard('panda', true);
  assert.equal(spoken.length, 3, 'selecting a card from catalog must auto-read aloud');
  assert.ok(spoken[2].text.includes('大熊猫'));

  app.handleToggleSound();
  app.handleStep(1);
  assert.equal(spoken.length, 3, 'auto-read must stay silent when muted');
});
