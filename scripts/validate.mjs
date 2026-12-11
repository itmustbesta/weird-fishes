import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { colours, habitats, collections, shapes } from '../design.js';
import { normalise } from '../library.js';
import { morphology, palette, colourSimilarity, recommendations } from '../visual.js';
import { russian } from '../translations.js';

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url));
const json = async (path) => JSON.parse((await read(path)).toString().replace(/^\uFEFF/, ''));
const fish = await json('data/catalog.json');
const primary = await json('data/primary-colours.json');
const credits = await json('data/image-credits.json');
const manifest = await json('data/photos.json');
const ids = new Set(fish.map((item) => item.id));
const names = new Set(fish.map((item) => item.scientific));
const files = new Set();
const originals = new Set();
const groups = new Set(collections.map((group) => group.id));
const licences = /^(Public domain|CC0|CC BY(?:-SA)? [1-4]\.\d)$/i;
const open = /creativecommons\.org\/(licenses\/by\/4\.0|publicdomain\/zero\/1\.0)/;
const classifiedTraits = Object.values(morphology).flat();
assert.deepEqual(classifiedTraits.sort(), Object.keys(shapes).sort(), 'Each trait has one group');
assert(Object.keys(morphology).every((label) => russian[label]));
assert(Object.keys(primary).every((id) => ids.has(id)), 'Primary colours refer to current species');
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
  assert(/[А-Яа-яЁё]/.test(item.ru.name), `${id} has a Russian name`);
  assert.deepEqual(Object.keys(item.ru), ['name', 'geography', 'headline', 'description', 'facts', 'depth']);
  assert(
    [item.ru.geography, item.ru.headline, item.ru.description, ...item.ru.facts]
      .every((text) => /[А-Яа-яЁё]/.test(text)) &&
      item.facts.length === item.ru.facts.length &&
      Boolean(item.depth) === Boolean(item.ru.depth) &&
      !item.depth?.includes('?'),
    `${id} has a complete translation and a valid depth label`,
  );
  assert(Object.hasOwn(russian, item.size.measure), `${id} uses a translated size metric`);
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
  assert.deepEqual(item.primaryColors, primary[id] ?? []);
  assert.equal(new Set(item.colors).size, item.colors.length);
  assert.equal(new Set(item.primaryColors).size, item.primaryColors.length);
  assert(item.primaryColors.every((colour) => item.colors.includes(colour)), id + ' has valid primary colours');
  assert.equal(colourSimilarity(palette(item), palette(item)), 1);
  const related = recommendations(item, fish);
  assert(related.every(({ fish, reason }) => fish.id !== id && ids.has(fish.id) && russian[reason]));
  assert.equal(new Set(related.map(({ fish }) => fish.id)).size, related.length);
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
    assert(!originals.has(image.source), `${id} uses a distinct original image`);
    originals.add(image.source);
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
  if (group.order) {
    const members = fish.filter((item) => item.collections.includes(group.id)).map((item) => item.id);
    assert.deepEqual([...group.order].sort(), members.sort(), group.id + ' orders its members exactly once');
  }
  for (const locale of ['ru', 'en']) {
    assert(group[locale].name && group[locale].description, `${group.id} has ${locale} copy`);
  }
  assert(
    fish.some((item) => item.id === group.cover && item.collections.includes(group.id)),
    `${group.id} has a cover from its own collection`,
  );
}
for (const label of [...habitats, ...Object.keys(shapes),
  ...Object.keys(colours).map((colour) => colour[0].toUpperCase() + colour.slice(1))]) {
  assert(russian[label], `${label} has a Russian filter label`);
}
const plan = (await read('data/expansion-plan.txt')).toString().trim().split('\n')
  .map((row) => row.split('|'));
assert.equal(new Set(plan.map(([id]) => id)).size, plan.length, 'Unique planned IDs');
assert.equal(new Set(plan.map(([, scientific]) => scientific)).size, plan.length, 'Unique planned names');
for (const [id, scientific, article] of plan) {
  // An admitted candidate may be retained in the plan with its original number.
  assert(/^\d{3,}$/.test(id) && Number(id) > 30);
  const published = fish.find((item) => item.id === id);
  assert(!published || [published.scientific, ...published.aliases].includes(scientific));
  assert(!fish.some((item) => item.id !== id && [item.scientific, ...item.aliases].includes(scientific)));
  assert(article);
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
