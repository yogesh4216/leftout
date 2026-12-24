/** Turns a checked document into what the page shows: people, cards and the list of rules. No AI, no page code. */
import { check, judge, keyOf } from './engine.js';
import { fixesOf, plain, withFixes } from './fixes.js';
import { describe, sentences } from './text.js';

/** Names for the four drawn figures, over and over: girl, man, older man, woman in a sari. */
const NAMES =
  'Asha Imran Joseph Meera Noor Dev Ravi Lakshmi Sara Kabir Tenzin Priya Zoya Arjun Thomas Kavita Anjali Rahul Bashir Sunita Divya Vikram Gurpreet Fatima'.split(
    ' ',
  );

/** Name and figure of the i-th person. If a message is only for women, so are the people. */
function looks(doc, i) {
  const face = doc.forWomen ? Math.floor(i / 2) * 4 + (i % 2) * 3 : i;
  return { name: NAMES[face % NAMES.length], face };
}

const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** Sentences are numbered from 1. There is no sentence 0. */
const sentenceAt = (text, number) => sentences(text)[number - 1] || '';

/**
 * What the last check means for one person. It says which sentence of the rules
 * stops them, which one allows them all the same, which line of the message tells
 * them no (hint), and which line has the limit wrong (line).
 *
 *   sure     it agrees that the message gives this person the wrong answer
 *   clear    it found that both texts say the same about this person after all
 *   unsure   it can not settle it, so someone has to look
 *
 * It calls a line wrong but does not manage to put it right (no fix): not sure.
 */
function stateOf(doc, kind, note, fix) {
  if (!doc.live) return 'sure';
  if (!note || doc.elsewhere) return 'unsure';
  const { rule, allowed, hint, line } = note;
  if (kind === 'wrong-yes') {
    if (!rule || allowed) return 'unsure';
    if (hint && hint === line) return fix ? 'sure' : 'unsure';
    return hint ? 'clear' : 'sure';
  }
  if (line) return fix && !rule ? 'sure' : 'unsure';
  return hint && !rule ? 'unsure' : 'clear';
}

function whyUnsure(doc, kind, note) {
  if (!note) return 'The AI did not double-check this person.';
  if (doc.elsewhere) return 'These rules seem to be for someone else.';
  if (kind === 'wrong-no') {
    const line = plain(sentenceAt(doc.message, note.line || note.hint));
    return `The message says no: “${line}” The AI was not sure if the rules say no too.`;
  }
  const allowed = sentenceAt(doc.official, note.allowed);
  if (!note.rule) return 'The last check was not sure that the rules say no here.';
  if (allowed) return `The rules may allow it after all: “${allowed}”`;
  return `The AI was not sure if this line of the message is right: “${plain(sentenceAt(doc.message, note.line))}”`;
}

/** What every card has: who gets which answer, how sure that is, and what would help. */
function cardBase(doc, { id, kind }, fixes) {
  const note = doc.notes?.[id];
  const fix = fixes.find((x) => x.id === id);
  const state = stateOf(doc, kind, note, fix);
  const wrongYes = kind === 'wrong-yes';
  const card = {
    state,
    sure: state === 'sure',
    messageSays: wrongYes ? 'yes' : 'no',
    rulesSay: wrongYes ? 'no' : 'yes',
  };
  if (state === 'clear') {
    card.messageSays = card.rulesSay = note.rule ? 'no' : 'yes';
    card.why = plain(sentenceAt(doc.message, note.hint));
  }
  if (state === 'unsure') card.why = whyUnsure(doc, kind, note);
  if (state === 'sure') {
    card.different = note?.line > 0; // the message has this limit, but not as the rules give it
    card.fix = fix;
    if (!fix) card.look = plain(sentenceAt(doc.message, note?.line));
  }
  return card;
}

/** For someone wrongly told no, the best proof is the sentence that says they can get it. */
const proofOf = (doc, kind, note) => (kind === 'wrong-no' ? sentenceAt(doc.official, note?.allowed) : '');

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
  const note = doc.notes?.[id];
  return {
    id,
    person: keyOf(x),
    ...looks(doc, i),
    ...(cause.name && { name: cause.name, face: cause.face ?? i }),
    who: doc.live
      ? note?.who || `(${describe(doc, x)})`
      : cause.who.replace(/\{(\w+)\}/g, (_, fact) => x.person[fact]),
    quote: proofOf(doc, x.kind, note) || rule?.quote || sentenceAt(doc.official, note?.rule),
    rules: wrongYes || !rule ? x.rules : [rule],
    ...cardBase(doc, { id, kind: x.kind }, fixes),
  };
}

/** The card for someone only the second reading found. */
const foundCard = (doc, { id, s, who, kind }, i, fixes) => ({
  id,
  person: id,
  ...looks(doc, i),
  who: doc.notes[id]?.who || who,
  quote: proofOf(doc, kind, doc.notes[id]) || sentenceAt(doc.official, s),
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
  const all = [...tested, ...found];
  const cards = all.filter((card) => card.state !== 'clear').sort((a, b) => b.sure - a.sure);
  const clear = all.filter((card) => card.state === 'clear');
  for (const card of cards) {
    // One line can be changed for one reason at a time. The next check finds the others again.
    const { from, to } = card.fix || {};
    if (from && cards.find((other) => other.fix?.from === from).fix.to !== to) {
      Object.assign(card, { fix: undefined, look: from });
    }
    card.fixed = added.includes(card.id) && Boolean(card.fix);
  }

  const statusOf = (card) => (!card || card.fixed ? 'ok' : card.sure ? 'wrong' : 'unsure');
  const people = now.people.map((x, i) => {
    const isThis = (card) => card.person === keyOf(x);
    const card = cards.find(isThis);
    // About someone it cleared, the last check has the last word.
    const { messageSays, rulesSay } = clear.find(isThis) || {
      messageSays: x.told.length ? 'no' : 'yes',
      rulesSay: x.rules.length ? 'no' : 'yes',
    };
    const status = x.kind.startsWith('wrong') ? statusOf(card) : 'ok';
    const { face } = card || looks(doc, i);
    return { status, card, face, what: describe(doc, x), messageSays, rulesSay };
  });
  for (const x of found) {
    const card = cards.find((other) => other === x);
    const { face, messageSays, rulesSay } = x;
    people.push({ status: statusOf(card), card, face, what: capital(x.who), messageSays, rulesSay });
  }

  const rules = doc.rules.map((rule) => {
    const about = cards.filter((card) => card.rules.includes(rule));
    let state = 'kept';
    if (about.some((card) => card.different)) state = 'different';
    else if (about.length && !now.kept.includes(rule))
      state = about.some((c) => c.sure) ? 'missing' : 'unsure';
    return { text: rule.short, state };
  });
  for (const card of cards.filter((c) => !c.rules.length && c.rulesSay === 'no')) {
    const text = card.fix?.line || card.fix?.to || card.quote;
    if (rules.some((rule) => rule.text === text)) continue; // two people can miss the same rule
    rules.push({ text, state: card.different ? 'different' : card.sure ? 'missing' : 'unsure' });
  }

  const open = cards.filter((card) => !card.fixed);
  const unused = (doc.skipped || []).filter((s) => !others.some((x) => x.s === s));
  return {
    people,
    cards,
    rules,
    wrong: open.filter((card) => card.sure),
    unsure: open.filter((card) => !card.sure),
    clear: clear.map(({ who, why }) => ({ who: capital(who), line: why })),
    elsewhere: doc.elsewhere,
    unusedSentences: unused.map((s) => sentences(doc.official)[s - 1]),
  };
}
