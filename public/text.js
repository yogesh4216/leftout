/** Cutting texts into sentences, and putting values into words. */

const SENTENCE_END = /\n+|[.!?।]["”’)]*(?=\s+["“‘([•*–-]*[\p{Lu}\p{Lo}\d₹$]|[A-Z][a-z])/gu;
const ABBREVIATION = /(^|[^\p{L}.])(no|nos|dr|mr|mrs|ms|smt|shri|st|rs|e\.g|i\.e|ph|vs|viz|sec|govt|dept)$/iu;
const INITIAL = /(^|[^\p{L}])[A-HJ-UWYZ]$/u;

/**
 * Cut a text into sentences. The AI is only allowed to point at sentence
 * numbers, so every quote on the page is really in the text.
 */
export function sentences(text) {
  const out = [];
  let start = 0;
  const cut = (end) => {
    const sentence = text.slice(start, end).trim();
    if (sentence) out.push(sentence);
    start = end;
  };
  for (const mark of text.matchAll(SENTENCE_END)) {
    const before = text.slice(start, mark.index);
    const letters = before.replace(/[^\p{L}]/gu, '').length;
    // "Rs. 500", "Ph. D." and "1. The family" are not the end of a sentence.
    if (mark[0][0] === '.' && (ABBREVIATION.test(before) || INITIAL.test(before) || letters < 8)) continue;
    cut(mark.index + mark[0].length);
  }
  cut(text.length);
  return out;
}

export const numbered = (text) =>
  sentences(text)
    .map((sentence, i) => `${i + 1}. ${sentence.replace(/\s+/g, ' ')}`)
    .join('\n');

export function showValue(fact, value) {
  if (fact.type !== 'number') return String(value);
  if (fact.unit === '%') return `${value}%`;
  if (fact.unit === '$') return `$${Number(value).toLocaleString('en-US')}`;
  const number = Number(value).toLocaleString('en-IN');
  if (fact.unit === '₹') return `₹${number}`;
  return fact.unit ? `${number} ${fact.unit}` : number;
}

/** What is different about this person, such as "Attendance last year: 70%". */
export function describe(doc, { person, changed }) {
  if (!changed.length) return 'Fits every rule';
  return changed
    .map((id) => {
      const fact = doc.facts.find((f) => f.id === id);
      return `${fact.label}: ${showValue(fact, person[id])}`;
    })
    .join(', ');
}
