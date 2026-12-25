// The member app (v0.9): map areas, languages, interface words and the daily verse list.

/** Rough centre of each neighbourhood. The map only ever shows these points, never where a person is. */
export const AREA_CENTRES: Record<string, [number, number]> = {
  Ikoyi: [6.4541, 3.4346],
  'Victoria Island': [6.4281, 3.4219],
  Lekki: [6.4474, 3.4723],
  Ajah: [6.4682, 3.5852],
  Yaba: [6.5095, 3.3711],
  Surulere: [6.4999, 3.3536],
  Ikeja: [6.6018, 3.3515],
  Gbagada: [6.555, 3.3895],
  Maryland: [6.5711, 3.3676],
  Agege: [6.618, 3.3209],
  Ikorodu: [6.6194, 3.5105],
  Igando: [6.553, 3.245],
  'Mainland (other)': [6.53, 3.36],
  'Island (other)': [6.45, 3.45],
};

/** Where the map marks the church. Ikoyi's centre, not a street address. */
export const CHURCH_PIN: [number, number] = [6.4541, 3.4346];

/** Nearest neighbourhood to a point, worked out on the phone. The point itself is never sent. */
export function nearestArea(lat: number, lng: number): { area: string; km: number } {
  let best = { area: 'Ikoyi', km: Infinity };
  for (const [area, [a, b]] of Object.entries(AREA_CENTRES)) {
    if (area.includes('(other)')) continue;
    const km = haversineKm(lat, lng, a, b);
    if (km < best.km) best = { area, km };
  }
  return best;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(lat2 - lat1);
  const dLng = r(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const LANGUAGES = [
  { id: 'en', name: 'English', aiName: 'English' },
  { id: 'pcm', name: 'Naija Pidgin', aiName: 'Nigerian Pidgin English' },
  { id: 'yo', name: 'Yorùbá', aiName: 'Yoruba' },
  { id: 'ig', name: 'Igbo', aiName: 'Igbo' },
  { id: 'ha', name: 'Hausa', aiName: 'Hausa' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['id'];

export const languageName = (id: string) => LANGUAGES.find(l => l.id === id)?.aiName ?? 'English';

/**
 * Interface words for the member app. English is the source. The other four are drafts written for this demo:
 * have a native speaker at TWB check them before real use. Anything missing falls back to English.
 */
const EN = {
  home: 'Home',
  hubs: 'Hubs',
  play: 'Play',
  map: 'Near me',
  me: 'Me',
  welcomeBack: 'Welcome back',
  youBelong: 'There is a place for you here.',
  nextService: 'Next service',
  yourJourney: 'Your journey',
  todaysWord: "Today's word",
  streak: 'week streak',
  exploreHubs: 'Explore hubs',
  forYou: 'Picked for you',
  allHubs: 'All hubs',
  join: 'Join',
  joined: 'Joined',
  leave: 'Leave',
  members: 'members',
  askCarex: 'Ask CareX',
  carexHello: "Hi, I'm CareX. I look after this hub. Ask me anything about it, or about TWB.",
  typeMessage: 'Type a message',
  send: 'Send',
  post: 'Post',
  shareWithHub: 'Share something with the hub',
  postHeld: 'Your post is waiting for a quick safety check, so it is not shown yet.',
  talkToPastor: 'Talk to a pastor',
  pastorAsked: 'A pastor from the team will reach out to you. You are not alone.',
  mapTitle: 'TWB near you',
  mapIntro: 'See how many people from TWB live around you. Only neighbourhoods are shown, never homes.',
  useMyLocation: 'Find my neighbourhood',
  showMe: 'Show my first name in my neighbourhood',
  settings: 'Settings',
  language: 'Language',
  textSize: 'Text size',
  contrast: 'Stronger contrast',
  calm: 'Calm mode (less movement)',
  yourData: 'Your details',
  draftNote: 'Translations are drafts. Tell the Red Carpet team if something reads wrong.',
};

type Strings = typeof EN;

const PCM: Partial<Strings> = {
  home: 'Home',
  hubs: 'Hubs',
  map: 'Near me',
  me: 'Me',
  welcomeBack: 'Welcome back o',
  youBelong: 'Place dey for you for here.',
  nextService: 'Next service',
  yourJourney: 'Your waka for TWB',
  todaysWord: 'Word for today',
  exploreHubs: 'Check the hubs',
  forYou: 'We pick am for you',
  allHubs: 'All the hubs',
  join: 'Join',
  joined: 'You don join',
  leave: 'Comot',
  askCarex: 'Ask CareX',
  carexHello: 'How far, na me be CareX. I dey take care of this hub. Ask me anything about am, or about TWB.',
  typeMessage: 'Type your message',
  send: 'Send',
  talkToPastor: 'Talk to pastor',
  pastorAsked: 'One pastor from the team go reach you. You no dey alone.',
  mapTitle: 'TWB people near you',
  useMyLocation: 'Find my area',
  language: 'Language',
};

const YO: Partial<Strings> = {
  home: 'Ilé',
  hubs: 'Àwọn ẹgbẹ́',
  play: 'Eré',
  welcomeBack: 'Ẹ káàbọ̀ padà',
  youBelong: 'Àyè wà fún ọ níbí.',
  nextService: 'Ìsìn tó kàn',
  todaysWord: 'Ọ̀rọ̀ òní',
  join: 'Darapọ̀',
  joined: 'O ti darapọ̀',
  askCarex: 'Bi CareX léèrè',
  carexHello: 'Ẹ n lẹ́, CareX ni mí. Mo ń tọ́jú ẹgbẹ́ yìí. Bi mí ní ohunkóhun nípa rẹ̀, tàbí nípa TWB.',
  send: 'Fi ránṣẹ́',
  talkToPastor: 'Bá pásítọ̀ sọ̀rọ̀',
  pastorAsked: 'Pásítọ̀ kan láti inú ẹgbẹ́ yóò kàn sí ọ. O kò dá wà.',
  language: 'Èdè',
};

const IG: Partial<Strings> = {
  home: 'Ụlọ',
  welcomeBack: 'Nnọọ ọzọ',
  youBelong: 'Ebe dị maka gị ebe a.',
  nextService: 'Ofufe na-esote',
  todaysWord: 'Okwu taa',
  join: 'Sonye',
  joined: 'Ị sonyela',
  askCarex: 'Jụọ CareX',
  carexHello: 'Ndewo, abụ m CareX. Ana m elekọta otu a. Jụọ m ihe ọ bụla gbasara ya, ma ọ bụ gbasara TWB.',
  send: 'Zipu',
  talkToPastor: 'Gwa onye pastọ okwu',
  pastorAsked: 'Otu onye pastọ ga-akpọtụrụ gị. Ị nọghị naanị gị.',
  language: 'Asụsụ',
};

const HA: Partial<Strings> = {
  home: 'Gida',
  welcomeBack: 'Barka da dawowa',
  youBelong: 'Akwai wuri domin ka a nan.',
  nextService: 'Ibada ta gaba',
  todaysWord: 'Kalmar yau',
  join: 'Shiga',
  joined: 'Ka shiga',
  askCarex: 'Tambayi CareX',
  carexHello: 'Sannu, ni ne CareX. Ina kula da wannan rukuni. Tambaye ni komai game da shi, ko game da TWB.',
  send: 'Aika',
  talkToPastor: 'Yi magana da fasto',
  pastorAsked: 'Wani fasto daga cikin ƙungiyar zai tuntuɓe ka. Ba kai kaɗai ba ne.',
  language: 'Harshe',
};

const ALL: Record<string, Partial<Strings>> = { en: EN, pcm: PCM, yo: YO, ig: IG, ha: HA };

/** "1 member", "12 members". Only English changes the word; the other languages use one word for both. */
export const memberCount = (n: number, w: { members: string }) => `${n} ${n === 1 && w.members === 'members' ? 'member' : w.members}`;

export function words(lang: string): Strings {
  return { ...EN, ...(ALL[lang] ?? {}) };
}

/** Public-domain World English Bible references for the daily verse, fetched from bible-api.com. */
export const DAILY_VERSES = [
  'Psalms 68:6',
  'Romans 15:7',
  'Ephesians 2:19',
  'Matthew 11:28',
  'Isaiah 41:10',
  'John 13:34',
  'Hebrews 10:24',
  'Galatians 6:2',
  'Psalms 133:1',
  '1 Peter 4:10',
  'Proverbs 27:17',
  'Philippians 4:6',
  'Joshua 1:9',
  'Lamentations 3:22',
  'Psalms 46:1',
  'Matthew 18:20',
  'Acts 2:46',
  'Colossians 3:14',
  '1 Thessalonians 5:11',
  'Ruth 1:16',
  'Isaiah 43:19',
  '2 Corinthians 5:17',
  'Micah 6:8',
  'Psalms 121:8',
  'Zephaniah 3:17',
  'Numbers 6:24',
  'John 15:5',
  'Romans 12:10',
  'Jeremiah 29:11',
  'Psalms 23:1',
];

/** The verse reference for a Lagos date (YYYY-MM-DD): the same verse for everyone that day. */
export function verseFor(date: string): string {
  const day = Math.floor(new Date(`${date}T12:00:00Z`).getTime() / 86400000);
  return DAILY_VERSES[((day % DAILY_VERSES.length) + DAILY_VERSES.length) % DAILY_VERSES.length];
}

/** Nigeria's national emergency number. CareX gives it for any sign of danger. */
export const EMERGENCY = '112';

/** Week streak: consecutive ISO-style weeks (Monday start) in which the member opened the app or came to church. */
export function weekStreak(weeks: string[], thisWeek: string): number {
  const set = new Set(weeks);
  let n = 0;
  const d = new Date(`${thisWeek}T12:00:00Z`);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return n;
}

/** "How are you today?" for the Daily Dose. Chosen on the phone, used for that day's words, never stored. */
export const MOODS = ['Grateful', 'Hopeful', 'Joyful', 'Tired', 'Stretched', 'Anxious', 'Lonely', 'Unsure'] as const;
export type Mood = (typeof MOODS)[number];

/** The address people share. A short code says who invited them; it carries no personal details. */
export function inviteUrl(base: string, code: string): string {
  return `${base}#/join?ref=${encodeURIComponent(code)}`;
}
