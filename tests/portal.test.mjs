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

  assert.ok(html.includes('已上线 6 个小工具'), 'portal count-pill must reflect the 6 active tools');

  const kidsGames = [
    { slug: 'memory-match', title: '动物翻翻乐', file: MEMORY_INDEX },
    { slug: 'whats-missing', title: '少了一个魔术盒', file: MISSING_INDEX },
    { slug: 'pattern-train', title: '规律小火车', file: TRAIN_INDEX },
    { slug: 'listen-qa', title: '听句答一答', file: LISTEN_INDEX },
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
