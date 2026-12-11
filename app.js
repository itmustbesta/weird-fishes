import { colours, habitats, shapes, collections, paths } from './design.js';
import { createLibrary, normalise } from './library.js';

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
const ordinal = (fish) => `No. ${fish.number}`;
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
  if (!file) return `<div class="image-missing">No licensed image available</div>`;
  const variants =
    file.previewWidth < file.width
      ? `srcset="${attr(file.preview)} ${file.previewWidth}w, ${attr(file.path)} ${file.width}w"`
      : '';
  return `<img class="fish-image${file.kind === 'Illustration' ? ' image-illustration' : ''}" src="${attr(file.path)}" ${variants} sizes="${priority ? '(max-width: 740px) 100vw, 65vw' : '(max-width: 740px) 48vw, 30vw'}" width="${file.width}" height="${file.height}" alt="${attr(file.kind === 'Illustration' ? `${fish.name}, scientific illustration` : fish.name)}" decoding="async" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
};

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

function card(fish) {
  const saved = state().favourites.includes(fish.id);
  return `<article class="fish-card"><a href="${fishLink(fish.id)}"><div class="image-wrap">${image(fish)}</div><div class="card-copy"><p class="index">${ordinal(fish)}</p><h3>${attr(fish.name)}</h3>${scientific(fish)}</div></a>${iconAction('favourite', saved ? `Remove ${fish.name} from favourites` : `Add ${fish.name} to favourites`, 'heart', `${dataAttrs(fish.id)} aria-pressed="${saved}"`)}</article>`;
}

function grid(fish) {
  return `<div class="fish-grid">${fish.map(card).join('')}</div>`;
}
function collectionCard(group, type = 'editorial') {
  const entries =
    type === 'editorial'
      ? catalog.filter((fish) => fish.collections.includes(group.id)).map((fish) => fish.id)
      : group.items;
  const cover = byId.get(group.cover) ?? byId.get(entries[0]);
  return `<article class="collection-card"><a href="${type === 'editorial' ? collectionLink(group.id) : userLink(group.id)}"><div class="image-wrap">${cover ? image(cover) : '<div class="image-missing">Choose a fish for the cover</div>'}</div><div class="collection-copy"><p class="index">${entries.length} species</p><h3>${attr(group.name ?? group.title)}</h3>${group.description ? `<p>${attr(group.description)}</p>` : ''}</div></a></article>`;
}

function featured() {
  const today = new Date();
  const calendarDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const index = Math.round((calendarDay - Date.UTC(2026, 11, 10)) / 86400000);
  return catalog[((index % catalog.length) + catalog.length) % catalog.length];
}

function discover() {
  const fish = featured();
  currentFeature = fish.id;
  const photo = fish.images[0];
  return `<div class="shell"><section class="masthead" aria-label="Weird Fishes"><div><p class="eyebrow">An independent field guide</p><p class="tagline">An appreciation of&nbsp;fish.</p></div><div class="masthead-aside"><span class="micro">The field guide · Vol. 01</span><p>A collection of remarkable fish for the aesthetically curious.</p></div></section>
  <section class="hero" aria-labelledby="featured-name"><div class="hero-copy"><div class="hero-meta"><span class="eyebrow">Featured species</span><span class="index">${ordinal(fish)}</span></div><h1 id="featured-name"${fish.name.length > 18 ? ' class="long-name"' : ''}>${attr(fish.name)}</h1>${scientific(fish)}<p class="hero-deck">${attr(fish.headline)} ${attr(fish.description.split('. ')[0].replace(/\.$/, ''))}.</p><a class="button primary" href="${fishLink(fish.id)}">View species ${icon('arrow')}</a></div><figure class="hero-figure"><a href="${fishLink(fish.id)}" aria-label="Open ${attr(fish.name)} dossier">${image(fish, 0, true)}</a><span class="hero-corner">${icon('diagonal')}</span>${photo ? `<figcaption>${photo.kind === 'Illustration' ? 'Illustration · ' : ''}${external(photo.source, photo.author)}</figcaption>` : ''}</figure></section>
  <div class="after-hero"><span class="micro">${catalog.length} species in the field guide</span><button class="text-link" type="button" data-action="surprise">${icon('shuffle')} Surprise me</button></div>
  <section class="section" id="editorial">${intro('Curated collections', 'From the editors', link('#/species', 'Browse all species'))}<div class="collection-grid">${collections.map((group) => collectionCard(group)).join('')}</div></section>
  <section class="editorial-grid section" aria-label="Ways to explore"><article class="editorial-card"><p class="eyebrow">Fish Spectrum</p><h2>Find your colour.</h2><div class="swatches" aria-hidden="true">${Object.values(
    colours,
  )
    .slice(0, 7)
    .map((colour) => `<span style="--swatch:${colour}"></span>`)
    .join(
      '',
    )}</div>${link('#/explore', 'Explore by colour')}</article><article class="editorial-card"><p class="eyebrow">Morphology</p><h2>Strange shapes.</h2><div class="silhouettes" aria-hidden="true">${['Rounded', 'Angular', 'Ribbon-like', 'Wing-like fins'].map(silhouette).join('')}</div>${link('#/explore?view=shape', 'Explore by shape')}</article></section></div>`;
}

function readFilters(params) {
  return {
    q: params.get('q') ?? '',
    habitat: habitats.includes(params.get('habitat')) ? params.get('habitat') : '',
    sort: ['az', 'za', 'small', 'large'].includes(params.get('sort')) ? params.get('sort') : '',
    colour: new Set(params.getAll('colour').filter((key) => Object.hasOwn(colours, key))),
    shape: new Set(params.getAll('shape').filter((key) => Object.hasOwn(shapes, key))),
  };
}

function syncFilters() {
  visibleResults = resultBatch;
  const next = new URLSearchParams();
  if (route.params.get('view') === 'shape') next.set('view', 'shape');
  for (const key of ['q', 'habitat', 'sort']) if (filters[key]) next.set(key, filters[key]);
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
        return `<a class="token" href="#/explore?${type}=${encodeURIComponent(name)}">${type === 'colour' ? graphic : ''}${attr(name[0].toUpperCase() + name.slice(1))}</a>`;
      return `<button type="button" class="token ${type === 'shape' ? 'shape-button' : ''}" data-action="filter" ${keyName(type, name)} aria-pressed="${selected.has(name)}">${graphic}${attr(name[0].toUpperCase() + name.slice(1))}</button>`;
    })
    .join('');
}

function catalogPage(explore) {
  return `<div class="shell">${explore ? pageHead('Explore', 'Spectrum & morphology', 'Follow a colour or a shape through the catalogue. Choose several to narrow your search.') : pageHead('Species', 'The catalogue', 'Search the field guide by common or scientific name, habitat, colour and shape.')}
  <section class="filter-panel" aria-label="Filter species"><div class="filter-row">
  <label class="field grow">Search species<input type="search" id="species-query" value="${attr(filters.q)}" placeholder="Name or scientific name" autocomplete="off"></label>
  <label class="field">Habitat<select id="species-habitat" aria-label="Habitat">${option('', 'All habitats', filters.habitat)}${habitats.map((habitat) => option(habitat, habitat, filters.habitat)).join('')}</select></label>
  <label class="field">Sort by<select id="species-sort" aria-label="Sort by">${[
    ['', 'Catalogue number'],
    ['az', 'Name A–Z'],
    ['za', 'Name Z–A'],
    ['small', 'Size (smallest first)'],
    ['large', 'Size (largest first)'],
  ]
    .map(([value, name]) => option(value, name, filters.sort))
    .join('')}</select></label>
  ${action('reset', 'Reset filters')}</div>
  <details class="filter-group" ${explore || filters.colour.size ? 'open' : ''}><summary>Fish Spectrum · Colour</summary><div class="tokens">${filterTokens(Object.keys(colours), filters.colour, 'colour')}</div></details>
  <details class="filter-group" ${explore || filters.shape.size ? 'open' : ''} ${route.params.get('view') === 'shape' ? 'id="morphology"' : ''}><summary>Morphology · Shape</summary><div class="tokens">${filterTokens(Object.keys(shapes), filters.shape, 'shape')}</div></details></section><p id="result-count" class="result-count micro" aria-live="polite"></p><div id="results"></div></div>`;
}

function matchesText(fish, query) {
  const name = `${fish.name} ${fish.scientific} ${(fish.aliases ?? []).join(' ')}`.toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => name.includes(word));
}

function refreshResults() {
  const results = document.querySelector('#results');
  if (!results) return;
  const matches = catalog.filter(
    (fish) =>
      matchesText(fish, filters.q) &&
      (!filters.habitat || fish.habitat === filters.habitat) &&
      [...filters.colour].every((colour) => fish.colors.includes(colour)) &&
      [...filters.shape].every((shape) => fish.traits.includes(shape)),
  );
  const sorters = {
    az: (a, b) => a.name.localeCompare(b.name),
    za: (a, b) => b.name.localeCompare(a.name),
    small: (a, b) => a.size.cm - b.size.cm,
    large: (a, b) => b.size.cm - a.size.cm,
  };
  if (filters.sort) matches.sort(sorters[filters.sort]);
  document.querySelector('#result-count').textContent = `${matches.length} of ${catalog.length} species`;
  const more =
    matches.length > visibleResults
      ? `<div class="result-count">${action('more', 'Show more species')}</div>`
      : '';
  results.innerHTML = matches.length
    ? grid(matches.slice(0, visibleResults)) + more
    : empty(
        'No fish match these filters.',
        'Try removing a colour or shape, or clearing your search.',
        action('reset', 'Clear filters'),
      );
}

function imageCredit(media) {
  return `${attr(media.kind)} by ${attr(media.author)} · ${external(media.licenseUrl, media.license)} · ${external(media.source, 'Original file')} · resized and encoded as WebP`;
}

function facts(fish) {
  const facts = [
    ['Habitat', fish.habitat],
    ['Distribution', fish.geography],
    ['Size', `${fish.size.cm} cm · ${fish.size.measure}`],
    ['Depth', fish.depth],
  ];
  return `<section class="panel"><h2>Field notes</h2><dl class="data-list">${facts
    .filter(([, value]) => value)
    .map(([name, value]) => `<div><dt>${name}</dt><dd>${attr(value)}</dd></div>`)
    .join(
      '',
    )}</dl><ul class="facts">${fish.facts.map((fact) => `<li>${attr(fact)}</li>`).join('')}</ul></section>`;
}

function taxonomy(fish) {
  const tree = Object.entries({ ...fish.taxonomy, species: fish.scientific });
  return `<section class="panel"><h2>Taxonomy</h2><ol class="taxa">${tree.map(([rank, name], index) => `<li style="--level:${index}"><span>${rank}</span>${attr(name)}</li>`).join('')}</ol></section>`;
}

function observationMap(fish) {
  if (!world || !fish.observations.length) return '';
  const points = fish.observations
    .map(
      (point) =>
        `<a href="https://www.gbif.org/occurrence/${point.id}" target="_blank" rel="noopener noreferrer" aria-label="GBIF occurrence ${point.id}"><circle cx="${(point.lon + 180).toFixed(3)}" cy="${(90 - point.lat).toFixed(3)}" r="2.3"><title>Occurrence ${point.id}</title></circle></a>`,
    )
    .join('');
  const datasets = new Map(fish.observations.map((point) => [`${point.dataset}/${point.license}`, point]));
  const credits = [...datasets.values()]
    .map(
      (point) =>
        `<li>${external(`https://www.gbif.org/dataset/${point.dataset}`, `GBIF dataset ${point.dataset.slice(0, 8)}`)} ? ${external(point.license.replace(/^http:/, 'https:'), point.license.includes('/zero/') ? 'CC0' : 'CC BY 4.0')}</li>`,
    )
    .join('');
  return `<section class="panel"><h2>Recorded sightings</h2><svg class="world-map" viewBox="0 0 360 180" aria-label="Map of selected observation points"><path d="${world}"/>${points}</svg><p class="muted">The dots mark selected observations from GBIF. See Distribution for the species? broader geographic range.</p><details class="filter-group"><summary>Map credits</summary><p>${external('https://www.naturalearthdata.com/about/terms-of-use/', 'Natural Earth ? public domain base map')}</p><ul class="credit-list">${credits}</ul></details></section>`;
}

function sizeChart(fish) {
  const human = 170;
  const max = Math.max(human, fish.size.cm);
  return `<section class="panel"><h2>Sense of scale</h2><div class="size-chart"><div><span>${attr(fish.name)} · ${fish.size.cm} cm</span><i style="--size:${(fish.size.cm / max) * 100}%"></i></div><div><span>Human reference height · ${human} cm</span><i style="--size:${(human / max) * 100}%"></i></div></div><p class="muted">Fish measurement: ${attr(fish.size.measure)}.</p></section>`;
}

function similar(fish) {
  return catalog
    .filter((other) => other !== fish)
    .map((other) => ({
      fish: other,
      score:
        other.colors.filter((colour) => fish.colors.includes(colour)).length * 2 +
        other.traits.filter((shape) => fish.traits.includes(shape)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.fish);
}

function profile(fish) {
  const favorite = state().favourites.includes(fish.id);
  const position = state().top.indexOf(fish.id);
  const note = state().notes[fish.id];
  const shot = (index, priority = false) =>
    fish.images[index]
      ? `<button class="picture-button image-wrap" type="button" data-action="zoom" ${dataAttrs(fish.id, index)} aria-label="Enlarge ${attr(fish.name)} image ${index + 1}">${image(fish, index, priority)}${icon('zoom')}</button>`
      : `<div class="image-wrap">${image(fish)}</div>`;
  return `<article class="shell profile">${link('#/species', 'All species', 'back')}<div class="profile-hero"><div>${shot(0, true)}</div><header class="hero-copy"><p class="eyebrow">Species dossier · ${ordinal(fish)}</p><h1>${attr(fish.name)}</h1>${scientific(fish)}<p class="hero-deck">${attr(fish.description)}</p><div class="actions">${action('favourite', `${icon('heart')} ${favorite ? 'Favourited' : 'Favourite'}`, `${dataAttrs(fish.id)} aria-pressed="${favorite}"`)}${action('top', position >= 0 ? `Top 10 · #${position + 1}` : 'Add to Top 10', dataAttrs(fish.id))}${action('add-collection', 'Add to collection', dataAttrs(fish.id))}${action('note', note ? 'Edit note' : 'Add note', dataAttrs(fish.id))}</div></header></div>
  ${fish.images[0]?.kind === 'Illustration' ? '<p class="micro result-count">Scientific illustration</p>' : ''}
  ${note ? `<div class="notice"><span class="micro">Your note</span><p class="saved-note">${attr(note)}</p>${action('note', 'Edit note', dataAttrs(fish.id))}</div>` : ''}
  <div class="detail-grid section">${facts(fish)}<section class="panel"><h2>Colour & form</h2><p class="muted">Colour can vary with age, sex or breeding strain.</p><div class="tokens result-count">${filterTokens(fish.colors, [], 'colour', true)}</div><div class="tokens">${filterTokens(fish.traits, [], 'shape', true)}</div></section>${observationMap(fish)}${sizeChart(fish)}${taxonomy(fish)}</div>
  ${fish.images.length ? `<section class="section">${intro('Image gallery', '')}<div class="gallery">${fish.images.map((_, index) => shot(index)).join('')}</div></section>` : ''}
  <section class="section">${intro('Similar species', 'Shared colours & shapes')}${grid(similar(fish))}</section>
  <section class="panel"><h2>Sources & credits</h2><ul class="credit-list">${fish.sources.map((source) => `<li>${external(source.url, source.label)}</li>`).join('')}${fish.images.map((media) => `<li>${imageCredit(media)}</li>`).join('')}</ul></section></article>`;
}

function editorialPage(group) {
  const fish = catalog.filter((item) => item.collections.includes(group.id));
  return `<div class="shell">${pageHead(attr(group.name), 'Curated collection', attr(group.description))}${link('#/discover', 'Back to Discover', 'back')}<p class="result-count micro">${fish.length} species</p>${grid(fish)}</div>`;
}

function ordered(ids, list, group = '') {
  return `<ol class="ordered-list">${ids
    .map((id, index) => {
      const fish = byId.get(id);
      const item = `${dataAttrs(id, index)} data-list="${list}" data-group="${group}"`;
      return `<li><span class="index">${String(index + 1).padStart(2, '0')}</span><div class="image-wrap">${image(fish)}</div><a class="ordered-name" href="${fishLink(id)}">${attr(fish.name)}</a><div class="actions">${iconAction('move', `Move ${fish.name} up`, 'up', `${item} data-direction="-1" ${index === 0 ? 'disabled' : ''}`)}${iconAction('move', `Move ${fish.name} down`, 'down', `${item} data-direction="1" ${index === ids.length - 1 ? 'disabled' : ''}`)}${iconAction('remove', `Remove ${fish.name}`, 'close', item)}</div></li>`;
    })
    .join('')}</ol>`;
}

function myFishes() {
  const data = state();
  const star = byId.get(data.top[0]);
  const notes = Object.entries(data.notes);
  return `<div class="shell">${pageHead('My Fishes', 'Your private field guide', 'Favourites, personal rankings, collections and notes saved in this browser.')}${library.error ? `<p class="notice" role="alert">${attr(library.error)}</p>` : ''}
  <div class="user-hero"><div><p class="eyebrow">Your favourite fish</p><h2>${star ? `<a href="${fishLink(star.id)}">${attr(star.name)}</a>` : 'Somewhere out there is your favourite fish.'}</h2>${star ? scientific(star) : link('#/species', 'Find a fish')}</div>${star ? `<div class="image-wrap">${image(star, 0, true)}</div>` : ''}</div>
  <section class="section">${intro('Favourites', '', `<span class="micro">${data.favourites.length} saved</span>`)}${data.favourites.length ? grid(data.favourites.map((id) => byId.get(id))) : empty('A good place to begin.', 'Use the heart on any species to save it here.', link('#/species', 'Browse species'))}</section>
  <section class="section">${intro('Personal Top 10', '', action('top-pick', `${icon('plus')} Add or replace`))}${data.top.length ? ordered(data.top, 'top') : empty('The ranking is yours.', 'Pick up to ten fish and put them in the order you want.')}</section>
  <section class="section">${intro('Collections', '', action('edit-collection', `${icon('plus')} New collection`))}${data.collections.length ? `<div class="collection-grid">${data.collections.map((group) => collectionCard(group, 'personal')).join('')}</div>` : empty('Make a collection of your own.', 'Group fish by colour, shape or anything that catches your eye.')}</section>
  <section class="section">${intro('Notes', '')}${notes.length ? `<div class="split">${notes.map(([id, note]) => `<article class="panel"><h3><a href="${fishLink(id)}">${attr(byId.get(id).name)}</a></h3><p class="saved-note">${attr(note)}</p>${action('note', 'Edit note', dataAttrs(id))}</article>`).join('')}</div>` : empty('No notes yet.', 'Open a dossier to save a thought about a species.')}</section>
  <section class="panel"><h3>Library backup</h3><div class="actions">${action('export', 'Export JSON')}${action('import', 'Import JSON')}</div></section></div>`;
}

function personalPage(group) {
  return `<div class="shell">${pageHead(attr(group.title), 'Your collection', attr(group.description))}${link('#/my-fishes', 'My Fishes', 'back')}
  ${group.cover ? `<div class="user-hero section"><div><p class="eyebrow">Collection cover</p><h2>${attr(byId.get(group.cover).name)}</h2></div><div class="image-wrap">${image(byId.get(group.cover), 0, true)}</div></div>` : ''}
  <div class="actions result-count">${action('collection-fish', 'Add fish', dataAttrs(group.id))}${action('edit-collection', 'Edit collection', dataAttrs(group.id))}${action('delete-collection', 'Delete collection', dataAttrs(group.id))}</div>${group.items.length ? ordered(group.items, 'collection', group.id) : empty('This collection is empty.', 'Choose fish to add here, or save them from any dossier.')}</div>`;
}

const nav = [
  ['discover', 'Discover'],
  ['species', 'Species'],
  ['explore', 'Explore'],
  ['my-fishes', 'My Fishes'],
];

function renderHeader() {
  const active = route.page === 'fish' ? 'species' : route.page === 'collections' ? 'discover' : route.page;
  header.innerHTML = `<div class="shell topbar">${brand}<nav class="nav" aria-label="Main navigation">${nav.map(([key, title]) => `<a href="#/${key}" ${key === active ? 'aria-current="page"' : ''}>${title}</a>`).join('')}</nav><div class="tools"><button type="button" class="search-button" aria-label="Search the field guide" data-action="search">${icon('search')}<kbd aria-hidden="true">/</kbd></button></div></div>`;
}

function renderPage() {
  const { page, id } = route;
  const fish = byId.get(id);
  const editorial = collections.find((group) => group.id === id);
  const personal = state().collections.find((group) => group.id === id);
  let content;
  let title = nav.find(([key]) => key === page)?.[1];
  if (page === 'discover') content = discover();
  if (page === 'species' || page === 'explore') content = catalogPage(page === 'explore');
  if (page === 'fish' && fish) {
    title = fish.name;
    content = profile(fish);
  }
  if (page === 'collections' && editorial) {
    title = editorial.name;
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
    `<div class="shell">${pageHead('Page not found', 'Weird Fishes')}${link('#/discover', 'Back to Discover')}</div>`;
  document.title =
    page === 'discover'
      ? 'Weird Fishes — An appreciation of fish'
      : `${title ?? 'Page not found'} — Weird Fishes`;
  refreshResults();
}

function navigate(focus = false) {
  const hash = location.hash;
  if (hash === '#content') {
    main.focus();
    return;
  }
  if (dialog.open) dialog.close();
  toast.textContent = '';
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  const [page, id = ''] = path.split('/');
  route = { page: page || 'discover', id, params: new URLSearchParams(query) };
  filters = readFilters(route.params);
  visibleResults = resultBatch;
  renderHeader();
  renderPage();
  if (focus) main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  if (route.page === 'explore' && route.params.get('view') === 'shape')
    document.querySelector('#morphology')?.scrollIntoView({ block: 'center' });
}

function modal(title, content, lightbox = false) {
  dialog.classList.toggle('lightbox', lightbox);
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.innerHTML = `<h2 class="dialog-heading" id="dialog-title">${title}</h2><button class="icon-button dialog-close" type="button" data-action="close" aria-label="Close dialog">${icon('close')}</button>${content}`;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('[autofocus]') ?? dialog.querySelector('.dialog-close')).focus();
}

function form(type, content, submit, extra = '') {
  return `<form data-form="${type}">${content}<p class="dialog-error" role="alert" hidden></p><div class="dialog-actions"><button class="button primary" type="submit">${submit}</button>${extra}</div></form>`;
}

function searchModal() {
  modal(
    'Search the field guide',
    `<form data-form="search"><label class="field">Name or scientific name<input autofocus type="search" id="global-query" autocomplete="off"></label><button class="button" type="submit">See all matches ${icon('arrow')}</button></form><div class="search-results" id="search-preview" aria-live="polite"></div>`,
  );
  updateSearch();
}

function updateSearch() {
  const query = dialog.querySelector('#global-query').value;
  const results = query.trim() ? catalog.filter((fish) => matchesText(fish, query)).slice(0, 7) : [];
  dialog.querySelector('#search-preview').innerHTML = results.length
    ? results
        .map(
          (fish) => `<a href="${fishLink(fish.id)}"><span>${attr(fish.name)}</span>${scientific(fish)}</a>`,
        )
        .join('')
    : query.trim()
      ? '<p class="muted">No matching fish.</p>'
      : '';
}

function fishSelect(available, selected = '', label = 'Choose a fish') {
  return `<label class="field">${label}<select name="fish" aria-label="${attr(label)}" required autofocus>${option('', 'Select a species', selected)}${available.map((fish) => option(fish.id, fish.name, selected)).join('')}</select></label>`;
}

function topModal(id = '') {
  const top = state().top;
  const existing = top.indexOf(id);
  const available = catalog.filter((fish) => !top.includes(fish.id) || fish.id === id);
  const places = top.map((fishId, index) =>
    option(fishId, `#${index + 1} ${byId.get(fishId).name}`, top.length === 10 ? top.at(-1) : ''),
  );
  modal(
    'Personal Top 10',
    existing < 0
      ? form(
          'top',
          `${fishSelect(available, id)}<label class="field">Position<select name="replace" aria-label="Position">${top.length < 10 ? option('', `Add at #${top.length + 1}`, '') : ''}${places.join('')}</select></label>`,
          'Save to Top 10',
        )
      : `<p>${attr(byId.get(id).name)} is #${existing + 1} in your ranking.</p>${form('top-remove', `<input type="hidden" name="fish" value="${id}">`, 'Remove from Top 10', link('#/my-fishes', 'See my ranking'))}`,
  );
}

function noteModal(id) {
  const note = state().notes[id] ?? '';
  modal(
    `Note on ${attr(byId.get(id).name)}`,
    form(
      'note',
      `<input type="hidden" name="fish" value="${id}"><label class="field">Your note<textarea autofocus name="note" aria-label="Your note" maxlength="1200" required>${attr(note)}</textarea></label>`,
      'Save note',
      note ? action('delete-note', 'Delete note', dataAttrs(id)) : '',
    ),
  );
}

function editCollection(id, attach = '') {
  const group = state().collections.find((item) => item.id === id);
  const covers = group?.items ?? [];
  collectionMode = { id, attach };
  modal(
    group ? 'Edit collection' : 'New collection',
    form(
      'collection',
      `<label class="field">Name<input autofocus name="title" maxlength="70" value="${attr(group?.title)}" required></label><label class="field">Description<textarea name="description" maxlength="300">${attr(group?.description)}</textarea></label>${covers.length ? `<label class="field">Cover<select name="cover" aria-label="Cover">${covers.map((fishId) => option(fishId, byId.get(fishId).name, group.cover)).join('')}</select></label>` : ''}`,
      group ? 'Save collection' : 'Create collection',
    ),
  );
}

function addToCollection(id) {
  const existing = state().collections.filter((group) => !group.items.includes(id));
  const create = action('new-with-fish', 'New collection', dataAttrs(id));
  const choices = `<input type="hidden" name="fish" value="${id}"><label class="field">Choose a collection<select autofocus name="group" aria-label="Choose a collection" required>${existing.map((group) => option(group.id, group.title)).join('')}</select></label>`;
  modal(
    'Add to a collection',
    existing.length
      ? form('add-to-collection', choices, 'Add fish', create)
      : `<p class="muted">There are no collections waiting for this fish.</p><div class="dialog-actions">${create}</div>`,
  );
}

function addCollectionFish(id) {
  const group = state().collections.find((item) => item.id === id);
  const available = catalog.filter((fish) => !group.items.includes(fish.id));
  modal(
    'Add fish',
    available.length
      ? form(
          'add-to-collection',
          `<input type="hidden" name="group" value="${id}">${fishSelect(available)}`,
          'Add fish',
        )
      : '<p>Every species is already in this collection.</p>',
  );
}

function zoom(id, index) {
  const fish = byId.get(id);
  const media = fish.images[index];
  modal(
    attr(fish.name),
    `<figure><img src="${attr(media.path)}" alt="${attr(`${fish.name}, ${media.kind.toLowerCase()}`)}"><figcaption>${imageCredit(media)}</figcaption></figure>${fish.images.length > 1 ? `<div class="actions result-count">${action('zoom', 'Previous', dataAttrs(id, (index + fish.images.length - 1) % fish.images.length))}<span class="micro">${index + 1} / ${fish.images.length}</span>${action('zoom', 'Next', dataAttrs(id, (index + 1) % fish.images.length))}</div>` : ''}`,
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
    move ? 'Order updated.' : 'Fish removed.',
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
          control.innerHTML = `${icon('heart')} ${added ? 'Favourited' : 'Favourite'}`;
        else {
          const label = `${added ? 'Remove' : 'Add'} ${byId.get(button.dataset.id).name} ${added ? 'from' : 'to'} favourites`;
          control.setAttribute('aria-label', label);
          control.title = label;
        }
      }
    }
    setStatus(added ? 'Added to favourites.' : 'Removed from favourites.');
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
    }, 'Note deleted.'),
  'edit-collection': (button) => editCollection(button.dataset.id),
  'new-with-fish': (button) => editCollection('', button.dataset.id),
  'add-collection': (button) => addToCollection(button.dataset.id),
  'collection-fish': (button) => addCollectionFish(button.dataset.id),
  'delete-collection': (button) => {
    const group = state().collections.find((item) => item.id === button.dataset.id);
    modal(
      'Delete this collection?',
      `<p>${attr(group.title)} will be removed from your library.</p>${form('delete-collection', `<input type="hidden" name="group" value="${attr(group.id)}">`, 'Delete collection', action('close', 'Cancel'))}`,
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
    }, 'Top 10 updated.'),
  'top-remove': (form) =>
    apply((data) => {
      data.top = data.top.filter((id) => id !== form.get('fish'));
    }, 'Removed from your Top 10.'),
  note: (form) =>
    apply((data) => {
      const note = form.get('note').trim();
      if (!note) throw new Error('Write a note before saving.');
      data.notes[form.get('fish')] = note;
    }, 'Note saved.'),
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
      id ? 'Collection updated.' : 'Collection created.',
    );
  },
  'add-to-collection': (form) =>
    apply((data) => {
      const group = data.collections.find((item) => item.id === form.get('group'));
      if (!group) throw new Error('This collection has changed.');
      const id = form.get('fish');
      if (!group.items.includes(id)) group.items.push(id);
      group.cover ??= id;
    }, 'Fish added to the collection.'),
  'delete-collection': (form) => {
    apply((data) => {
      data.collections = data.collections.filter((group) => group.id !== form.get('group'));
    }, 'Collection deleted.');
    location.hash = '#/my-fishes';
  },
  import: () => {
    apply(null, 'Library restored.', importDraft);
    importDraft = null;
  },
};

function showError(error) {
  const area = dialog.open && dialog.querySelector('.dialog-error');
  if (area) {
    area.textContent = error.message;
    area.hidden = false;
  } else setStatus(error.message);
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
        'Restore this backup?',
        `<p>The backup will replace the favourites, ranking, collections and notes in this browser.</p>${form('import', '', 'Restore library', action('close', 'Cancel'))}`,
      );
    } catch (error) {
      setStatus(error instanceof SyntaxError ? 'The file does not contain valid JSON.' : error.message);
    }
  });
  main.addEventListener(
    'error',
    (event) => {
      if (!event.target.matches('img.fish-image')) return;
      const fallback = document.createElement('div');
      fallback.className = 'image-missing';
      fallback.textContent = 'Image could not be loaded';
      event.target.replaceWith(fallback);
    },
    true,
  );
}

async function start() {
  try {
    const response = await fetch('data/catalog.json');
    if (!response.ok) throw new Error('Catalogue unavailable');
    catalog = await response.json();
    if (!Array.isArray(catalog) || !catalog.length) throw new Error('Catalogue empty');
    byId = new Map(catalog.map((fish) => [fish.id, fish]));
    library = createLibrary(new Set(byId.keys()));
    footer.innerHTML = `<div class="shell footer-inner"><div>${brand}<p class="micro">An independent field guide</p></div><p class="micro">${catalog.length} species · An appreciation of fish</p></div>`;
    events();
    navigate();
    fetch('data/world.json')
      .then((response) => (response.ok ? response.json() : ''))
      .then((path) => {
        world = typeof path === 'string' ? path : '';
        if (world && route.page === 'fish' && !dialog.open) renderPage();
      })
      .catch(() => {});
    setInterval(() => {
      if (route.page === 'discover' && featured().id !== currentFeature && !dialog.open) renderPage();
    }, 60_000);
  } catch (error) {
    console.error(error);
    renderHeader();
    main.innerHTML = `<div class="shell loading">${empty('The catalogue could not be opened.', 'Reload the page to try again.')}</div>`;
  }
}

start();
