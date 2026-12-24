/**
 * Turns the saved results into the tables in the README.
 *
 * First test: one known rule was taken out of a message. Whether it was found is
 * decided by the sentence a flag points at. Every other flag was judged by hand,
 * with a reason, in labels.json:
 *
 *   notTheRule   flags on the right sentence that are about another limit in it
 *   others       real: someone who reads the whole message gets the wrong answer.
 *                Not real: a false alarm
 *
 * Second test: the introductions of official schemes, as they are. Everyone who was
 * named, and every line that was suggested, was judged by hand, with a reason, in
 * results/introductions.json.
 */
import { readdir, readFile } from 'node:fs/promises';

const here = (path) => new URL(path, import.meta.url);
const load = async (path) => JSON.parse(await readFile(here(path), 'utf8'));
const cases = await load('cases.json');
const labels = await load('labels.json');
const files = (await readdir(here('results/'))).filter((file) => /^cases-.*\.json$/.test(file)).sort();

const CHECKERS = {
  leftout: 'LeftOut',
  askOnce: 'AI, simply asked',
  askTwice: 'AI, asked and told to check itself',
};
const flagsOf = (result, checker) => (checker === 'leftout' ? result.leftout.flags : result[checker]);
const print = (...rows) => rows.forEach((row) => console.log(`| ${row.join(' | ')} |`));

const HEAD = [
  '',
  'Missing rule found',
  'as certain',
  'as “check this”',
  'False alarms, certain',
  'False alarms, “check this”',
  'Other real gaps',
  'Not judged',
];

for (const file of files) {
  const results = await load(`results/${file}`);
  const done = cases.filter(({ id }) => results[`${id}/withHole`] && results[`${id}/complete`]);
  console.log(`\n${file}: ${done.length} of ${cases.length} schemes, ${done.length * 2} messages\n`);

  const rows = Object.entries(CHECKERS).map(([checker, name]) => {
    const count = { sure: 0, unsure: 0, wrongSure: 0, wrongUnsure: 0, real: 0, open: 0 };
    for (const { id, lost } of done) {
      const aboutTheRule = (flag) =>
        !flag.tooStrict &&
        flag.s.some((s) => lost.sentences.includes(s)) &&
        !labels.notTheRule[id]?.includes(flag.who);

      const withHole = flagsOf(results[`${id}/withHole`], checker);
      const found = withHole.filter(aboutTheRule);
      if (found.length) count[found.some((flag) => flag.sure) ? 'sure' : 'unsure']++;

      const others = withHole.filter((flag) => !aboutTheRule(flag));
      for (const flag of [...others, ...flagsOf(results[`${id}/complete`], checker)]) {
        const label = labels.others[id]?.find(({ who }) => who === flag.who);
        if (!label) count.open++;
        else if (label.real) count.real++;
        else count[flag.sure ? 'wrongSure' : 'wrongUnsure']++;
      }
    }
    const { sure, unsure, wrongSure, wrongUnsure, real, open } = count;
    return [name, `${sure + unsure} of ${done.length}`, sure, unsure, wrongSure, wrongUnsure, real, open];
  });
  print(
    HEAD,
    HEAD.map(() => '---'),
    ...rows,
  );
}

const texts = await load('introductions.json');
const { people } = await load('results/introductions.json');
const expected = texts.flatMap(({ id, expected: rules }) => rules.map((rule) => `${id} Missing: ${rule}`));
const READERS = {
  leftout: 'LeftOut',
  firstVersion: 'LeftOut, first version',
  askOnce: 'AI, simply asked',
  askThinking: 'AI, asked and allowed to think first',
};
const HEAD_2 = [
  '',
  'Misled people, certain',
  'Misled people, “check this”',
  'False alarms, certain',
  'False alarms, “check this”',
  `Of the ${expected.length} missing rules listed before`,
  'Suggested lines',
  'wrong',
  'incomplete',
];
console.log(`\nIntroductions of ${texts.length} official schemes\n`);
print(
  HEAD_2,
  HEAD_2.map(() => '---'),
  ...Object.entries(READERS).map(([checker, name]) => {
    const named = people.filter((person) => person.checker === checker);
    const count = (state, misled) => named.filter((p) => p.state === state && p.misled === misled).length;
    const shown = named.filter((p) => p.misled && p.state !== 'closed list');
    const found = new Set(shown.map((p) => `${p.text} ${p.why}`).filter((rule) => expected.includes(rule)));
    // Two people can get the same line.
    const lines = [
      ...new Map(named.filter((p) => p.line).map((p) => [`${p.text} ${p.line}`, p.lineIs])).values(),
    ];
    const judged = (as) => (lines.length ? lines.filter((is) => is === as).length : '');
    return [
      name,
      count('certain', true),
      count('check this', true),
      count('certain', false),
      count('check this', false),
      found.size,
      lines.length || '',
      judged('wrong'),
      judged('incomplete'),
    ];
  }),
);
