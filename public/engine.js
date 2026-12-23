/**
 * LeftOut engine. It tests made-up people against two sets of rules and finds
 * the ones who would get the wrong answer. There is no AI in this file.
 *
 * A fact is something a person knows about themselves:
 *   { id, label, type: 'yesno' | 'number' | 'choice', options?, unit?, eligible }
 *   "eligible" is a value that is fine under both texts.
 *
 * A rule says who can NOT get it:
 *   { id, when: [{ fact, op, value }] }   every condition true = this person is stopped
 *
 * A document holds both sides:
 *   { facts, rules, told }   rules = what the official text says, told = what the message says
 */

const toNumber = (v) => (typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.-]/g, '')));
export const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const TESTS = {
  is: (v, w) => same(v, w),
  is_not: (v, w) => !same(v, w),
  in: (v, w) => w.some((x) => same(v, x)),
  not_in: (v, w) => !w.some((x) => same(v, x)),
  '<': (v, w) => toNumber(v) < toNumber(w),
  '<=': (v, w) => toNumber(v) <= toNumber(w),
  '>': (v, w) => toNumber(v) > toNumber(w),
  '>=': (v, w) => toNumber(v) >= toNumber(w),
};
export const OPERATORS = Object.keys(TESTS);

export const holds = (condition, person) =>
  person[condition.fact] !== undefined &&
  Boolean(TESTS[condition.op]?.(person[condition.fact], condition.value));

/** The rules that stop this person. An empty list means they can get it. */
export const stoppedBy = (rules, person) =>
  rules.filter((rule) => rule.when.length > 0 && rule.when.every((condition) => holds(condition, person)));

/** A round step near a limit, so people read naturally: 75% gives 70% and 80%, ₹2,50,000 gives ₹2,40,000. */
const step = (limit) => {
  if (limit >= 1e5) return 1e4;
  if (limit >= 1e4) return 1e3;
  if (limit >= 1e3) return 100;
  if (limit >= 100) return 10;
  return limit >= 50 ? 5 : 1;
};

/** Values worth trying for a fact. For numbers: on, just below and just above every limit in either text. */
export function valuesOf(fact, rules) {
  if (fact.type === 'yesno') return ['yes', 'no'];
  if (fact.type === 'choice') return fact.options;
  const limits = rules
    .flatMap((rule) => rule.when)
    .filter((condition) => condition.fact === fact.id)
    .flatMap((condition) => condition.value)
    .map(toNumber)
    .filter(Number.isFinite);
  const tries = [...new Set(limits)].flatMap((t) => [t - step(t), t, t + step(t), t - 1, t + 1]);
  return [...new Set(tries)].filter((v) => v >= 0);
}

/** Someone who fits both texts. If the suggested values do not fit, repair them one fact at a time. */
function findStart(doc, rules, values) {
  let person = Object.fromEntries(doc.facts.map((fact) => [fact.id, fact.eligible]));
  for (let i = 0; i < 30; i++) {
    const stops = stoppedBy(rules, person);
    if (!stops.length) return person;
    let best = null;
    for (const { fact } of stops.flatMap((rule) => rule.when)) {
      for (const value of values[fact]) {
        const left = stoppedBy(rules, { ...person, [fact]: value }).length;
        if (left < (best ? best.left : stops.length)) best = { left, fact, value };
      }
    }
    if (!best) return null;
    person = { ...person, [best.fact]: best.value };
  }
  return null;
}

/**
 * The people to test: one who fits both texts, then one for every way a single
 * change could matter. Returns null when nobody can fit both texts.
 */
export function choosePeople(doc) {
  const rules = [...doc.rules, ...doc.told];
  const values = Object.fromEntries(doc.facts.map((fact) => [fact.id, valuesOf(fact, rules)]));
  const start = findStart(doc, rules, values);
  if (!start) return null;

  const people = [{ person: start, changed: [] }];
  const seen = new Set();
  const outcomes = new Set();
  const outcome = (person) =>
    [doc.rules, doc.told].map((side) => stoppedBy(side, person).map((rule) => rule.id)).join('|');

  for (const fact of doc.facts) {
    for (const value of values[fact.id]) {
      if (same(value, start[fact.id])) continue;
      const person = { ...start, [fact.id]: value };
      const result = outcome(person);
      // Two numbers on the same side of every limit stand for the same person.
      if (fact.type === 'number' && result === '|') continue;
      const key = fact.type === 'number' ? `${fact.id}:${result}` : `${fact.id}=${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      outcomes.add(result);
      people.push({ person, changed: [fact.id] });
    }
  }

  // Some rules need two or more facts at once, such as "only two boys from one family".
  for (const rule of rules.filter((r) => r.when.length > 1)) {
    let mixes = [start];
    for (const id of new Set(rule.when.map((condition) => condition.fact))) {
      mixes = mixes
        .flatMap((p) => [p, ...values[id].filter((v) => !same(v, p[id])).map((v) => ({ ...p, [id]: v }))])
        .slice(0, 600);
    }
    mixes
      .map((person) => ({
        person,
        changed: doc.facts.map((f) => f.id).filter((id) => !same(person[id], start[id])),
      }))
      .filter(({ changed }) => changed.length > 1)
      .sort((a, b) => a.changed.length - b.changed.length)
      .forEach((candidate) => {
        const result = outcome(candidate.person);
        const [official, message] = result.split('|');
        const disagree = Boolean(official) !== Boolean(message);
        if (!disagree || outcomes.has(result)) return;
        outcomes.add(result);
        people.push(candidate);
      });
  }
  return people;
}

/** Compare what each person is told with what is true for them. */
export function judge(doc, people) {
  const judged = people.map(({ person, changed }) => {
    const rules = stoppedBy(doc.rules, person);
    const told = stoppedBy(doc.told, person);
    let kind = rules.length ? 'both-no' : 'both-yes';
    if (rules.length && !told.length) kind = 'wrong-yes';
    if (!rules.length && told.length) kind = 'wrong-no';
    return { person, changed, rules, told, kind };
  });
  const wrong = judged.filter((x) => x.kind.startsWith('wrong'));
  const lost = new Set(judged.filter((x) => x.kind === 'wrong-yes').flatMap((x) => x.rules));
  return { people: judged, wrong, kept: doc.rules.filter((rule) => !lost.has(rule)) };
}

export function check(doc) {
  const people = choosePeople(doc);
  return people && judge(doc, people);
}

/** A stable name for a person in one document, used to pair them with answers and added lines. */
export const keyOf = ({ person, changed }) => changed.map((id) => `${id}=${person[id]}`).join('&');
