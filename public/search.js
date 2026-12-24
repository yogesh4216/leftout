/**
 * Finding a scheme by its name. People type names the way they hear them, so
 * "PM Kisan", "PMKISAN" and "pradhanmantri kishan yojna" all find the same scheme.
 */

const set = (words) => new Set(words.split(' '));
const SMALL = set('a an and by for from in of on or the to under with');
/** Words people add that do not help to tell one scheme from another. */
const FILLER = set(
  'scheme schemes yojana yojna programme program govt government sarkari apply online form registration eligibility rules details',
);
/** Everyday words that the English names say differently. */
const MEANS = {
  vidhwa: 'widow',
  vridha: 'old',
  viklang: 'disab',
  divyang: 'disab',
  handicapped: 'disab',
  chhatravritti: 'scholarship',
  chatravritti: 'scholarship',
  rojgar: 'employment',
  rozgar: 'employment',
  beti: 'girl',
  house: 'housing',
  makan: 'housing',
  ghar: 'housing',
};

const words = (text) =>
  text
    .toLowerCase()
    .replace(/[’'"]/g, '')
    .match(/[\p{L}\p{N}]+/gu) || [];
const joinPM = (text) => text.toLowerCase().replace(/pradhan\s*mantri|prime\s*minister[’'s]*/g, 'pm');

/** How a word sounds, roughly: "beema" is "bima", "kishan" is "kisan", "samridhi" is "samriddhi". */
const sound = (word) =>
  word
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([bcdgjkpst])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');

/** How many letters must change to turn "typed" into the start of "word". */
function distance(typed, word) {
  let row = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i++) {
    const next = [i];
    for (let j = 1; j <= word.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return Math.min(...row);
}

const pairs = (list) => list.slice(1).map((word, i) => list[i] + word);

function describe(scheme) {
  const plain = words(scheme.title);
  const name = [...new Set([...words(joinPM(scheme.title)), ...plain])];
  const main = plain.filter((word) => !SMALL.has(word));
  const id = words(scheme.id);
  return {
    scheme,
    name,
    length: main.filter((word) => !FILLER.has(word)).length,
    joined: [...pairs(plain), ...pairs(id), id.join('')],
    initials: [main, plain].map((list) => list.map((word) => word[0]).join('')).concat(id.join('')),
    extra: words(`${scheme.words} ${scheme.ministry}`),
    sounds: [...name, ...pairs(plain)].map(sound),
  };
}

const starts = (list, typed) => list.some((word) => word.startsWith(typed));

/** How well one typed word fits a scheme, from 0 (not at all) to 1. */
function fit(typed, one, loose) {
  if (one.name.includes(typed) || one.initials.includes(typed)) return 1;
  if (starts(one.name, typed)) return 0.8;
  if (typed.length < 3) return 0;
  if (starts(one.joined, typed) || starts(one.initials, typed)) return 0.7;
  const heard = sound(typed);
  if (heard.length > 2 && starts(one.sounds, heard)) return 0.6;
  const inside = (letters) => (typed.length > 3 ? letters.includes(typed) : letters.slice(1).endsWith(typed));
  if (one.initials.some(inside)) return 0.5; // "nrega" in "mgnrega", "jrf" in "ijrf"
  if (starts(one.extra, typed)) return 0.3;
  const allowed = loose && heard.length > 3 ? (heard.length > 7 ? 2 : 1) : 0;
  const near = (word) => word[0] === heard[0] && distance(heard, word) <= allowed;
  return allowed && (one.sounds.some(near) || (heard.length > 4 && one.initials.some(near))) ? 0.2 : 0;
}

function score(typed, one, loose) {
  const isFiller = (word) => SMALL.has(word) || FILLER.has(word) || /^20\d\d$/.test(word);
  const main = typed.filter((word) => !isFiller(word));
  const needed = main.length ? main : typed;
  const together = pairs(typed);
  let sum = 0;
  for (const word of needed) {
    const at = typed.indexOf(word);
    // "start up" is also "startup"
    const both = [together[at - 1], together[at]].some((pair) => pair && one.name.includes(pair));
    const best = both ? 1 : Math.max(...[word, MEANS[word]].filter(Boolean).map((w) => fit(w, one, loose)));
    if (!best) return 0;
    sum += best;
  }
  const first = one.name[0].startsWith(typed[0]) ? 0.1 : 0;
  const share = Math.min(1, needed.length / one.length); // a short name that says little else comes first
  return sum / needed.length + first + share * 0.3;
}

/** Give it the schemes once. Then ask with what was typed; the best fit comes first. */
export function makeSearch(schemes) {
  const all = schemes.map(describe);
  return function find(text) {
    const typed = words(joinPM(text));
    if (typed.join('').length < 2) return [];
    const look = (loose) =>
      all
        .map((one) => ({ one, points: score(typed, one, loose) }))
        .filter(({ points }) => points > 0)
        .sort((a, b) => b.points - a.points || a.one.scheme.title.localeCompare(b.one.scheme.title, 'en'))
        .map(({ one }) => one.scheme);
    const exact = look(false);
    return exact.length ? exact : look(true); // spelling mistakes only count when nothing else fits
  };
}
