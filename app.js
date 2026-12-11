import { colours, habitats, shapes, collections, paths } from './design.js?v=3.1';
import { createLibrary, normalise } from './library.js';
import { language, number, setLanguage, t } from './i18n.js?v=3.1';

import { morphology, palette, colourSimilarity, recommendations } from './visual.js?v=3.1';

const main = document.querySelector('#content');
const header = document.querySelector('#header');
const footer = document.querySelector('#footer');
const dialog = document.querySelector('#modal');
const fileInput = document.querySelector('#backup-file');
const toast = document.querySelector('#status');
const attr = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const silhouette = (name) =>
  `<svg class="silhouette" viewBox="0 0 68 44" aria-hidden="true"><path d="${shapes[name]}"/></svg>`;
const link = (href, label, arrow = 'arrow') =>
  `<a class="text-link" href="${href}">${label}${icon(arrow)}</a>`;
const external = (url, label) =>
  `<a href="${attr(url)}" target="_blank" rel="noopener noreferrer">${attr(label)}</a>`;
const action = (name, label, extra = '', kind = '') =>
  `<button type="button" class="button ${kind}" data-action="${name}" ${extra}>${label}</button>`;
const iconAction = (name, label, glyph, extra = '') =>
  `<button type="button" class="icon-button" data-action="${name}" aria-label="${attr(label)}" title="${attr(label)}" ${extra}>${icon(glyph)}</button>`;
const brand = `<a class="brand" href="#/discover">${icon('logo')}<span class="wordmark">weird fishes.</span></a>`;
const fishLink = (id) => `#/fish/${id}`;
const collectionLink = (id) => `#/collections/${id}`;
const userLink = (id) => `#/my-fishes/${id}`;
const dataAttrs = (id, index) =>
  `data-id="${attr(id)}"${index === undefined ? '' : ` data-index="${index}"`}`;
const ordinal = (fish) => t('No. {number}', { number: fish.number });
const scientific = (fish) => `<p class="scientific"><i>${attr(fish.scientific)}</i></p>`;
const keyName = (list, key) => `data-key="${list}" data-value="${attr(key)}"`;
const pageHead = (title, label, description = '') =>
  `<header class="page-head"><p class="eyebrow">${label}</p><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</header>`;
const intro = (title, label, extra = '') =>
  `<header class="section-heading"><div>${label ? `<p class="eyebrow">${label}</p>` : ''}<h2>${title}</h2></div>${extra}</header>`;
const empty = (title, description = '', extra = '') =>
  `<div class="empty"><h3>${title}</h3>${description ? `<p>${description}</p>` : ''}${extra}</div>`;
const option = (value, label, selected) =>
  `<option value="${attr(value)}"${value === selected ? ' selected' : ''}>${attr(label)}</option>`;
const image = (fish, index = 0, priority = false) => {
  const file = fish?.images[index];
  if (!file) return `<div class="image-missing">${t('No licensed image available')}</div>`;
  const variants =
    file.previewWidth < file.width
      ? `srcset="${attr(file.preview)} ${file.previewWidth}w, ${attr(file.path)} ${file.width}w"`
      : '';
  return `<img class="fish-image${file.kind === 'Illustration' ? ' image-illustration' : ''}" src="${attr(file.path)}" ${variants} sizes="${priority ? '(max-width: 740px) 100vw, 65vw' : '(max-width: 740px) 48vw, 30vw'}" width="${file.width}" height="${file.height}" alt="${attr(file.kind === 'Illustration' ? `${fish.name} · ${t('Scientific illustration')}` : fish.name)}" decoding="async" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
};

let sourceCatalog = [];
let catalog = [];
let byId;
let library;
let route = { page: 'discover', id: '', params: new URLSearchParams() };
let filters;
const resultBatch = 36;
let visibleResults = resultBatch;
let world = '';
let toastTimer;
let importDraft;
let collectionMode;
let currentFeature;
let catalogPosition;

function state() {
  return library.value;
}
function setStatus(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = '';
  }, 3800);
}

function apply(change, message, replacement) {
  const origin = document.activeElement;
  const descriptor = origin?.dataset.action ? { ...origin.dataset } : null;
  const dialogOpen = dialog.open;
  library.save(change, replacement);
  if (dialogOpen) dialog.close();
  const returnControl = dialogOpen ? document.activeElement?.dataset : null;
  if (route.page === 'species' || route.page === 'explore') refreshResults();
  else renderPage();
  const restore = returnControl?.action ? { ...returnControl } : descriptor;
  if (restore) {
    delete restore.index;
    const matching = [...main.querySelectorAll('[data-action]')].find((button) =>
      Object.entries(restore).every(([key, value]) => button.dataset[key] === value),
    );
    if (matching && !matching.disabled) matching.focus({ preventScroll: true });
    else if (restore.id)
      [...main.querySelectorAll('button[data-id]')]
        .find((button) => button.dataset.id === restore.id && !button.disabled)
        ?.focus({ preventScroll: true });
  }
  setStatus(message);
}

function favouriteLabel(fish, saved) {
  return t(saved ? 'Remove {name} from favourites' : 'Add {name} to favourites', { name: fish.name });
}

function card(fish, reason = '') {
  const saved = state().favourites.includes(fish.id);
  return `<article class="fish-card"><a href="${fishLink(fish.id)}"><div class="image-wrap">${image(fish)}</div><div class="card-copy"><p class="index">${ordinal(fish)}</p><h3>${attr(fish.name)}</h3>${scientific(fish)}${reason ? `<p class="recommendation-reason micro">${t(reason)}</p>` : ''}</div></a>${iconAction('favourite', favouriteLabel(fish, saved), 'heart', `${dataAttrs(fish.id)} aria-pressed="${saved}"`)}</article>`;
}

function grid(fish) {
  return `<div class="fish-grid">${fish.map((item) => card(item)).join('')}</div>`;
}
function collectionCard(group, type = 'editorial') {
  const entries =
    type === 'editorial'
      ? catalog.filter((fish) => fish.collections.includes(group.id)).map((fish) => fish.id)
      : group.items;
  const cover = byId.get(group.cover) ?? byId.get(entries[0]);
  const description = type === 'editorial' ? group[language].description : group.description;
  return `<article class="collection-card"><a href="${type === 'editorial' ? collectionLink(group.id) : userLink(group.id)}"><div class="image-wrap">${cover ? image(cover) : `<div class="image-missing">${t('Choose a fish for the cover')}</div>`}</div><div class="collection-copy"><p class="index">${t('{count} species', { count: number(entries.length) })}</p><h3>${attr(type === 'editorial' ? group[language].name : group.title)}</h3>${description ? `<p>${attr(description)}</p>` : ''}</div></a></article>`;
}

function editorialEntries(group) {
  const members = catalog.filter((fish) => fish.collections.includes(group.id));
  const order = new Map((group.order ?? []).map((id, index) => [id, index]));
  return members.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
}

function dayIndex() {
  const today = new Date();
  const calendarDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((calendarDay - Date.UTC(2026, 11, 10)) / 86400000);
}

function featured() {
  return catalog.at(dayIndex() % catalog.length);
}

function editorialRotation() {
  const offset = (Math.floor(dayIndex() / 7) % collections.length + collections.length) % collections.length;
  return [...collections.slice(offset), ...collections.slice(0, offset)];
}

function discover() {
  const fish = featured();
  currentFeature = fish.id;
  const photo = fish.images[0];
  return `<div class="shell"><section class="masthead" aria-label="Weird Fishes"><div><p class="eyebrow">${t('An independent field guide')}</p><p class="tagline">${t('An appreciation of fish.').replace(/ (\S+)$/, '&nbsp;$1')}</p></div><div class="masthead-aside"><span class="micro">${t('The field guide · Vol. 01')}</span><p>${t('A collection of remarkable fish for the aesthetically curious.')}</p></div></section>
  <section class="hero" aria-labelledby="featured-name"><div class="hero-copy"><div class="hero-meta"><span class="eyebrow">${t('Featured species')}</span><span class="index">${ordinal(fish)}</span></div><h1 id="featured-name"${fish.name.length > 18 ? ' class="long-name"' : ''}>${attr(fish.name)}</h1>${scientific(fish)}<p class="hero-deck">${attr(fish.headline)} ${attr(fish.description.split('. ')[0].replace(/\.$/, ''))}.</p><a class="button primary" href="${fishLink(fish.id)}">${t('View species')} ${icon('arrow')}</a></div><figure class="hero-figure"><a href="${fishLink(fish.id)}" aria-label="${attr(t('Open dossier: {name}', { name: fish.name }))}">${image(fish, 0, true)}</a><span class="hero-corner">${icon('diagonal')}</span>${photo ? `<figcaption>${photo.kind === 'Illustration' ? `${t('Illustration')} · ` : ''}${external(photo.source, photo.author)}</figcaption>` : ''}</figure></section>
  <div class="after-hero"><span class="micro">${t('{count} species in the field guide', { count: number(catalog.length) })}</span><button class="text-link" type="button" data-action="surprise">${icon('shuffle')} ${t('Surprise me')}</button></div>
  <section class="section" id="editorial">${intro(t('Curated collections'), t('From the editors'), link('#/species', t('Browse all species')))}<div class="collection-grid">${editorialRotation().map((group) => collectionCard(group)).join('')}</div></section>
  <section class="editorial-grid section" aria-label="${attr(t('Ways to explore'))}"><article class="editorial-card"><p class="eyebrow">${t('Fish Spectrum')}</p><h2>${t('Find your colour.')}</h2><div class="swatches" aria-hidden="true">${Object.values(
    colours,
  )
    .slice(0, 7)
    .map((colour) => `<span style="--swatch:${colour}"></span>`)
    .join(
      '',
    )}</div>${link('#/explore', t('Explore by colour'))}</article><article class="editorial-card"><p class="eyebrow">${t('Morphology')}</p><h2>${t('Strange shapes.')}</h2><div class="silhouettes" aria-hidden="true">${['Rounded', 'Angular', 'Ribbon-like', 'Wing-like fins'].map(silhouette).join('')}</div>${link('#/explore?view=shape', t('Explore by shape'))}</article></section></div>`;
}

function readFilters(params) {
  return {
    q: params.get('q') ?? '',
    habitat: habitats.includes(params.get('habitat')) ? params.get('habitat') : '',
    sort: ['az', 'za', 'small', 'large'].includes(params.get('sort')) ? params.get('sort') : '',
    paletteId: byId.has(params.get('palette')) ? params.get('palette') : '',
    primary: params.get('primary') === '1',
    colour: new Set(params.getAll('colour').filter((key) => Object.hasOwn(colours, key))),
    shape: new Set(params.getAll('shape').filter((key) => Object.hasOwn(shapes, key))),
  };
}

function syncFilters() {
  visibleResults = resultBatch;
  const next = new URLSearchParams();
  if (route.params.get('view') === 'shape') next.set('view', 'shape');
  for (const key of ['q', 'habitat', 'sort']) if (filters[key]) next.set(key, filters[key]);
  if (filters.paletteId) next.set('palette', filters.paletteId);
  if (filters.primary) next.set('primary', '1');
  for (const key of ['colour', 'shape']) for (const value of filters[key]) next.append(key, value);
  history.replaceState(null, '', `#/${route.page}${next.size ? `?${next}` : ''}`);
  route.params = next;
}

function filterTokens(key, selected, type, fromProfile = false) {
  return key
    .map((name) => {
      const graphic =
        type === 'colour' ? `<span class="dot" style="--swatch:${colours[name]}"></span>` : silhouette(name);
      if (fromProfile)
        return `<a class="token" href="#/explore?${type}=${encodeURIComponent(name)}">${type === 'colour' ? graphic : ''}${attr(t(name[0].toUpperCase() + name.slice(1)))}</a>`;
      return `<button type="button" class="token ${type === 'shape' ? 'shape-button' : ''}" data-action="filter" ${keyName(type, name)} aria-pressed="${selected.has(name)}">${graphic}${attr(t(name[0].toUpperCase() + name.slice(1)))}</button>`;
    })
    .join('');
}

function catalogPage(explore) {
  const reference = byId.get(filters.paletteId);
  const paletteFilter = reference
    ? `<div class="actions result-count"><span>${attr(t('Palette similar to {name}', { name: reference.name }))}</span>${action('clear-palette', t('Clear palette'))}</div>`
    : '';
  const shapeGroups = Object.entries(morphology).map(([label, entries]) =>
    `<fieldset class="morphology-group"><legend class="micro">${t(label)}</legend><div class="tokens">${filterTokens(entries, filters.shape, 'shape')}</div></fieldset>`
  ).join('');
  return `<div class="shell">${explore ? pageHead(t('Explore'), t('Spectrum & morphology'), t('Follow a colour or a shape through the catalogue. Choose several to narrow your search.')) : pageHead(t('Species'), t('The catalogue'), t('Search the field guide by common or scientific name, habitat, colour and shape.'))}
  <section class="filter-panel" aria-label="${attr(t('Filter species'))}"><div class="filter-row">
  <label class="field grow">${t('Search species')}<input type="search" id="species-query" value="${attr(filters.q)}" placeholder="${attr(t('Name or scientific name'))}" autocomplete="off"></label>
  <label class="field">${t('Habitat')}<select id="species-habitat" aria-label="${attr(t('Habitat'))}">${option('', t('All habitats'), filters.habitat)}${habitats.map((habitat) => option(habitat, t(habitat), filters.habitat)).join('')}</select></label>
  <label class="field">${t('Sort by')}<select id="species-sort" aria-label="${attr(t('Sort by'))}">${[
    ['', t(reference ? 'Palette similarity' : 'Catalogue number')],
    ['az', t('Name A–Z')],
    ['za', t('Name Z–A')],
    ['small', t('Size (smallest first)')],
    ['large', t('Size (largest first)')],
  ]
    .map(([value, name]) => option(value, name, filters.sort))
    .join('')}</select></label>
  ${action('reset', t('Reset filters'))}</div>
  <details class="filter-group" ${explore || filters.colour.size || filters.paletteId || filters.primary ? 'open' : ''}><summary>${t('Fish Spectrum · Colour')}</summary><div class="tokens">${filterTokens(Object.keys(colours), filters.colour, 'colour')}</div><label class="primary-filter"><input type="checkbox" id="primary-colours" ${filters.primary ? 'checked' : ''}> ${t('Primary colours only')}</label>${paletteFilter}</details>
  <details class="filter-group" ${explore || filters.shape.size ? 'open' : ''} ${route.params.get('view') === 'shape' ? 'id="morphology"' : ''}><summary>${t('Morphology · Shape')}</summary>${shapeGroups}</details></section><p id="result-count" class="result-count micro" aria-live="polite"></p><div id="results"></div></div>`;
}

const normalizeSearch = (text) =>
  text.toLowerCase().normalize('NFC').replaceAll('ё', 'е').replace(/[-‐‑–]/g, ' ');

const searchWords = (query) => normalizeSearch(query).trim().split(/\s+/);

function matchesText(fish, words) {
  return words.every((word) => fish.searchName.includes(word));
}

function localizeCatalog() {
  catalog = sourceCatalog.map((fish) => ({
    ...fish,
    ...(language === 'ru' ? fish.ru : {}),
    searchName: normalizeSearch([fish.name, fish.ru?.name, fish.scientific, ...fish.aliases].join(' ')),
  }));
  byId = new Map(catalog.map((fish) => [fish.id, fish]));
}

function refreshResults() {
  const results = document.querySelector('#results');
  if (!results) return;
  const reference = byId.get(filters.paletteId);
  const referencePalette = reference && palette(reference);
  const words = searchWords(filters.q);
  const selectedColours = [...filters.colour];
  const selectedShapes = [...filters.shape];
  let matches = catalog.filter(
    (fish) =>
      matchesText(fish, words) &&
      (!filters.habitat || fish.habitat === filters.habitat) &&
      selectedColours.every((colour) => (filters.primary ? fish.primaryColors : fish.colors)?.includes(colour)) &&
      selectedShapes.every((shape) => fish.traits.includes(shape)),
  );
  const sorters = {
    az: (a, b) => a.name.localeCompare(b.name, language),
    za: (a, b) => b.name.localeCompare(a.name, language),
    small: (a, b) => a.size.cm - b.size.cm,
    large: (a, b) => b.size.cm - a.size.cm,
  };
  if (reference) {
    matches = matches.filter((fish) => fish !== reference)
      .map((fish) => ({ fish, score: colourSimilarity(referencePalette, palette(fish)) }))
      .filter(({ score }) => score >= 0.35)
      .sort(filters.sort ? (a, b) => sorters[filters.sort](a.fish, b.fish) : (a, b) => b.score - a.score)
      .map(({ fish }) => fish);
  } else if (filters.sort) matches.sort(sorters[filters.sort]);
  document.querySelector('#result-count').textContent = t('{count} of {total} species', { count: number(matches.length), total: number(catalog.length) });
  const more =
    matches.length > visibleResults
      ? `<div class="result-count">${action('more', t('Show more species'))}</div>`
      : '';
  results.innerHTML = matches.length
    ? grid(matches.slice(0, visibleResults)) + more
    : empty(
        t('No fish match these filters.'),
        t('Try removing a colour or shape, or clearing your search.'),
        action('reset', t('Clear filters')),
      );
}

function imageCredit(media) {
  return `${attr(t('{kind} by {author}', { kind: t(media.kind), author: media.author }))} · ${external(media.licenseUrl, media.license)} · ${external(media.source, t('Original file'))} · ${t('resized and encoded as WebP')}`;
}

function facts(fish) {
  const facts = [
    [t('Habitat'), t(fish.habitat)],
    [t('Distribution'), fish.geography],
    [t('Size'), `${number(fish.size.cm)} ${t('cm')} · ${t(fish.size.measure)}`],
    [t('Depth'), fish.depth],
  ];
  return `<section class="panel"><h2>${t('Field notes')}</h2><dl class="data-list">${facts
    .filter(([, value]) => value)
    .map(([name, value]) => `<div><dt>${name}</dt><dd>${attr(value)}</dd></div>`)
    .join(
      '',
    )}</dl><ul class="facts">${fish.facts.map((fact) => `<li>${attr(fact)}</li>`).join('')}</ul></section>`;
}

function taxonomy(fish) {
  const tree = Object.entries({ ...fish.taxonomy, species: fish.scientific });
  return `<section class="panel"><h2>${t('Taxonomy')}</h2><ol class="taxa">${tree.map(([rank, name], index) => `<li style="--level:${index}"><span>${t(rank)}</span>${attr(name)}</li>`).join('')}</ol></section>`;
}

function mapMarkup(fish) {
  return observationMap(fish) || '<span id="observation-map" hidden></span>';
}

function observationMap(fish) {
  if (!world || !fish.observations.length) return '';
  const points = fish.observations
    .map(
      (point) =>
        `<a href="https://www.gbif.org/occurrence/${point.id}" target="_blank" rel="noopener noreferrer" aria-label="${attr(t('GBIF occurrence {id}', { id: point.id }))}"><circle cx="${(point.lon + 180).toFixed(3)}" cy="${(90 - point.lat).toFixed(3)}" r="2.3"><title>${t('Occurrence {id}', { id: point.id })}</title></circle></a>`,
    )
    .join('');
  const datasets = new Map(fish.observations.map((point) => [`${point.dataset}/${point.license}`, point]));
  const credits = [...datasets.values()]
    .map(
      (point) =>
        `<li>${external(`https://www.gbif.org/dataset/${point.dataset}`, t('GBIF dataset {id}', { id: point.dataset.slice(0, 8) }))} · ${external(point.license.replace(/^http:/, 'https:'), point.license.includes('/zero/') ? 'CC0' : 'CC BY 4.0')}</li>`,
    )
    .join('');
  return `<section class="panel" id="observation-map"><h2>${t('Recorded sightings')}</h2><svg class="world-map" viewBox="0 0 360 180" aria-label="${attr(t('Map of selected observation points'))}"><path d="${world}"/>${points}</svg><p class="muted">${t('The dots mark selected observations from GBIF. See Distribution for the species’ broader geographic range.')}</p><details class="filter-group"><summary>${t('Map credits')}</summary><p>${external('https://www.naturalearthdata.com/about/terms-of-use/', t('Natural Earth · public domain base map'))}</p><ul class="credit-list">${credits}</ul></details></section>`;
}

function sizeChart(fish) {
  const human = 170;
  const max = Math.max(human, fish.size.cm);
  return `<section class="panel"><h2>${t('Sense of scale')}</h2><div class="size-chart"><div><span>${attr(fish.name)} · ${number(fish.size.cm)} ${t('cm')}</span><i style="--size:${(fish.size.cm / max) * 100}%"></i></div><div><span>${t('Human reference height')} · ${number(human)} ${t('cm')}</span><i style="--size:${(human / max) * 100}%"></i></div></div><p class="muted">${attr(t('Fish measurement: {measure}.', { measure: t(fish.size.measure) }))}</p></section>`;
}

function profilePalette(fish) {
  const shades = (colours) => filterTokens(colours, [], 'colour', true);
  const primary = fish.primaryColors ?? [];
  const secondary = fish.colors.filter((colour) => !primary.includes(colour));
  return `${primary.length ? `<h3 class="micro">${t('Primary colours')}</h3><div class="tokens">${shades(primary)}</div>` : ''}
    ${secondary.length ? `<h3 class="micro">${t(primary.length ? 'Secondary colours' : 'Colours')}</h3><div class="tokens">${shades(secondary)}</div>` : ''}
    ${link('#/explore?palette=' + fish.id, t('Find similar palettes'))}`;
}

function profile(fish) {
  const favorite = state().favourites.includes(fish.id);
  const position = state().top.indexOf(fish.id);
  const note = state().notes[fish.id];
  const shot = (index, priority = false) =>
    fish.images[index]
      ? `<button class="picture-button image-wrap" type="button" data-action="zoom" ${dataAttrs(fish.id, index)} aria-label="${attr(t('Enlarge image {index}: {name}', { name: fish.name, index: index + 1 }))}">${image(fish, index, priority)}${icon('zoom')}</button>`
      : `<div class="image-wrap">${image(fish)}</div>`;
  return `<article class="shell profile">${link(catalogPosition?.hash ?? '#/species', t(catalogPosition ? 'Back to results' : 'All species'), 'back')}<div class="profile-hero"><div>${shot(0, true)}</div><header class="hero-copy"><p class="eyebrow">${t('Species dossier')} · ${ordinal(fish)}</p><h1>${attr(fish.name)}</h1>${scientific(fish)}<p class="hero-deck">${attr(fish.description)}</p><div class="actions">${action('favourite', `${icon('heart')} ${favorite ? t('Favourited') : t('Favourite')}`, `${dataAttrs(fish.id)} aria-pressed="${favorite}"`)}${action('top', position >= 0 ? t('Top 10 · #{position}', { position: position + 1 }) : t('Add to Top 10'), dataAttrs(fish.id))}${action('add-collection', t('Add to collection'), dataAttrs(fish.id))}${action('note', note ? t('Edit note') : t('Add note'), dataAttrs(fish.id))}</div></header></div>
  ${fish.images[0]?.kind === 'Illustration' ? `<p class="micro result-count">${t('Scientific illustration')}</p>` : ''}
  ${note ? `<div class="notice"><span class="micro">${t('Your note')}</span><p class="saved-note">${attr(note)}</p>${action('note', t('Edit note'), dataAttrs(fish.id))}</div>` : ''}
  <div class="detail-grid section">${facts(fish)}<section class="panel"><h2>${t('Colour & form')}</h2><p class="muted">${t('Colour can vary with age, sex or breeding strain.')}</p><div class="profile-palette">${profilePalette(fish)}</div><div class="tokens">${filterTokens(fish.traits, [], 'shape', true)}</div></section>${mapMarkup(fish)}${sizeChart(fish)}${taxonomy(fish)}</div>
  ${fish.images.length ? `<section class="section">${intro(t('Image gallery'), '')}<div class="gallery">${fish.images.map((_, index) => shot(index)).join('')}</div></section>` : ''}
  <section class="section">${intro(t('Similar species'), '')}<div class="fish-grid">${recommendations(fish, catalog).map(({ fish, reason }) => card(fish, reason)).join('')}</div></section>
  <section class="panel"><h2>${t('Sources & credits')}</h2><ul class="credit-list">${fish.sources.map((source) => `<li>${external(source.url, t(source.label))}</li>`).join('')}${fish.images.map((media) => `<li>${imageCredit(media)}</li>`).join('')}</ul></section></article>`;
}

function editorialPage(group) {
  const fish = editorialEntries(group);
  return `<div class="shell">${pageHead(attr(group[language].name), t('Curated collection'), attr(group[language].description))}${link('#/discover', t('Back to Discover'), 'back')}<p class="result-count micro">${t('{count} species', { count: number(fish.length) })}</p>${grid(fish)}</div>`;
}

function ordered(ids, list, group = '') {
  return `<ol class="ordered-list">${ids
    .map((id, index) => {
      const fish = byId.get(id);
      const item = `${dataAttrs(id, index)} data-list="${list}" data-group="${group}"`;
      return `<li><span class="index">${String(index + 1).padStart(2, '0')}</span><div class="image-wrap">${image(fish)}</div><a class="ordered-name" href="${fishLink(id)}">${attr(fish.name)}</a><div class="actions">${iconAction('move', t('Move {name} up', { name: fish.name }), 'up', `${item} data-direction="-1" ${index === 0 ? 'disabled' : ''}`)}${iconAction('move', t('Move {name} down', { name: fish.name }), 'down', `${item} data-direction="1" ${index === ids.length - 1 ? 'disabled' : ''}`)}${iconAction('remove', t('Remove {name}', { name: fish.name }), 'close', item)}</div></li>`;
    })
    .join('')}</ol>`;
}

function myFishes() {
  const data = state();
  const star = byId.get(data.top[0]);
  const notes = Object.entries(data.notes);
  return `<div class="shell">${pageHead(t('My Fishes'), t('Your private field guide'), t('Favourites, personal rankings, collections and notes saved in this browser.'))}${library.error ? `<p class="notice" role="alert">${attr(t(library.error))}</p>` : ''}
  <div class="user-hero"><div><p class="eyebrow">${t('Your favourite fish')}</p><h2>${star ? `<a href="${fishLink(star.id)}">${attr(star.name)}</a>` : t('Somewhere out there is your favourite fish.')}</h2>${star ? scientific(star) : link('#/species', t('Find a fish'))}</div>${star ? `<div class="image-wrap">${image(star, 0, true)}</div>` : ''}</div>
  <section class="section">${intro(t('Favourites'), '', `<span class="micro">${t('{count} saved', { count: number(data.favourites.length) })}</span>`)}${data.favourites.length ? grid(data.favourites.map((id) => byId.get(id))) : empty(t('A good place to begin.'), t('Use the heart on any species to save it here.'), link('#/species', t('Browse species')))}</section>
  <section class="section">${intro(t('Personal Top 10'), '', action('top-pick', `${icon('plus')} ${t('Add or replace')}`))}${data.top.length ? ordered(data.top, 'top') : empty(t('The ranking is yours.'), t('Pick up to ten fish and put them in the order you want.'))}</section>
  <section class="section">${intro(t('Collections'), '', action('edit-collection', `${icon('plus')} ${t('New collection')}`))}${data.collections.length ? `<div class="collection-grid">${data.collections.map((group) => collectionCard(group, 'personal')).join('')}</div>` : empty(t('Make a collection of your own.'), t('Group fish by colour, shape or anything that catches your eye.'))}</section>
  <section class="section">${intro(t('Notes'), '')}${notes.length ? `<div class="split">${notes.map(([id, note]) => `<article class="panel"><h3><a href="${fishLink(id)}">${attr(byId.get(id).name)}</a></h3><p class="saved-note">${attr(note)}</p>${action('note', t('Edit note'), dataAttrs(id))}</article>`).join('')}</div>` : empty(t('No notes yet.'), t('Open a dossier to save a thought about a species.'))}</section>
  <section class="panel"><h3>${t('Library backup')}</h3><div class="actions">${action('export', t('Export JSON'))}${action('import', t('Import JSON'))}</div></section></div>`;
}

function personalPage(group) {
  return `<div class="shell">${pageHead(attr(group.title), t('Your collection'), attr(group.description))}${link('#/my-fishes', t('My Fishes'), 'back')}
  ${group.cover ? `<div class="user-hero section"><div><p class="eyebrow">${t('Collection cover')}</p><h2>${attr(byId.get(group.cover).name)}</h2></div><div class="image-wrap">${image(byId.get(group.cover), 0, true)}</div></div>` : ''}
  <div class="actions result-count">${action('collection-fish', t('Add fish'), dataAttrs(group.id))}${action('edit-collection', t('Edit collection'), dataAttrs(group.id))}${action('delete-collection', t('Delete collection'), dataAttrs(group.id))}</div>${group.items.length ? ordered(group.items, 'collection', group.id) : empty(t('This collection is empty.'), t('Choose fish to add here, or save them from any dossier.'))}</div>`;
}

const nav = [
  ['discover', 'Discover'],
  ['species', 'Species'],
  ['explore', 'Explore'],
  ['my-fishes', 'My Fishes'],
];

function renderLocale() {
  document.documentElement.lang = language;
  document.querySelector('.skip').textContent = t('Skip to content');
  document.querySelector('meta[name="description"]').content = t("An independent digital field guide for the aesthetically curious. Discover and collect the world's most extraordinary fish.");
  footer.innerHTML = `<div class="shell footer-inner"><div>${brand}<p class="micro">${t('An independent field guide')}</p></div><p class="micro">${t('{count} species', { count: number(catalog.length) })} · ${t('An appreciation of fish')}</p></div>`;
}

function renderHeader() {
  const active = route.page === 'fish' ? 'species' : route.page === 'collections' ? 'discover' : route.page;
  header.innerHTML = `<div class="shell topbar">${brand}<nav class="nav" aria-label="${attr(t('Main navigation'))}">${nav.map(([key, title]) => `<a href="#/${key}" ${key === active ? 'aria-current="page"' : ''}>${t(title)}</a>`).join('')}</nav><div class="tools"><div class="language-switch" role="group" aria-label="${attr(t('Language'))}">${['ru', 'en'].map((code) => `<button type="button" lang="${code}" data-action="language" data-language="${code}" aria-pressed="${code === language}">${code.toUpperCase()}</button>`).join('')}</div><button type="button" class="search-button" aria-label="${attr(t('Search the field guide'))}" data-action="search">${icon('search')}<kbd aria-hidden="true">/</kbd></button></div></div>`;
}

function renderPage() {
  const { page, id } = route;
  const fish = byId.get(id);
  const editorial = collections.find((group) => group.id === id);
  const personal = state().collections.find((group) => group.id === id);
  let content;
  let title = t(nav.find(([key]) => key === page)?.[1] ?? 'Page not found');
  if (page === 'discover') content = discover();
  if (page === 'species' || page === 'explore') content = catalogPage(page === 'explore');
  if (page === 'fish' && fish) {
    title = fish.name;
    content = profile(fish);
  }
  if (page === 'collections' && editorial) {
    title = editorial[language].name;
    content = editorialPage(editorial);
  }
  if (page === 'my-fishes') {
    if (!id) content = myFishes();
    if (personal) {
      title = personal.title;
      content = personalPage(personal);
    }
  }
  main.innerHTML =
    content ??
    `<div class="shell">${pageHead(t('Page not found'), 'Weird Fishes')}${link('#/discover', t('Back to Discover'))}</div>`;
  document.title =
    page === 'discover'
      ? t('Weird Fishes — An appreciation of fish')
      : `${title} — Weird Fishes`;
  refreshResults();
}

function navigate(focus = false) {
  const hash = location.hash === '#content' ? '' : location.hash;
  if (dialog.open) dialog.close();
  toast.textContent = '';
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  const [page, id = ''] = path.split('/');
  route = { page: page || 'discover', id, params: new URLSearchParams(query) };
  filters = readFilters(route.params);
  const restore = catalogPosition?.hash === hash ? catalogPosition : null;
  if (route.page !== 'fish') catalogPosition = null;
  visibleResults = restore?.visibleResults ?? resultBatch;
  renderHeader();
  renderPage();
  if (focus) main.focus({ preventScroll: true });
  window.scrollTo(0, restore?.scroll ?? 0);
  if (!restore && route.page === 'explore' && route.params.get('view') === 'shape')
    document.querySelector('#morphology')?.scrollIntoView({ block: 'center' });
}

function modal(title, content, lightbox = false) {
  dialog.classList.toggle('lightbox', lightbox);
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.innerHTML = `<h2 class="dialog-heading" id="dialog-title">${title}</h2><button class="icon-button dialog-close" type="button" data-action="close" aria-label="${attr(t('Close dialog'))}">${icon('close')}</button>${content}`;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('[autofocus]') ?? dialog.querySelector('.dialog-close')).focus();
}

function form(type, content, submit, extra = '') {
  return `<form data-form="${type}">${content}<p class="dialog-error" role="alert" hidden></p><div class="dialog-actions"><button class="button primary" type="submit">${submit}</button>${extra}</div></form>`;
}

function searchModal() {
  modal(
    t('Search the field guide'),
    `<form data-form="search"><label class="field">${t('Name or scientific name')}<input autofocus type="search" id="global-query" autocomplete="off"></label><button class="button" type="submit">${t('See all matches')} ${icon('arrow')}</button></form><div class="search-results" id="search-preview" aria-live="polite"></div>`,
  );
  updateSearch();
}

function updateSearch() {
  const query = dialog.querySelector('#global-query').value;
  const words = searchWords(query);
  const results = query.trim() ? catalog.filter((fish) => matchesText(fish, words)).slice(0, 7) : [];
  dialog.querySelector('#search-preview').innerHTML = results.length
    ? results
        .map(
          (fish) => `<a href="${fishLink(fish.id)}"><span>${attr(fish.name)}</span>${scientific(fish)}</a>`,
        )
        .join('')
    : query.trim()
      ? `<p class="muted">${t('No matching fish.')}</p>`
      : '';
}

function fishSelect(available, selected = '', label = t('Choose a fish')) {
  return `<label class="field">${label}<select name="fish" aria-label="${attr(label)}" required autofocus>${option('', t('Select a species'), selected)}${available.map((fish) => option(fish.id, fish.name, selected)).join('')}</select></label>`;
}

function topModal(id = '') {
  const top = state().top;
  const existing = top.indexOf(id);
  const available = catalog.filter((fish) => !top.includes(fish.id) || fish.id === id);
  const places = top.map((fishId, index) =>
    option(fishId, `#${index + 1} ${byId.get(fishId).name}`, top.length === 10 ? top.at(-1) : ''),
  );
  modal(
    t('Personal Top 10'),
    existing < 0
      ? form(
          'top',
          `${fishSelect(available, id)}<label class="field">${t('Position')}<select name="replace" aria-label="${attr(t('Position'))}">${top.length < 10 ? option('', t('Add at #{position}', { position: top.length + 1 }), '') : ''}${places.join('')}</select></label>`,
          t('Save to Top 10'),
        )
      : `<p>${attr(t('{name} is #{position} in your ranking.', { name: byId.get(id).name, position: existing + 1 }))}</p>${form('top-remove', `<input type="hidden" name="fish" value="${id}">`, t('Remove from Top 10'), link('#/my-fishes', t('See my ranking')))}`,
  );
}

function noteModal(id) {
  const note = state().notes[id] ?? '';
  modal(
    attr(t('Note on {name}', { name: byId.get(id).name })),
    form(
      'note',
      `<input type="hidden" name="fish" value="${id}"><label class="field">${t('Your note')}<textarea autofocus name="note" aria-label="${attr(t('Your note'))}" maxlength="1200" required>${attr(note)}</textarea></label>`,
      t('Save note'),
      note ? action('delete-note', t('Delete note'), dataAttrs(id)) : '',
    ),
  );
}

function editCollection(id, attach = '') {
  const group = state().collections.find((item) => item.id === id);
  const covers = group?.items ?? [];
  collectionMode = { id, attach };
  modal(
    group ? t('Edit collection') : t('New collection'),
    form(
      'collection',
      `<label class="field">${t('Name')}<input autofocus name="title" maxlength="70" value="${attr(group?.title)}" required></label><label class="field">${t('Description')}<textarea name="description" maxlength="300">${attr(group?.description)}</textarea></label>${covers.length ? `<label class="field">${t('Cover')}<select name="cover" aria-label="${attr(t('Cover'))}">${covers.map((fishId) => option(fishId, byId.get(fishId).name, group.cover)).join('')}</select></label>` : ''}`,
      group ? t('Save collection') : t('Create collection'),
    ),
  );
}

function addToCollection(id) {
  const existing = state().collections.filter((group) => !group.items.includes(id));
  const create = action('new-with-fish', t('New collection'), dataAttrs(id));
  const choices = `<input type="hidden" name="fish" value="${id}"><label class="field">${t('Choose a collection')}<select autofocus name="group" aria-label="${attr(t('Choose a collection'))}" required>${existing.map((group) => option(group.id, group.title)).join('')}</select></label>`;
  modal(
    t('Add to a collection'),
    existing.length
      ? form('add-to-collection', choices, t('Add fish'), create)
      : `<p class="muted">${t('There are no collections waiting for this fish.')}</p><div class="dialog-actions">${create}</div>`,
  );
}

function addCollectionFish(id) {
  const group = state().collections.find((item) => item.id === id);
  const available = catalog.filter((fish) => !group.items.includes(fish.id));
  modal(
    t('Add fish'),
    available.length
      ? form(
          'add-to-collection',
          `<input type="hidden" name="group" value="${id}">${fishSelect(available)}`,
          t('Add fish'),
        )
      : `<p>${t('Every species is already in this collection.')}</p>`,
  );
}

function zoom(id, index) {
  const fish = byId.get(id);
  const media = fish.images[index];
  modal(
    attr(fish.name),
    `<figure><img src="${attr(media.path)}" alt="${attr(`${fish.name} · ${t(media.kind)}`)}"><figcaption>${imageCredit(media)}</figcaption></figure>${fish.images.length > 1 ? `<div class="actions result-count">${action('zoom', t('Previous'), dataAttrs(id, (index + fish.images.length - 1) % fish.images.length))}<span class="micro">${index + 1} / ${fish.images.length}</span>${action('zoom', t('Next'), dataAttrs(id, (index + 1) % fish.images.length))}</div>` : ''}`,
    true,
  );
}

function editOrder(button, move) {
  const { list, group, id, direction } = button.dataset;
  apply(
    (data) => {
      const items = list === 'top' ? data.top : data.collections.find((item) => item.id === group)?.items;
      if (!items) throw new Error('This collection has changed.');
      const start = items.indexOf(id);
      if (start < 0) return;
      if (!move) {
        items.splice(start, 1);
        return;
      }
      const end = start + Number(direction);
      if (end >= 0 && end < items.length) [items[start], items[end]] = [items[end], items[start]];
    },
    move ? t('Order updated.') : t('Fish removed.'),
  );
}

function exportBackup() {
  const raw = library.raw();
  const url = URL.createObjectURL(
    new Blob([raw ?? JSON.stringify(state(), null, 2)], { type: 'application/json' }),
  );
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: raw ? 'weird-fishes-original.json' : 'weird-fishes-backup.json',
  });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const commands = {
  'clear-palette': () => {
    filters.paletteId = '';
    syncFilters();
    renderPage();
    main.querySelector('#species-query')?.focus();
  },
  language: (button) => {
    const next = button.dataset.language;
    if (next === language) return;
    if (next !== 'ru' && next !== 'en') return;
    setLanguage(next);
    localizeCatalog();
    renderLocale();
    renderHeader();
    renderPage();
    toast.textContent = '';
    header.querySelector('[data-language="' + next + '"]').focus({ preventScroll: true });
  },
  search: searchModal,
  close: () => dialog.close(),
  surprise: () => {
    const options = catalog.filter((fish) => fish.id !== (route.id || currentFeature));
    location.hash = fishLink(options[Math.floor(Math.random() * options.length)]?.id ?? catalog[0].id);
  },
  favourite: (button) => {
    let added;
    library.save((data) => {
      added = !data.favourites.includes(button.dataset.id);
      data.favourites = added
        ? [...data.favourites, button.dataset.id]
        : data.favourites.filter((id) => id !== button.dataset.id);
    });
    if (route.page === 'my-fishes' && !route.id) renderPage();
    else {
      for (const control of main.querySelectorAll(
        `[data-action="favourite"][data-id="${button.dataset.id}"]`,
      )) {
        control.setAttribute('aria-pressed', added);
        if (control.classList.contains('button'))
          control.innerHTML = `${icon('heart')} ${added ? t('Favourited') : t('Favourite')}`;
        else {
          const label = favouriteLabel(byId.get(button.dataset.id), added);
          control.setAttribute('aria-label', label);
          control.title = label;
        }
      }
    }
    setStatus(added ? t('Added to favourites.') : t('Removed from favourites.'));
  },
  filter: (button) => {
    const group = filters[button.dataset.key];
    const value = button.dataset.value;
    if (group.has(value)) group.delete(value);
    else group.add(value);
    button.setAttribute('aria-pressed', group.has(value));
    syncFilters();
    refreshResults();
  },
  more: () => {
    const firstNew = visibleResults;
    visibleResults += resultBatch;
    refreshResults();
    main.querySelectorAll('#results .fish-card > a')[firstNew]?.focus();
  },
  reset: () => {
    filters = readFilters(new URLSearchParams());
    syncFilters();
    renderPage();
    main.querySelector('#species-query')?.focus();
  },
  top: (button) => topModal(button.dataset.id),
  'top-pick': () => topModal(),
  note: (button) => noteModal(button.dataset.id),
  'delete-note': (button) =>
    apply((data) => {
      delete data.notes[button.dataset.id];
    }, t('Note deleted.')),
  'edit-collection': (button) => editCollection(button.dataset.id),
  'new-with-fish': (button) => editCollection('', button.dataset.id),
  'add-collection': (button) => addToCollection(button.dataset.id),
  'collection-fish': (button) => addCollectionFish(button.dataset.id),
  'delete-collection': (button) => {
    const group = state().collections.find((item) => item.id === button.dataset.id);
    modal(
      t('Delete this collection?'),
      `<p>${attr(t('{name} will be removed from your library.', { name: group.title }))}</p>${form('delete-collection', `<input type="hidden" name="group" value="${attr(group.id)}">`, t('Delete collection'), action('close', t('Cancel')))}`,
    );
  },
  move: (button) => editOrder(button, true),
  remove: (button) => editOrder(button, false),
  zoom: (button) => zoom(button.dataset.id, Number(button.dataset.index)),
  export: exportBackup,
  import: () => fileInput.click(),
};

const forms = {
  search: () => {
    const params = new URLSearchParams({ q: dialog.querySelector('#global-query').value.trim() });
    dialog.close();
    location.hash = `#/species?${params}`;
  },
  top: (form) =>
    apply((data) => {
      const id = form.get('fish');
      const replace = form.get('replace');
      if (data.top.includes(id)) throw new Error('That fish already has a place in your Top 10.');
      if (replace) {
        const index = data.top.indexOf(replace);
        if (index < 0) throw new Error('That ranking has changed. Reopen this form and try again.');
        data.top[index] = id;
      } else {
        if (data.top.length >= 10) throw new Error('Choose a position to replace.');
        data.top.push(id);
      }
    }, t('Top 10 updated.')),
  'top-remove': (form) =>
    apply((data) => {
      data.top = data.top.filter((id) => id !== form.get('fish'));
    }, t('Removed from your Top 10.')),
  note: (form) =>
    apply((data) => {
      const note = form.get('note').trim();
      if (!note) throw new Error('Write a note before saving.');
      data.notes[form.get('fish')] = note;
    }, t('Note saved.')),
  collection: (form) => {
    const { id, attach } = collectionMode;
    const title = form.get('title').trim();
    if (!title) throw new Error('Enter a collection name.');
    apply(
      (data) => {
        const description = form.get('description').trim();
        if (id) {
          const group = data.collections.find((item) => item.id === id);
          if (!group) throw new Error('This collection has changed.');
          Object.assign(group, { title, description, cover: form.get('cover') ?? group.cover });
        } else {
          const bytes = crypto.getRandomValues(new Uint8Array(16));
          const collectionId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
          data.collections.push({
            id: collectionId,
            title,
            description,
            items: attach ? [attach] : [],
            cover: attach || null,
          });
        }
      },
      id ? t('Collection updated.') : t('Collection created.'),
    );
  },
  'add-to-collection': (form) =>
    apply((data) => {
      const group = data.collections.find((item) => item.id === form.get('group'));
      if (!group) throw new Error('This collection has changed.');
      const id = form.get('fish');
      if (!group.items.includes(id)) group.items.push(id);
      group.cover ??= id;
    }, t('Fish added to the collection.')),
  'delete-collection': (form) => {
    apply((data) => {
      data.collections = data.collections.filter((group) => group.id !== form.get('group'));
    }, t('Collection deleted.'));
    location.hash = '#/my-fishes';
  },
  import: () => {
    apply(null, t('Library restored.'), importDraft);
    importDraft = null;
  },
};

function showError(error) {
  const area = dialog.open && dialog.querySelector('.dialog-error');
  if (area) {
    area.textContent = t(error.message);
    area.hidden = false;
  } else setStatus(t(error.message));
}

function events() {
  window.addEventListener('hashchange', () => navigate(true));
  window.addEventListener('storage', (event) => {
    if (event.key !== library.key && event.key !== null) return;
    library.reload(event.newValue);
    if (route.page === 'species' || route.page === 'explore') refreshResults();
    else renderPage();
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (button) {
      try {
        commands[button.dataset.action]?.(button);
      } catch (error) {
        showError(error);
      }
    }
    const dossier = event.target.closest('#results a[href^="#/fish/"]');
    if (dossier && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      catalogPosition = { hash: location.hash, scroll: window.scrollY, visibleResults };
    }
    if (dialog.open && event.target.closest('a[href^="#/"]')) dialog.close();
    if (event.target.closest('.skip')) {
      event.preventDefault();
      main.focus();
    }
  });
  document.addEventListener('submit', (event) => {
    const type = event.target.dataset.form;
    if (!type) return;
    event.preventDefault();
    try {
      forms[type]?.(new FormData(event.target));
    } catch (error) {
      showError(error);
    }
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'global-query') updateSearch();
    if (event.target.id !== 'species-query') return;
    filters.q = event.target.value;
    syncFilters();
    refreshResults();
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'primary-colours') {
      filters.primary = event.target.checked;
      syncFilters();
      refreshResults();
      return;
    }
    const key = { 'species-habitat': 'habitat', 'species-sort': 'sort' }[event.target.id];
    if (!key) return;
    filters[key] = event.target.value;
    syncFilters();
    refreshResults();
  });
  document.addEventListener('keydown', (event) => {
    if (
      event.key !== '/' ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      dialog.open ||
      event.target.matches('input,textarea,select,[contenteditable]')
    )
      return;
    event.preventDefault();
    searchModal();
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('The backup file exceeds 2 MB.');
      importDraft = normalise(JSON.parse(await file.text()), new Set(byId.keys()));
      modal(
        t('Restore this backup?'),
        `<p>${t('The backup will replace the favourites, ranking, collections and notes in this browser.')}</p>${form('import', '', t('Restore library'), action('close', t('Cancel')))}`,
      );
    } catch (error) {
      setStatus(error instanceof SyntaxError ? t('The file does not contain valid JSON.') : t(error.message));
    }
  });
  main.addEventListener(
    'error',
    (event) => {
      if (!event.target.matches('img.fish-image')) return;
      const fallback = document.createElement('div');
      fallback.className = 'image-missing';
      fallback.textContent = t('Image could not be loaded');
      event.target.replaceWith(fallback);
    },
    true,
  );
}

async function start() {
  try {
    const response = await fetch('data/catalog.json?v=3.1');
    if (!response.ok) throw new Error('Catalogue unavailable');
    sourceCatalog = await response.json();
    if (!Array.isArray(sourceCatalog) || !sourceCatalog.length) throw new Error('Catalogue empty');
    localizeCatalog();
    library = createLibrary(new Set(byId.keys()));
    renderLocale();
    events();
    navigate();
    fetch('data/world.json')
      .then((response) => (response.ok ? response.json() : ''))
      .then((path) => {
        world = typeof path === 'string' ? path : '';
        if (world && route.page === 'fish') {
          const fish = byId.get(route.id);
          if (fish) main.querySelector('#observation-map').outerHTML = mapMarkup(fish);
        }
      })
      .catch(() => {});
    setInterval(() => {
      if (route.page === 'discover' && featured().id !== currentFeature && !dialog.open) renderPage();
    }, 60_000);
  } catch (error) {
    console.error(error);
    renderHeader();
    main.innerHTML = `<div class="shell loading">${empty(t('The catalogue could not be opened.'), t('Reload the page to try again.'))}</div>`;
  }
}

start();
