import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const GAME_INDEX = path.join(ROOT_DIR, 'orbit-sling', 'index.html');

function toHost(value) {
  return structuredClone(value);
}

function extractScriptById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<script[^>]*id=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i');
  const match = html.match(pattern);
  if (!match) {
    throw new Error(`Missing <script id="${id}"> in orbit-sling/index.html`);
  }
  return match[1];
}

function loadOrbitRuntime(scriptIds = ['orbit-math', 'orbit-levels']) {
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
    Date,
  };
  context.globalThis = context;
  vm.createContext(context);
  for (const id of scriptIds) {
    vm.runInContext(extractScriptById(html, id), context);
  }
  return { html, runtime: context };
}

test('test_orbit_math_date_seed_and_rng_are_deterministic', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math']);
  const { hashSeed, createRng } = runtime.OrbitMath;

  const s1 = hashSeed('2026-12-14');
  const s2 = hashSeed('2026-12-14');
  const s3 = hashSeed('2026-12-15');
  assert.equal(s1, s2);
  assert.notEqual(s1, s3);

  const rngA = createRng(s1);
  const rngB = createRng(s1);
  const seqA = [rngA(), rngA(), rngA(), rngA(), rngA()];
  const seqB = [rngB(), rngB(), rngB(), rngB(), rngB()];
  assert.deepEqual(toHost(seqA), toHost(seqB));
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1, `expected rng value in [0, 1), got ${v}`);
  }
});

test('test_orbit_math_slingshot_vector_cancels_in_deadzone_and_clamps_max_pull', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math']);
  const { computeLaunchVelocity, CANCEL_DRAG_RADIUS, MAX_LAUNCH_SPEED, MIN_LAUNCH_SPEED } = runtime.OrbitMath;

  // Pulling inside deadzone cancels the shot
  const cancelled = toHost(computeLaunchVelocity(4, CANCEL_DRAG_RADIUS - 6));
  assert.equal(cancelled.active, false);
  assert.equal(cancelled.speed, 0);
  assert.equal(cancelled.vx, 0);
  assert.equal(cancelled.vy, 0);

  // Pulling straight down-left on screen (dx=-60, dy=+80) launches up-right in world space (+vx, +vy)
  const aimed = toHost(computeLaunchVelocity(-60, 80));
  assert.equal(aimed.active, true);
  assert.ok(aimed.vx > 0, 'pulling left should aim right (+vx)');
  assert.ok(aimed.vy > 0, 'pulling down should aim up (+vy)');
  assert.ok(aimed.speed >= MIN_LAUNCH_SPEED && aimed.speed <= MAX_LAUNCH_SPEED);

  // Over-pulling beyond MAX_DRAG_RADIUS caps speed exactly at MAX_LAUNCH_SPEED
  const maxed = toHost(computeLaunchVelocity(0, 900));
  assert.equal(maxed.active, true);
  assert.ok(Math.abs(maxed.speed - MAX_LAUNCH_SPEED) < 1e-6);
  assert.ok(Math.abs(maxed.vy - MAX_LAUNCH_SPEED) < 1e-6);
  assert.equal(maxed.power, 1);
});

test('test_orbit_math_gravity_curves_trajectory_and_prediction_matches_simulation', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math']);
  const { stepBodyPhysics, predictTrajectory, WORLD_WIDTH, SUBSTEP_DT } = runtime.OrbitMath;

  const planets = [
    { id: 'p1', x: 260, y: 260, radius: 30, mass: 1.4, grazeRadius: 56 },
  ];
  const bounds = { left: 10, right: WORLD_WIDTH - 10 };

  const prediction = toHost(predictTrajectory(140, 120, 0, 520, planets, bounds, 30));
  assert.equal(prediction.points.length, 30);

  // Step manually with the exact same integrator and verify exact parity
  let simBody = { x: 140, y: 120, vx: 0, vy: 520 };
  for (let i = 0; i < 30; i += 1) {
    const res = stepBodyPhysics(simBody, planets, bounds, SUBSTEP_DT);
    simBody = res.body;
    assert.ok(Math.abs(simBody.x - prediction.points[i].x) < 1e-9);
    assert.ok(Math.abs(simBody.y - prediction.points[i].y) < 1e-9);
  }
  // Gravity well to the right (x=260) must pull the comet rightward (x > 140)
  assert.ok(simBody.x > 144, `expected rightward gravitational deflection, got x=${simBody.x}`);

  // Wall bounce reflects horizontal velocity cleanly
  const wallStep = toHost(stepBodyPhysics({ x: 8, y: 200, vx: -300, vy: 200 }, [], bounds, SUBSTEP_DT));
  assert.equal(wallStep.bouncedWall, 'left');
  assert.ok(wallStep.body.vx > 0, 'left wall bounce must flip vx positive');
  assert.equal(wallStep.body.x, bounds.left);
});

test('test_orbit_levels_generates_solvable_non_overlapping_sectors_and_deterministic_daily', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels']);
  const { createRng, hashSeed, distance } = runtime.OrbitMath;
  const { generateSector, generateDailyWorld, DAILY_SECTOR_COUNT } = runtime.OrbitLevels;

  let prevAnchor = { x: 195, y: 88 };
  for (let s = 0; s < 12; s += 1) {
    const rng = createRng(hashSeed(`sector-test-${s}`));
    const sector = toHost(generateSector(s, rng, prevAnchor));

    assert.equal(sector.index, s);
    assert.ok(sector.planets.length >= 1 && sector.planets.length <= 3);
    assert.ok(sector.crystals.length >= 3);
    assert.ok(sector.beacon.y > prevAnchor.y);

    // No planet or pulsar overlaps entry anchor or beacon clearance (min 70px center distance)
    for (const p of sector.planets) {
      assert.ok(distance(p.x, p.y, prevAnchor.x, prevAnchor.y) >= p.radius + 54);
      assert.ok(distance(p.x, p.y, sector.beacon.x, sector.beacon.y) >= p.radius + 54);
    }
    for (const h of sector.pulsars) {
      assert.ok(distance(h.x, h.y, prevAnchor.x, prevAnchor.y) >= h.radius + 70);
      assert.ok(distance(h.x, h.y, sector.beacon.x, sector.beacon.y) >= h.radius + 70);
      for (const p of sector.planets) {
        assert.ok(distance(h.x, h.y, p.x, p.y) >= h.radius + p.radius + 42, 'pulsar must leave clearance past planet');
      }
    }

    // Wormholes always come as null or valid distinct pair
    if (sector.wormhole) {
      assert.ok(distance(sector.wormhole.a.x, sector.wormhole.a.y, sector.wormhole.b.x, sector.wormhole.b.y) >= 120);
    }

    prevAnchor = { x: sector.beacon.x, y: sector.beacon.y };
  }

  // Daily mode generates identical 10-sector world for same date, different for another date
  const d1 = toHost(generateDailyWorld('2026-12-14'));
  const d2 = toHost(generateDailyWorld('2026-12-14'));
  const d3 = toHost(generateDailyWorld('2026-12-15'));

  assert.equal(d1.length, DAILY_SECTOR_COUNT);
  assert.equal(DAILY_SECTOR_COUNT, 10);
  assert.equal(d1[9].beacon.isFinalBeacon, true);
  assert.deepEqual(d1, d2);
  assert.notDeepEqual(d1, d3);
});

test('test_orbit_engine_aim_launch_cancel_and_bullet_time_air_sling', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels', 'orbit-engine']);
  const { createGameState, startGame, beginAim, updateAim, releaseAim } = runtime.OrbitEngine;

  let state = createGameState({ mode: 'endless', seed: 42, viewHeight: 740 });
  assert.equal(state.phase, 'title');

  state = startGame(state);
  assert.equal(state.phase, 'anchored');
  assert.equal(state.charges, 2);

  // Pull inside cancel deadzone -> releasing does NOT launch or spend shots
  state = beginAim(state, 200, 500);
  state = updateAim(state, 204, 506);
  const cancelRes = releaseAim(state);
  state = cancelRes.state;
  assert.equal(cancelRes.launched, false);
  assert.equal(state.phase, 'anchored');
  assert.equal(state.shots, 0);

  // Pull down hard -> launches upward
  state = beginAim(state, 200, 500);
  state = updateAim(state, 200, 620);
  const launchRes = releaseAim(state);
  state = launchRes.state;
  assert.equal(launchRes.launched, true);
  assert.equal(state.phase, 'flying');
  assert.equal(state.shots, 1);
  assert.ok(state.comet.vy > 400);

  // Bullet-time while flying with charges > 0
  state = beginAim(state, 180, 480);
  assert.equal(state.aim.active, true);
  assert.equal(state.aim.bulletTime, true);
  assert.ok(state.timeScale < 0.25);

  // Cancel bullet-time inside deadzone -> does NOT consume charge
  state = updateAim(state, 182, 483);
  state = releaseAim(state).state;
  assert.equal(state.charges, 2);
  assert.equal(state.timeScale, 1);
  assert.equal(state.phase, 'flying');

  // Execute real air-sling -> consumes 1 charge and redirects velocity right-upward
  state = beginAim(state, 180, 480);
  state = updateAim(state, 110, 560);
  const airRes = releaseAim(state);
  state = airRes.state;
  assert.equal(airRes.launched, true);
  assert.equal(state.charges, 1);
  assert.equal(state.timeScale, 1);
  assert.ok(state.comet.vx > 150 && state.comet.vy > 150);

  // Drain last charge, then verify beginAim while flying with 0 charges emits no_charge
  state = beginAim(state, 180, 480);
  state = updateAim(state, 180, 560);
  state = releaseAim(state).state;
  assert.equal(state.charges, 0);

  const emptyAir = beginAim(state, 180, 480);
  assert.equal(emptyAir.aim.active, false);
  assert.equal(emptyAir.timeScale, 1);
});

test('test_orbit_engine_crystal_combo_graze_cooldown_wormhole_and_shield_vs_pulsar', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels', 'orbit-engine']);
  const { createGameState, startGame, stepGame } = runtime.OrbitEngine;

  let state = startGame(createGameState({ mode: 'endless', seed: 100, viewHeight: 740 }));
  // Craft controlled sector 0 entities for deterministic interaction test
  state.sectors[0].planets = [
    { id: 'p-test', x: 260, y: 200, radius: 26, mass: 1.0, grazeRadius: 54 },
  ];
  state.sectors[0].crystals = [
    { id: 'c-1', x: 195, y: 150, radius: 13, collected: false },
  ];
  state.sectors[0].pulsars = [
    { id: 'h-1', x: 195, y: 310, radius: 18 },
  ];
  state.sectors[0].shieldOrb = { id: 's-1', x: 195, y: 230, radius: 14, collected: false };
  state.sectors[0].wormhole = {
    id: 'w-1',
    a: { x: 120, y: 260, radius: 18 },
    b: { x: 300, y: 420, radius: 18 },
  };
  state.charges = 1;
  state.phase = 'flying';
  state.comet = { x: 195, y: 145, vx: 0, vy: 420 };

  // Step 1: hits crystal -> combo=2, charges=2, score > 0
  let stepRes = stepGame(state, 1 / 60);
  state = stepRes.state;
  assert.equal(state.crystalsCollected, 1);
  assert.equal(state.combo, 2);
  assert.equal(state.charges, 2);
  assert.ok(state.score >= 200);
  assert.ok(stepRes.events.some((e) => e.type === 'crystal'));

  // Step graze: move comet into planet graze halo repeatedly across 2 frames -> grants graze only once per cooldown
  state.comet = { x: 215, y: 200, vx: 0, vy: 260 };
  state.charges = 1;
  const g1 = stepGame(state, 1 / 60);
  state = g1.state;
  assert.ok(g1.events.some((e) => e.type === 'graze'));
  assert.equal(state.charges, 2);
  const g2 = stepGame(state, 1 / 60);
  state = g2.state;
  assert.equal(g2.events.some((e) => e.type === 'graze'), false, 'graze must respect per-planet cooldown');

  // Shield pickup absorbs pulsar hit instead of ending game
  state.comet = { x: 195, y: 230, vx: 0, vy: 400 };
  stepRes = stepGame(state, 1 / 60);
  state = stepRes.state;
  assert.equal(state.shield, true);

  state.comet = { x: 195, y: 310, vx: 0, vy: 400 };
  stepRes = stepGame(state, 1 / 60);
  state = stepRes.state;
  assert.equal(state.phase, 'flying', 'shield must protect against pulsar');
  assert.equal(state.shield, false);
  assert.ok(state.invulnTimer > 0.5);
  assert.ok(stepRes.events.some((e) => e.type === 'shield_break'));

  // Hitting pulsar again after invuln expires ends game
  state.invulnTimer = 0;
  state.comet = { x: 195, y: 310, vx: 0, vy: 300 };
  stepRes = stepGame(state, 1 / 60);
  state = stepRes.state;
  assert.equal(state.phase, 'gameover');
  assert.equal(state.deathReason, 'pulsar');

  // Wormhole teleports comet from a -> b and applies cooldown
  let wState = startGame(createGameState({ mode: 'endless', seed: 100, viewHeight: 740 }));
  wState.sectors[0].wormhole = {
    id: 'w-test',
    a: { x: 120, y: 260, radius: 18 },
    b: { x: 300, y: 420, radius: 18 },
  };
  wState.phase = 'flying';
  wState.comet = { x: 120, y: 260, vx: 0, vy: 400 };
  const wRes = stepGame(wState, 1 / 60);
  wState = wRes.state;
  assert.ok(wRes.events.some((e) => e.type === 'wormhole'));
  assert.ok(Math.hypot(wState.comet.x - 300, wState.comet.y - 420) < 30);
  assert.ok(wState.wormholeCooldown > 0.2);
});

test('test_orbit_engine_beacon_progression_daily_victory_void_and_stall_recovery', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels', 'orbit-engine']);
  const { createGameState, startGame, stepGame } = runtime.OrbitEngine;

  // Endless beacon capture advances sector and refills charges >= 2
  let endless = startGame(createGameState({ mode: 'endless', seed: 77, viewHeight: 740 }));
  const b0 = endless.sectors[0].beacon;
  endless.phase = 'flying';
  endless.charges = 0;
  endless.comet = { x: b0.x, y: b0.y, vx: 20, vy: 300 };
  const clearRes = stepGame(endless, 1 / 60);
  endless = clearRes.state;
  assert.equal(endless.sectorIndex, 1);
  assert.equal(endless.phase, 'anchored');
  assert.ok(endless.charges >= 2);
  assert.ok(endless.sectors.length >= 4);
  assert.ok(clearRes.events.some((e) => e.type === 'sector_clear'));

  // Void horizon triggers gameover when falling into void without shield
  endless.phase = 'flying';
  endless.shield = false;
  endless.comet = { x: 195, y: endless.voidY - 5, vx: 0, vy: -200 };
  const voidRes = stepGame(endless, 1 / 60);
  assert.equal(voidRes.state.phase, 'gameover');
  assert.equal(voidRes.state.deathReason, 'void');

  // Stall recovery anchors low-speed comet instead of softlocking
  let stalled = startGame(createGameState({ mode: 'endless', seed: 77, viewHeight: 740 }));
  stalled.sectors[0].planets = [];
  stalled.phase = 'flying';
  stalled.charges = 0;
  stalled.comet = { x: 195, y: 280, vx: 8, vy: 8 };
  for (let i = 0; i < 45; i += 1) {
    stalled = stepGame(stalled, 1 / 60).state;
    if (stalled.phase === 'anchored') break;
  }
  assert.equal(stalled.phase, 'anchored');
  assert.ok(stalled.charges >= 1);

  // Daily mode victory on Sector 9 final beacon
  let daily = startGame(createGameState({ mode: 'daily', dateKey: '2026-12-14', viewHeight: 740 }));
  daily.sectorIndex = 9;
  const finalBeacon = daily.sectors[9].beacon;
  assert.equal(finalBeacon.isFinalBeacon, true);
  daily.phase = 'flying';
  daily.comet = { x: finalBeacon.x, y: finalBeacon.y, vx: 0, vy: 300 };
  const winRes = stepGame(daily, 1 / 60);
  assert.equal(winRes.state.phase, 'victory');
  assert.ok(winRes.events.some((e) => e.type === 'victory'));
});

test('test_orbit_engine_persistence_and_share_summary_handle_corruption', () => {
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels', 'orbit-engine']);
  const { safeLoadSave, safeSaveRecord, formatShareSummary, STORAGE_KEY } = runtime.OrbitEngine;

  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };

  const def = toHost(safeLoadSave(storage, STORAGE_KEY));
  assert.equal(def.bestScore, 0);
  assert.equal(def.soundEnabled, true);

  storage.setItem(STORAGE_KEY, '{broken-json');
  const recovered = toHost(safeLoadSave(storage, STORAGE_KEY));
  assert.equal(recovered.bestScore, 0);

  const savedOk = safeSaveRecord(storage, STORAGE_KEY, {
    bestScore: 4250,
    bestSector: 8,
    bestCombo: 7,
    soundEnabled: false,
    tutorialSeen: true,
    dailyRecords: {
      '2026-12-14': { cleared: true, score: 3800, shots: 14, timeSec: 46.2 },
    },
  });
  assert.equal(savedOk, true);

  const reloaded = toHost(safeLoadSave(storage, STORAGE_KEY));
  assert.equal(reloaded.bestScore, 4250);
  assert.equal(reloaded.bestSector, 8);
  assert.equal(reloaded.soundEnabled, false);
  assert.equal(reloaded.dailyRecords['2026-12-14'].cleared, true);

  const summary = formatShareSummary({
    mode: 'daily',
    dateKey: '2026-12-14',
    score: 3800,
    sectorIndex: 10,
    maxCombo: 6,
    crystalsCollected: 28,
    shots: 14,
    victory: true,
  });
  assert.ok(summary.includes('3800'));
  assert.ok(summary.includes('2026-12-14'));
});

test('test_orbit_sling_page_is_standalone_mobile_portrait_single_file', () => {
  assert.ok(fs.existsSync(GAME_INDEX), 'good-idea/orbit-sling/index.html must exist');
  const html = fs.readFileSync(GAME_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');

  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'orbit-sling/index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'orbit-sling/index.html must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'orbit-sling/index.html must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'must declare mobile viewport-fit=cover');
  assert.ok(html.includes('100dvh'), 'must size to mobile dynamic viewport height');
  assert.ok(html.includes('touch-action: none'), 'playfield canvas must lock touch scrolling');
  assert.ok(/href=["']\.\.\/["']/.test(html), 'must include relative back link to ../');
  assert.ok(html.includes('orbit_sling_state_v1'), 'must use isolated localStorage key');
  for (const id of ['orbit-math', 'orbit-levels', 'orbit-engine', 'orbit-audio', 'orbit-renderer', 'orbit-app']) {
    assert.ok(html.includes(`id="${id}"`), `must contain module script #${id}`);
  }

  // Verify all 6 script modules parse and execute cleanly in Node VM without DOM errors
  const { runtime } = loadOrbitRuntime(['orbit-math', 'orbit-levels', 'orbit-engine', 'orbit-audio', 'orbit-renderer', 'orbit-app']);
  assert.equal(typeof runtime.OrbitAudio.createAudioEngine, 'function');
  assert.equal(typeof runtime.OrbitRenderer.createRenderer, 'function');
});

test('test_orbit_app_mounts_handles_pointer_drag_and_drives_canvas_and_hud', () => {
  const html = fs.readFileSync(GAME_INDEX, 'utf8');

  function makeClassList(initialHidden = false) {
    const set = new Set();
    return {
      toggle(name, force) {
        if (force === undefined) {
          if (set.has(name)) set.delete(name);
          else set.add(name);
        } else if (force) set.add(name);
        else set.delete(name);
      },
      add(name) { set.add(name); },
      remove(name) { set.delete(name); },
      contains(name) { return set.has(name); },
      _hidden: initialHidden,
    };
  }

  function makeElement(id, opts = {}) {
    const listeners = new Map();
    const el = {
      id,
      hidden: Boolean(opts.hidden),
      textContent: '',
      value: '',
      style: {},
      classList: makeClassList(opts.hidden),
      children: opts.children || [],
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, eventObj = {}) {
        const list = listeners.get(type) || [];
        for (const fn of list) fn({ preventDefault() {}, ...eventObj });
      },
      querySelectorAll(sel) {
        if (sel === '.charge-pip') return el.children;
        return [];
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, width: 390, height: 844 };
      },
    };
    return el;
  }

  let drawCalls = 0;
  const noopGrad = { addColorStop() {} };
  const fakeCtx = {
    save() {},
    restore() {},
    setTransform() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() { drawCalls += 1; },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() { drawCalls += 1; },
    fill() { drawCalls += 1; },
    stroke() { drawCalls += 1; },
    fillText() { drawCalls += 1; },
    setLineDash() {},
    createLinearGradient() { return noopGrad; },
    createRadialGradient() { return noopGrad; },
  };

  const canvasEl = makeElement('game-canvas');
  canvasEl.width = 0;
  canvasEl.height = 0;
  canvasEl.getContext = () => fakeCtx;
  canvasEl.setPointerCapture = () => {};

  const pipEls = [makeElement('pip-0'), makeElement('pip-1'), makeElement('pip-2')];
  const elements = new Map([
    ['app', makeElement('app')],
    ['game-canvas', canvasEl],
    ['hud-sector', makeElement('hud-sector')],
    ['hud-score', makeElement('hud-score')],
    ['hud-combo', makeElement('hud-combo', { hidden: true })],
    ['hud-void', makeElement('hud-void')],
    ['hud-charges', makeElement('hud-charges', { children: pipEls })],
    ['hud-shield', makeElement('hud-shield')],
    ['hud-hint', makeElement('hud-hint')],
    ['toast', makeElement('toast')],
    ['btn-sound', makeElement('btn-sound')],
    ['btn-pause', makeElement('btn-pause')],
    ['overlay-title', makeElement('overlay-title')],
    ['mode-endless', makeElement('mode-endless')],
    ['mode-daily', makeElement('mode-daily')],
    ['title-best', makeElement('title-best')],
    ['btn-play', makeElement('btn-play')],
    ['overlay-pause', makeElement('overlay-pause', { hidden: true })],
    ['btn-resume', makeElement('btn-resume')],
    ['btn-restart-pause', makeElement('btn-restart-pause')],
    ['btn-to-title', makeElement('btn-to-title')],
    ['overlay-result', makeElement('overlay-result', { hidden: true })],
    ['res-eyebrow', makeElement('res-eyebrow')],
    ['res-title', makeElement('res-title')],
    ['res-sub', makeElement('res-sub')],
    ['res-score', makeElement('res-score')],
    ['res-newbest', makeElement('res-newbest', { hidden: true })],
    ['res-sector', makeElement('res-sector')],
    ['res-combo', makeElement('res-combo')],
    ['res-crystals', makeElement('res-crystals')],
    ['res-graze', makeElement('res-graze')],
    ['btn-retry', makeElement('btn-retry')],
    ['btn-share', makeElement('btn-share')],
    ['btn-result-title', makeElement('btn-result-title')],
  ]);

  const docListeners = new Map();
  const rafQueue = [];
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
    Date,
    setTimeout,
    clearTimeout,
    devicePixelRatio: 2,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    },
    navigator: { vibrate: () => {} },
    document: {
      hidden: false,
      getElementById: (id) => elements.get(id) || null,
      addEventListener: (t, fn) => {
        if (!docListeners.has(t)) docListeners.set(t, []);
        docListeners.get(t).push(fn);
      },
      createElement: () => makeElement('temp'),
      body: { appendChild() {}, removeChild() {} },
    },
    addEventListener() {},
    requestAnimationFrame: (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    },
  };
  context.globalThis = context;
  vm.createContext(context);

  for (const id of ['orbit-math', 'orbit-levels', 'orbit-engine', 'orbit-audio', 'orbit-renderer', 'orbit-app']) {
    vm.runInContext(extractScriptById(html, id), context);
  }

  // Initial RAF frame renders DPR-scaled 390x844 mobile canvas
  assert.ok(rafQueue.length >= 1);
  rafQueue.shift()(16);
  assert.equal(canvasEl.width, 780);
  assert.equal(canvasEl.height, 1688);
  assert.ok(drawCalls > 20);

  // Switch to daily mode then press play
  elements.get('mode-daily').dispatch('click');
  assert.ok(elements.get('hud-sector').textContent.includes('每日'));
  elements.get('btn-play').dispatch('click');
  assert.equal(elements.get('overlay-title').hidden, true);

  // Simulate thumb slingshot pull-down & release
  canvasEl.dispatch('pointerdown', { pointerId: 1, clientX: 200, clientY: 500 });
  canvasEl.dispatch('pointermove', { pointerId: 1, clientX: 200, clientY: 620 });
  assert.equal(elements.get('hud-hint').textContent, '松手立即发射');
  canvasEl.dispatch('pointerup', { pointerId: 1, clientX: 200, clientY: 620 });
  assert.equal(elements.get('hud-hint').textContent, '按住屏幕 · 空中折跃');

  // Step 15 animation frames cleanly without runtime errors
  let t = 32;
  for (let i = 0; i < 15; i += 1) {
    t += 16.7;
    const cb = rafQueue.shift();
    assert.ok(cb, 'RAF must continue scheduling frames');
    cb(t);
  }

  // Pause & Resume
  elements.get('btn-pause').dispatch('click');
  assert.equal(elements.get('overlay-pause').hidden, false);
  elements.get('btn-resume').dispatch('click');
  assert.equal(elements.get('overlay-pause').hidden, true);

  // Sound toggle persists to localStorage
  elements.get('btn-sound').dispatch('click');
  const saved = JSON.parse(store.get('orbit_sling_state_v1'));
  assert.equal(saved.soundEnabled, false);
});
