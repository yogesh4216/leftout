/** Turns a checked document into what the page shows: people, cards and the list of rules. No AI, no page code. */
import { check, judge, keyOf } from './engine.js';
import { fixesOf, withFixes } from './fixes.js';
import { describe, sentences } from './text.js';

/** In the order of the four drawn figures: girl, man, older man, woman in a sari. */
const NAMES = [
  'Asha',
  'Imran',
  'Joseph',
  'Meera',
  'Noor',
  'Dev',
  'Ravi',
  'Lakshmi',
  'Sara',
  'Kabir',
  'Tenzin',
  'Priya',
];

const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** An answer is called wrong only if the last check agrees: it had to find the rule, and no line that covers it. */
function isSure(doc, kind, note) {
  if (!doc.live) return true;
  if (!note) return false;
  return kind === 'wrong-yes' ? note.rule > 0 && !note.hint : !note.rule && note.hint > 0;
}

function whyUnsure(doc, kind, note) {
  if (!note) return 'The AI did not double-check this person.';
  const line = sentences(doc.message)[note.hint - 1]?.replace(/^[•*–-]\s*/, '');
  if (kind === 'wrong-yes') {
    if (!note.rule) return 'The last check was not sure that the rules say no here.';
    if (line) return `The last check thinks this line of the message covers it: “${line}”`;
  } else {
    if (line) return `The message says no: “${line}” The AI was not sure if the rules say no too.`;
    if (!note.rule) return 'The last check was not sure that the message says no here.';
  }
  return 'The AI read this in two different ways.';
}

/** What every card has: who gets which answer, how sure that is, and the line that would help. */
function cardBase(doc, { id, kind }, fixes) {
  const note = doc.notes?.[id];
  const sure = isSure(doc, kind, note);
  const wrongYes = kind === 'wrong-yes';
  return {
    messageSays: wrongYes ? 'yes' : 'no',
    rulesSay: wrongYes ? 'no' : 'yes',
    sure,
    why: sure ? '' : whyUnsure(doc, kind, note),
    // Offer the line only if the last check found the rule behind it.
    fix: sure || (wrongYes && note?.rule) ? fixes.find((fix) => fix.id === id) : undefined,
  };
}

/** The card for one of the engine's people. */
function testedCard(doc, x, i, fixes) {
  const wrongYes = x.kind === 'wrong-yes';
  const cause = wrongYes
    ? x.rules.find((rule) => rule.fix) || x.rules[0]
    : x.told.find((t) => t.to) || x.told[0];
  const rule = wrongYes
    ? cause
    : doc.rules.find((r) => r.id === cause.swap) ||
      doc.rules.find((r) => r.when.some((condition) => x.changed.includes(condition.fact)));
  const id = doc.live ? keyOf(x) : cause.id;
  // No rule of the first reading is about this person: show the one that the last check found.
  const checked = sentences(doc.official)[doc.notes?.[id]?.rule - 1];
  return {
    id,
    person: keyOf(x),
    name: cause.name || NAMES[i % NAMES.length],
    face: cause.face ?? i,
    who: doc.live
      ? doc.notes[id]?.who || `(${describe(doc, x)})`
      : cause.who.replace(/\{(\w+)\}/g, (_, fact) => x.person[fact]),
    quote: rule?.quote || checked || '',
    rules: x.rules,
    ...cardBase(doc, { id, kind: x.kind }, fixes),
  };
}

/** The card for someone only the second reading found. */
const foundCard = (doc, { id, s, who, kind }, i, fixes) => ({
  id,
  person: id,
  name: NAMES[i % NAMES.length],
  face: i,
  who: doc.notes[id]?.who || who,
  quote: sentences(doc.official)[s - 1],
  rules: [],
  ...cardBase(doc, { id, kind }, fixes),
});

/**
 * @param doc    a saved example, or the result of read()
 * @param added  ids of the suggested lines that are already in the message
 */
export function report(doc, added = []) {
  const first = check(doc);
  const fixes = fixesOf(doc);
  // Test the same people again after a fix, so that nobody disappears from the queue.
  const now = doc.live ? first : judge(withFixes(doc, added), first.people);

  const tested = first.wrong.map((x, i) => testedCard(doc, x, i, fixes));
  const others = doc.found || [];
  const found = others.map((x, i) => foundCard(doc, x, tested.length + i, fixes));
  const cards = [...tested, ...found].sort((a, b) => b.sure - a.sure);
  for (const card of cards) card.fixed = added.includes(card.id);

  const cardOf = Object.fromEntries(cards.map((card) => [card.person, card]));
  const statusOf = (card) => (!card || card.fixed ? 'ok' : card.sure ? 'wrong' : 'unsure');
  const people = now.people.map((x) => {
    const card = cardOf[keyOf(x)];
    return {
      status: x.kind.startsWith('wrong') ? statusOf(card) : 'ok',
      card,
      what: describe(doc, x),
      messageSays: x.told.length ? 'no' : 'yes',
      rulesSay: x.rules.length ? 'no' : 'yes',
    };
  });
  for (const card of found) {
    const { messageSays, rulesSay } = card;
    people.push({ status: statusOf(card), card, what: capital(card.who), messageSays, rulesSay });
  }

  const doubted = new Set(cards.filter((card) => !card.sure).flatMap((card) => card.rules));
  const rules = doc.rules.map((rule) => ({
    text: rule.short,
    state: now.kept.includes(rule) ? 'kept' : doubted.has(rule) ? 'unsure' : 'missing',
  }));
  for (const card of found.filter((c) => c.rulesSay === 'no')) {
    rules.push({ text: card.fix?.line || card.quote, state: card.sure ? 'missing' : 'unsure' });
  }

  const open = cards.filter((card) => !card.fixed);
  const unused = (doc.skipped || []).filter((s) => !others.some((x) => x.s === s));
  return {
    people,
    cards,
    rules,
    wrong: open.filter((card) => card.sure),
    unsure: open.filter((card) => !card.sure),
    unusedSentences: unused.map((s) => sentences(doc.official)[s - 1]),
  };
}
