const KEY = 'weird-fishes.library';
const VERSION = 1;
const empty = () => ({ version: VERSION, favourites: [], top: [], collections: [], notes: {} });
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const unique = (list) => [...new Set(list)];

export function normalise(data, ids) {
  if (!record(data) || (data.version !== 0 && data.version !== VERSION)) {
    throw new Error('This backup uses an unsupported format.');
  }
  const source = data.version === 0 ? { ...data, favourites: data.favourites ?? data.favorites } : data;
  if (
    !Array.isArray(source.favourites) ||
    !Array.isArray(source.top) ||
    !Array.isArray(source.collections) ||
    !record(source.notes)
  ) {
    throw new Error('This file is missing library data.');
  }
  const fishList = (list) => unique(list.filter((value) => ids.has(value)));
  const collectionIds = new Set();
  const collections = source.collections.map((item) => {
    if (
      !record(item) ||
      typeof item.id !== 'string' ||
      !/^[\w-]{1,70}$/.test(item.id) ||
      collectionIds.has(item.id) ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      typeof item.description !== 'string' ||
      !Array.isArray(item.items)
    ) {
      throw new Error('This file has an invalid collection.');
    }
    collectionIds.add(item.id);
    const items = fishList(item.items);
    return {
      id: item.id,
      title: item.title.trim().slice(0, 70),
      description: item.description.trim().slice(0, 300),
      items,
      cover: items.includes(item.cover) ? item.cover : (items[0] ?? null),
    };
  });
  const notes = Object.fromEntries(
    Object.entries(source.notes)
      .filter(([id, value]) => ids.has(id) && typeof value === 'string' && value.trim())
      .map(([id, value]) => [id, value.trim().slice(0, 1200)]),
  );
  return {
    version: VERSION,
    favourites: fishList(source.favourites),
    top: fishList(source.top).slice(0, 10),
    collections,
    notes,
  };
}

export function createLibrary(ids) {
  let value = empty();
  let error = '';
  let writable = true;
  const read = (raw) => (raw === null ? empty() : normalise(JSON.parse(raw), ids));
  try {
    value = read(localStorage.getItem(KEY));
  } catch {
    writable = false;
    error =
      'Saved library data could not be opened. You can export the original data or restore a valid backup.';
  }
  return {
    key: KEY,
    get value() {
      return value;
    },
    get error() {
      return error;
    },
    raw() {
      try {
        return !writable ? localStorage.getItem(KEY) : null;
      } catch {
        return null;
      }
    },
    reload(raw) {
      try {
        value = read(raw);
        writable = true;
        error = '';
      } catch {
        writable = false;
        error = 'The saved library has an invalid format. You can restore a valid backup.';
      }
    },
    save(change, replacement) {
      if (!writable && !replacement) throw new Error(error);
      let draft;
      try {
        draft = replacement ?? read(localStorage.getItem(KEY));
      } catch {
        throw new Error('The saved library could not be opened.');
      }
      change?.(draft);
      const checked = normalise(draft, ids);
      try {
        localStorage.setItem(KEY, JSON.stringify(checked));
      } catch {
        throw new Error('Your browser could not save the library. Your previous data are still available.');
      }
      value = checked;
      writable = true;
      error = '';
    },
  };
}
