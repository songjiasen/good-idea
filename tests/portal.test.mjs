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

test('test_portal_and_subproject_entry_files_exist', () => {
  assert.ok(fs.existsSync(PORTAL_INDEX), 'good-idea/index.html must exist');
  assert.ok(fs.existsSync(BUNNY_INDEX), 'good-idea/funny-bunny/index.html must exist');
  assert.ok(fs.existsSync(DICE_INDEX), 'good-idea/dice/index.html must exist');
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

test('test_portal_registers_orbit_sling_with_relative_link_and_zero_external_urls', () => {
  const ORBIT_INDEX = path.join(ROOT_DIR, 'orbit-sling', 'index.html');
  assert.ok(fs.existsSync(ORBIT_INDEX), 'good-idea/orbit-sling/index.html must exist');
  const html = fs.readFileSync(PORTAL_INDEX, 'utf8');
  assert.ok(
    /href=["']\.\/orbit-sling\/["']/.test(html),
    'portal must link to ./orbit-sling/ using a relative path for GitHub Pages subpath compatibility'
  );
  assert.equal(
    /href=["']\/orbit-sling/.test(html),
    false,
    'portal must not use root-relative /orbit-sling link'
  );
  assert.ok(html.includes('星轨跃迁'), 'portal must display Orbit Sling project title');
});
