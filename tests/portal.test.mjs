import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORTAL_INDEX = path.join(ROOT_DIR, 'index.html');
const BUNNY_INDEX = path.join(ROOT_DIR, 'funny-bunny', 'index.html');
const DICE_INDEX = path.join(ROOT_DIR, 'dice', 'index.html');

const ORBIT_INDEX = path.join(ROOT_DIR, 'orbit-sling', 'index.html');
const MEMORY_INDEX = path.join(ROOT_DIR, 'memory-match', 'index.html');
const MISSING_INDEX = path.join(ROOT_DIR, 'whats-missing', 'index.html');
const TRAIN_INDEX = path.join(ROOT_DIR, 'pattern-train', 'index.html');
const LISTEN_INDEX = path.join(ROOT_DIR, 'listen-qa', 'index.html');
const SCHULTE_INDEX = path.join(ROOT_DIR, 'schulte-grid', 'index.html');
const README_PATH = path.join(ROOT_DIR, 'README.md');

test('test_portal_and_subproject_entry_files_exist', () => {
  assert.ok(fs.existsSync(PORTAL_INDEX), 'good-idea/index.html must exist');
  assert.ok(fs.existsSync(BUNNY_INDEX), 'good-idea/funny-bunny/index.html must exist');
  assert.ok(fs.existsSync(DICE_INDEX), 'good-idea/dice/index.html must exist');
  assert.ok(fs.existsSync(ORBIT_INDEX), 'good-idea/orbit-sling/index.html must exist');
  assert.ok(fs.existsSync(MEMORY_INDEX), 'good-idea/memory-match/index.html must exist');
  assert.ok(fs.existsSync(MISSING_INDEX), 'good-idea/whats-missing/index.html must exist');
  assert.ok(fs.existsSync(TRAIN_INDEX), 'good-idea/pattern-train/index.html must exist');
  assert.ok(fs.existsSync(LISTEN_INDEX), 'good-idea/listen-qa/index.html must exist');
  assert.ok(fs.existsSync(SCHULTE_INDEX), 'good-idea/schulte-grid/index.html must exist');
});

test('test_portal_uses_relative_subproject_links_and_zero_external_urls', () => {
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'portal index.html must contain zero external URLs');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'portal must not load external scripts');
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'portal must not load external CSS');
  assert.ok(html.includes('viewport-fit=cover'), 'portal must declare mobile viewport-fit=cover');
  assert.ok(
    /href=["']\.\/funny-bunny\/["']/.test(html),
    'portal must link to ./funny-bunny/ using a relative path (no leading slash) for GitHub Pages subpath compatibility'
  );
  assert.ok(
    /href=["']\.\/dice\/["']/.test(html),
    'portal must link to ./dice/ using a relative path (no leading slash) for GitHub Pages subpath compatibility'
  );
  assert.equal(
    /href=["']\/funny-bunny/.test(html),
    false,
    'portal must not use root-relative /funny-bunny link that breaks on /good-idea/ subpath'
  );
  assert.equal(
    /href=["']\/dice/.test(html),
    false,
    'portal must not use root-relative /dice link that breaks on /good-idea/ subpath'
  );
  assert.ok(html.includes('兔子陷阱'), 'portal must display Funny Bunny project title');
  assert.ok(html.includes('掷骰子'), 'portal must display Dice project title');
});

test('test_funny_bunny_subproject_is_standalone_single_file', () => {
  const html = fs.readFileSync(BUNNY_INDEX, 'utf8');
  const withoutXmlns = html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
  assert.equal(/https?:\/\//i.test(withoutXmlns), false, 'funny-bunny/index.html must contain zero external URLs');
  assert.ok(html.includes('FunnyBunnyDeck'), 'funny-bunny/index.html must include deck engine');
  assert.ok(html.includes('data:image/webp;base64,'), 'funny-bunny/index.html must include HD embedded card artwork');
});

test('test_portal_comments_out_orbit_sling_and_updates_active_count', () => {
  assert.ok(fs.existsSync(ORBIT_INDEX), 'good-idea/orbit-sling/index.html must exist');
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  const activeHtml = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(
    /href=["']\.\/orbit-sling\/["']/.test(activeHtml),
    false,
    'orbit-sling card must be commented out from active portal markup'
  );
  assert.equal(
    activeHtml.includes('星轨跃迁'),
    false,
    'orbit-sling title must not appear outside HTML comments on portal'
  );
  assert.ok(
    /<!--[\s\S]*?href=["']\.\/orbit-sling\/["'][\s\S]*?-->/.test(html),
    'orbit-sling card markup must be preserved inside an HTML comment'
  );
});

test('test_portal_registers_kids_games_and_updates_count_and_readme', () => {
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  const readme = fs.readFileSync(README_PATH, 'utf8');

  const activeCards = html.replace(/<!--[\s\S]*?-->/g, '').match(/<a class="project-card"/g);
  assert.equal(activeCards.length, 16, 'portal must list all active tools');
  assert.ok(html.includes(`已上线 ${activeCards.length} 个小工具`), 'portal count-pill must match the active tool count');

  const kidsGames = [
    { slug: 'memory-match', title: '动物翻翻乐', file: MEMORY_INDEX },
    { slug: 'whats-missing', title: '少了一个魔术盒', file: MISSING_INDEX },
    { slug: 'pattern-train', title: '规律小火车', file: TRAIN_INDEX },
    { slug: 'listen-qa', title: '听句答一答', file: LISTEN_INDEX },
    { slug: 'schulte-grid', title: '舒尔特方格', file: SCHULTE_INDEX },
    { slug: 'eagle-eye', title: '火眼金睛', file: path.join(ROOT_DIR, 'eagle-eye', 'index.html') },
    { slug: 'reverse', title: '反着来', file: path.join(ROOT_DIR, 'reverse', 'index.html') },
    { slug: 'music-memory', title: '音乐记忆大师', file: path.join(ROOT_DIR, 'music-memory', 'index.html') },
    { slug: 'mouse-maze', title: '小鼠走迷宫', file: path.join(ROOT_DIR, 'mouse-maze', 'index.html') },
    { slug: 'little-coder', title: '小小程序员', file: path.join(ROOT_DIR, 'little-coder', 'index.html') },
    { slug: 'mini-market', title: '小小超市', file: path.join(ROOT_DIR, 'mini-market', 'index.html') },
    { slug: 'traffic', title: '交通大营救', file: path.join(ROOT_DIR, 'traffic', 'index.html') },
    { slug: 'tangram', title: '七巧板', file: path.join(ROOT_DIR, 'tangram', 'index.html') },
    { slug: 'kids-encyclopedia', title: '口袋儿童百科', file: path.join(ROOT_DIR, 'kids-encyclopedia', 'index.html') },
  ];

  for (const game of kidsGames) {
    const relPattern = new RegExp(`href=["']\\./${game.slug}/["']`);
    const rootPattern = new RegExp(`href=["']/${game.slug}`);
    assert.ok(relPattern.test(html), `portal must link to ./${game.slug}/`);
    assert.equal(rootPattern.test(html), false, `portal must not use root-relative /${game.slug}`);
    assert.ok(html.includes(game.title), `portal must display ${game.title}`);
    assert.ok(readme.includes(`${game.slug}/`), `README.md must document ${game.slug}/`);

    const subHtml = fs.readFileSync(game.file, 'utf8');
    const withoutXmlns = subHtml.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
    assert.equal(/https?:\/\//i.test(withoutXmlns), false, `${game.slug}/index.html must contain zero external URLs`);
  }
});

test('test_portal_supports_ipad_landscape_three_column_layout', () => {
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'index.html must contain inline style block');
  const css = styleMatch[1];

  const ipadMedia = '@media (orientation: landscape) and (min-width: 900px) and (min-height: 540px)';
  assert.ok(css.includes(ipadMedia), 'portal must define iPad landscape breakpoint with min-height: 540px guard');
  const afterBreakpoint = css.slice(css.indexOf(ipadMedia));
  assert.match(afterBreakpoint, /max-width:\s*1120px/, 'portal must widen .page-shell to 1120px on iPad landscape');
  assert.match(afterBreakpoint, /repeat\(3,\s*minmax\(0,\s*1fr\)\)/, 'portal must switch .projects-grid to 3 columns');
  assert.match(afterBreakpoint, /\.placeholder-card[\s\S]*?grid-column:\s*1\s*\/\s*-1/, 'placeholder card must span full row');
});

test('test_funny_bunny_supports_tablet_and_ipad_landscape_layout', () => {
  const html = fs.readFileSync(BUNNY_INDEX, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'funny-bunny/index.html must contain inline style block');
  const css = styleMatch[1];

  const splitMedia = '@media (min-width: 600px) and (min-height: 620px)';
  const ipadMedia = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 540px)';
  assert.ok(css.includes(splitMedia), 'funny-bunny must include tablet portrait/split breakpoint');
  assert.ok(css.includes(ipadMedia), 'funny-bunny must include iPad landscape breakpoint with min-height: 540px');
  assert.ok(css.indexOf(ipadMedia) > css.indexOf(splitMedia), 'iPad landscape rules must cascade after tablet split rules');

  const afterSplit = css.slice(css.indexOf(splitMedia), css.indexOf(ipadMedia));
  assert.match(afterSplit, /max-width:\s*580px/, 'tablet portrait/split must widen .app-shell to 580px');

  const afterIpad = css.slice(css.indexOf(ipadMedia));
  assert.match(afterIpad, /max-width:\s*680px/, 'iPad landscape must widen .app-shell to 680px');
  assert.match(afterIpad, /520px/, 'iPad landscape must raise .card-button cap to 520px');
  assert.match(afterIpad, /\.modal-panel[\s\S]*?max-width:\s*420px/, 'iPad landscape must widen .modal-panel to 420px');

  const phoneLandscapeMedia = '@media (orientation: landscape) and (max-height: 500px)';
  assert.ok(css.includes(phoneLandscapeMedia), 'funny-bunny must include compact phone-landscape breakpoint for 844x390');
  const afterPhoneLandscape = css.slice(css.indexOf(phoneLandscapeMedia), css.indexOf(splitMedia));
  assert.match(afterPhoneLandscape, /\.card-caption[\s\S]*?flex-wrap:\s*nowrap/, 'phone landscape must keep card caption on a single line');
  assert.match(afterPhoneLandscape, /\.card-sub-text[\s\S]*?white-space:\s*nowrap/, 'phone landscape must prevent sub-text wrapping');
});

test('test_funny_bunny_help_modal_markup_and_controller', () => {
  const html = fs.readFileSync(BUNNY_INDEX, 'utf8');
  assert.ok(html.includes('id="btn-help"'), 'funny-bunny must include #btn-help button');
  assert.ok(html.includes('id="modal-help"'), 'funny-bunny must include #modal-help dialog');
  assert.ok(html.includes('id="btn-help-close"'), 'funny-bunny must include #btn-help-close button');
  assert.match(html, /id="modal-help"[^>]*role="dialog"[^>]*aria-modal="true"/, '#modal-help must be an accessible modal dialog');
  assert.match(html, /@media \(max-width:\s*420px\)[\s\S]*?\.icon-btn[\s\S]*?width:\s*34px/, 'narrow screens must shrink topbar icon buttons to fit 4 buttons');
  assert.match(html, /@media \(max-width:\s*420px\)[\s\S]*?\.status-pill[\s\S]*?white-space:\s*nowrap/, 'narrow screens must keep funny-bunny status pill on a single line');
  assert.match(html, /\.modal-panel[\s\S]*?overflow-y:\s*auto/, 'modal panel must allow scrolling on short landscape viewports');
  assert.ok(html.includes('1步 / 2步 / 3步') && html.includes('萝卜卡牌'), 'funny-bunny help copy must describe card types');
  assert.ok(html.includes('openHelp') && html.includes('closeHelp'), 'FunnyBunnyApp controller must expose openHelp and closeHelp');
});


test('test_portal_cards_reflect_upgraded_difficulty_and_scoring', () => {
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  assert.equal(html.includes('2×3 到 4×4'), false, 'portal must no longer show outdated 2×3 到 4×4 copy');
  const memoryCard = html.match(/<a class="project-card" href="\.\/memory-match\/">[\s\S]*?<\/a>/)?.[0];
  assert.ok(memoryCard?.includes('4×4 到 4×6'), 'memory-match card must advertise 4×4 到 4×6 difficulty range');
  assert.doesNotMatch(memoryCard, /积分|连击|加分|扣分/);
  assert.ok(html.includes('连对加分、选错扣分'), 'pattern-train card must describe its scoring');
  assert.ok(html.includes('6～10') && html.includes('3～6 选 1'), 'whats-missing card must describe 6~10 items and 3~6 choices');
  assert.ok(html.includes('双属性'), 'pattern-train card must mention 双属性 inference challenge');
});
