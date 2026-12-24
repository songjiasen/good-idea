import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep the page's local cover catalog in sync without rebuilding its content.
const directory = path.dirname(fileURLToPath(import.meta.url));
const pagePath = path.join(directory, 'index.html');
const html = fs.readFileSync(pagePath, 'utf8');
const entriesMatch = html.match(/^[ \t]*var ENTRIES = (\[[^\n]*\]);$/m);
if (!entriesMatch) throw new Error('Could not find the encyclopedia entries in index.html');

const entries = JSON.parse(entriesMatch[1]);
const validIds = new Set(entries.map((entry) => entry.id));
const coverDir = path.join(directory, 'images');
const thumbDir = path.join(directory, 'thumbnails');
const ids = fs.readdirSync(coverDir)
  .filter((file) => file.endsWith('.webp'))
  .map((file) => file.slice(0, -5))
  .sort();

for (const id of ids) {
  if (!validIds.has(id)) throw new Error(`Image does not match an entry: ${id}.webp`);
}

const covers = Object.fromEntries(ids.map((id) => [id, `images/${id}.webp`]));
const thumbnails = Object.fromEntries(ids
  .filter((id) => fs.existsSync(path.join(thumbDir, `${id}.webp`)))
  .map((id) => [id, `thumbnails/${id}.webp`]));
const coverLine = `      var COVER_PHOTOS = ${JSON.stringify(covers)};`;
const thumbLine = `      var COVER_THUMBNAILS = ${JSON.stringify(thumbnails)};`;
const coverPattern = /^[ \t]*var COVER_PHOTOS = [^\n]*;$/m;
const thumbPattern = /^[ \t]*var COVER_THUMBNAILS = [^\n]*;$/m;
if (!coverPattern.test(html)) throw new Error('Could not find COVER_PHOTOS in index.html');

let updated = html.replace(coverPattern, coverLine);
if (thumbPattern.test(updated)) {
  updated = updated.replace(thumbPattern, thumbLine);
} else {
  updated = updated.replace(coverLine, `${coverLine}\n${thumbLine}`);
}

if (process.argv.includes('--check')) {
  if (updated !== html) throw new Error('Cover catalog is out of date; run node kids-encyclopedia/update-covers.mjs');
} else if (updated !== html) {
  fs.writeFileSync(pagePath, updated);
}
console.log(`${ids.length} covers, ${Object.keys(thumbnails).length} thumbnails`);
