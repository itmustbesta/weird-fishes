import { russian } from './translations.js?v=2.1';

const key = 'weird-fishes.language';

function initialLanguage() {
  try {
    return localStorage.getItem(key) === 'en' ? 'en' : 'ru';
  } catch {
    return 'ru';
  }
}

export let language = initialLanguage();

export function setLanguage(next) {
  language = next;
  try {
    localStorage.setItem(key, next);
  } catch {
    // The current page can still switch languages if storage is unavailable.
  }
}

export function t(english, values = {}) {
  const template = language === 'ru' && Object.hasOwn(russian, english) ? russian[english] : english;
  return template.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

export const number = (value) => new Intl.NumberFormat(language).format(value);
