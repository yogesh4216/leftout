/**
 * Turns the saved results into the table in the README.
 *
 * Whether the missing rule was found is decided by the sentence a flag points at.
 * Every other flag was judged by hand, with a reason, in labels.json:
 *
 *   notTheRule   flags on the right sentence that are about another limit in it
 *   others       real: someone who reads the whole message gets the wrong answer.
 *                Not real: a false alarm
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
  for (const row of [HEAD, HEAD.map(() => '---'), ...rows]) console.log(`| ${row.join(' | ')} |`);
}
