import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { colours, habitats, collections, shapes } from '../design.js';
import { normalise } from '../library.js';

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url));
const json = async (path) => JSON.parse((await read(path)).toString().replace(/^\uFEFF/, ''));
const fish = await json('data/catalog.json');
const credits = await json('data/image-credits.json');
const manifest = await json('data/photos.json');
const ids = new Set(fish.map((item) => item.id));
const names = new Set(fish.map((item) => item.scientific));
const files = new Set();
const groups = new Set(collections.map((group) => group.id));
const licences = /^(Public domain|CC0|CC BY(?:-SA)? [1-4]\.\d)$/i;
const open = /creativecommons\.org\/(licenses\/by\/4\.0|publicdomain\/zero\/1\.0)/;
assert.equal(ids.size, fish.length, 'Unique IDs');
assert.equal(names.size, fish.length, 'Unique scientific names');
assert(fish.length >= 30, 'At least the launch catalogue is present');
for (const item of fish) {
  const { id } = item;
  assert(/^\d{3,}$/.test(id) && item.number === id, `${id} has a permanent catalogue number`);
  assert(
    item.name && item.scientific && item.headline && item.description && item.geography,
    `${id} has editorial content`,
  );
  assert(
    item.taxonomy.family && item.taxonomy.genus && item.facts.length >= 2,
    `${id} has taxonomy and at least two facts`,
  );
  assert(
    Number.isFinite(item.size.cm) && item.size.cm > 0 && item.size.measure,
    `${id} labels the size metric`,
  );
  assert(habitats.includes(item.habitat), `${id} uses a known habitat`);
  assert(
    item.colors.length && item.colors.every((key) => Object.hasOwn(colours, key)),
    `${id} uses known colours`,
  );
  assert(
    item.traits.length && item.traits.every((key) => Object.hasOwn(shapes, key)),
    `${id} uses known traits`,
  );
  assert(
    item.collections.every((group) => groups.has(group)),
    `${id} uses known collections`,
  );
  assert(
    item.sources.length >= 2 && item.sources.every((source) => source.url.startsWith('https://')),
    `${id} includes source links`,
  );
  assert(item.images.length, `${id} has a primary image`);
  assert.deepEqual(item.images, credits[id]);
  assert.deepEqual(
    item.images.map((image) => image.title),
    manifest[id],
  );
  for (const image of item.images) {
    assert(
      image.author &&
        licences.test(image.license) &&
        /^https?:/.test(image.licenseUrl) &&
        image.source.startsWith('https://commons.wikimedia.org/'),
      `${id} has per-file attribution`,
    );
    assert(
      ['Photograph', 'Illustration'].includes(image.kind) &&
        image.previewWidth > 0 &&
        image.width >= image.previewWidth,
      `${id} has correct media metadata`,
    );
    for (const path of [image.path, image.preview]) {
      assert(
        path.startsWith('assets/fish/') && !path.includes('..') && !files.has(path),
        `${id} uses unique local media`,
      );
      const image = await read(path);
      assert(
        image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP',
        `${path} is a WebP`,
      );
      files.add(path);
    }
  }
  for (const point of item.observations) {
    assert(
      Number.isInteger(point.id) &&
        Math.abs(point.lon) <= 180 &&
        Math.abs(point.lat) <= 90 &&
        open.test(point.license) &&
        point.dataset,
      `${id} has attributable open observation data`,
    );
  }
}
for (const group of collections) {
  assert(
    fish.some((item) => item.id === group.cover && item.collections.includes(group.id)),
    `${group.id} has a cover from its own collection`,
  );
}
const world = await json('data/world.json');
assert(/^M[-\d., zM]+z$/.test(world), 'World map contains only SVG path coordinates');
const migrated = normalise(
  { version: 0, favorites: ['001', '001'], top: ['002'], notes: { '001': 'A note' }, collections: [] },
  ids,
);
assert.equal(migrated.version, 1);
assert.deepEqual(migrated.favourites, ['001']);
assert.deepEqual(migrated.top, ['002']);
assert.equal(migrated.notes['001'], 'A note');
assert.throws(() => normalise({ ...migrated, version: 2 }, ids));
console.log(
  `Verified ${fish.length} species, ${files.size / 2} credited images, ${fish.filter((item) => item.observations.length).length} sighting maps and the library migration.`,
);
