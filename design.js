export const colours = {
  red: '#d76157',
  orange: '#e5915f',
  yellow: '#ebc66d',
  green: '#8fae80',
  blue: '#669ccc',
  purple: '#a58bc7',
  brown: '#967867',
  gray: '#8b94a2',
  silver: '#b8c2ce',
  black: '#333b4a',
  white: '#e4e6e5',
  clear: '#9abcbf',
};

export const habitats = ['Reef & coast', 'Open ocean', 'Deep sea', 'Freshwater'];
export const shapes = {
  Rounded: 'M6 22C13 2 43 2 51 22c-8 20-38 20-45 0Zm45 0 12-10v20Z',
  Angular: 'M7 25 25 6l23 7 6 13-23 13L7 25Zm47 1 11-12v20Z',
  Elongated: 'M3 23c13-9 35-6 53-2l10-7-2 17-8-7C40 29 18 32 3 23Z',
  Flattened: 'M4 23 25 6l28 17-29 16L4 23Zm48 0 14-9-3 10 3 9Z',
  'Ribbon-like': 'M3 17c15-17 25 20 41 10 8-5 12-7 21-4-10 0-15 17-26 13C26 32 15 13 3 22Z',
  Transparent: 'M4 22c12-12 30-12 48 0L65 11v22L52 22C37 31 16 32 4 22Zm16-1h30m-25 1 4 5m4-5 4 4',
  'Long dorsal fin': 'M4 23C17 8 39 5 54 21l11-8v20l-11-8C34 35 17 36 4 23Zm9-8L28 5l19 8',
  Spiny: 'm4 24 11-9V8l7 6 4-9 6 8 8-6 3 10 11 5 10-10v21l-10-9c-9 11-36 13-50 0Z',
  'Wing-like fins': 'M4 22c11-6 25-8 46 0l12-10v20L50 22C36 32 18 30 4 22Zm12 1L41 4l-6 16m-17 5 23 15-6-12',
  'Unusual appendages':
    'M8 22c9-12 29-8 44 0l12-10v21L52 22c-15 9-32 13-44 0Zm8-7C15 5 6 5 4 12m17 18-9 9m15-9 4 9',
  Striped: 'M5 22c10-15 31-15 48 0l11-10v20L53 22C35 36 15 34 5 22Zm16-10 5 20m5-21 6 18m4-15 4 12',
  Spotted: 'M5 22c10-15 31-15 48 0l11-10v20L53 22C35 36 15 34 5 22Zm15 0h1m8-5h1m6 8h1m7-5h1m-20 7h1',
  'Unusual head shape': 'M4 9h15v8c10-3 24 0 36 5l10-9v18l-10-9c-16 9-28 11-36 5v8H4Z',
};

export const collections = [
  {
    id: 'living-art',
    en: { name: 'Living Art', description: 'For fish that look as though they’ve been painted by hand.' },
    ru: { name: 'Живопись на плавниках', description: 'Рыбы, окраска которых напоминает работу художника.' },
    cover: '004',
  },
  {
    id: 'unconventional-bodies',
    en: { name: 'Unconventional Bodies', description: 'The fish silhouette is open to interpretation.' },
    ru: { name: 'Непривычные силуэты', description: 'Плавники, выросты и углы, меняющие знакомый силуэт рыбы.' },
    cover: '008',
  },
  {
    id: 'alien-life',
    en: { name: 'Alien Life', description: 'Transparent bodies, strange senses and a little light in the dark.' },
    ru: { name: 'Другая жизнь', description: 'Прозрачные тела, необычные органы чувств и блики света в темноте.' },
    cover: '016',
  },
  {
    id: 'giants',
    en: { name: 'Giants', description: 'Six encounters that put our own size into perspective.' },
    ru: { name: 'Гиганты', description: 'Шесть встреч, после которых иначе смотришь на собственный рост.' },
    cover: '019',
  },
  {
    id: 'beyond-the-ocean',
    en: { name: 'Beyond the Ocean', description: 'An assortment from the rivers, streams and floodplains.' },
    ru: { name: 'За пределами океана', description: 'Рыбы рек, ручьёв и затопленных лесов.' },
    cover: '025',
  },
  {
    id: 'hidden-in-plain-sight',
    en: {
      name: 'Hidden in Plain Sight',
      description: 'Among stones, stems and sponges, survival begins with a convincing silhouette.',
    },
    ru: {
      name: 'На виду и незаметны',
      description: 'Среди камней, стеблей и губок выживает тот, чьи очертания сливаются с фоном.',
    },
    cover: '008',
  },
  {
    id: 'underwater-wings',
    en: {
      name: 'Underwater Wings',
      description: 'A closer look at broad fins used to glide, hunt and flash a warning.',
    },
    ru: {
      name: 'Крылья под водой',
      description: 'Широкие плавники для плавного скольжения, охоты и предупреждения об опасности.',
    },
    cover: '022',
  },
  {
    id: 'faces-of-the-reef',
    en: { name: 'Faces of the Reef', description: 'Look past the reef’s colours to study nostrils, lips, lures and armour.' },
    ru: { name: 'Лица рифа', description: 'Присмотритесь к ноздрям, губам, приманкам и панцирям, которые теряются за яркими красками рифа.' },
    cover: '015',
    order: ['015', '009', '007', '016'],
  },
  {
    id: 'inside-the-fish',
    en: { name: 'Almost Invisible', description: 'One fish reveals its eyes through a shield. Another reveals almost its entire body.' },
    ru: { name: 'Почти невидимые', description: 'У одной рыбы сквозь прозрачный купол видны глаза. У другой можно рассмотреть почти всё тело.' },
    cover: '013',
    order: ['013', '017'],
  },
  {
    id: 'danger-in-profile',
    en: { name: 'A Warning in Profile', description: 'A blade at the tail, a fan of venomous spines and a body that inflates into armour.' },
    ru: { name: 'Предупреждение в профиль', description: 'Лезвие у хвоста, веер ядовитых шипов и рыба, способная превратиться в колючий шар.' },
    cover: '002',
    order: ['002', '010', '011'],
  },
];

export const paths = {
  logo: 'M2 12c5-7 12-5 16 0-4 5-11 7-16 0Zm16 0 4-4v8zM7 11h.3m1 5c2-2 2-6 0-8',
  heart: 'M12 20s-8-4.8-8-10a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 5.2-8 10-8 10Z',
  search: 'M16.5 16.5 21 21M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  arrow: 'M3.5 12h16m-6-6 6 6-6 6',
  diagonal: 'M6 18 18 6M8 6h10v10',
  shuffle:
    'M3 6h3c4 0 5 12 10 12h5m-4-4 4 4-4 4M3 18h3c1.6 0 3-2.5 4.3-5m3.3-5.3C14.3 6.7 15.1 6 16 6h5m-4-4 4 4-4 4',
  plus: 'M12 4v16M4 12h16',
  close: 'm6 6 12 12M6 18 18 6',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  back: 'M20 12H4m6-6-6 6 6 6',
  zoom: 'M16 16l5 5m-9-9h-5m2.5-2.5v5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
};
