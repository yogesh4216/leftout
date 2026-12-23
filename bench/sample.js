/**
 * Picks the schemes for the accuracy test: a random sample, minus every scheme
 * that was looked at while LeftOut was being built.
 *
 *   node bench/sample.js central_schemes.jsonl used_titles.json
 *
 * The data is the 526 central-government schemes in github.com/maxmate375/capstone2,
 * a copy of github.com/Aryan-Pardeshi/gov-myscheme-dataset (texts from myscheme.gov.in).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { shuffle } from './random.js';

const [, , dataFile, usedFile] = process.argv;
const SEED = 1227;
const HOW_MANY = 30;

const section = (text, name) =>
  text
    .match(
      new RegExp(
        `^${name}:\\s*([\\s\\S]*?)(?=^(?:Exclusions / ineligibility|General eligibility|Benefits|Application process|Documents required):|(?![\\s\\S]))`,
        'im',
      ),
    )?.[1]
    .trim() || '';

/** The part about who can get it. */
function eligibility({ content }) {
  const exclusions = section(content, 'Exclusions / ineligibility');
  return (
    section(content, 'Eligibility criteria') + (exclusions.length > 5 ? `\nExclusions: ${exclusions}` : '')
  );
}

const HAS_EXCEPTION =
  /\b(not eligible|shall not|except|excluding|exclusion|unless|ineligible|not be eligible|should not|must not)\b/i;

const used = new Set(JSON.parse(await readFile(usedFile, 'utf8')));
const schemes = (await readFile(dataFile, 'utf8'))
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .map((scheme) => ({ title: scheme.title, url: scheme.url, official: eligibility(scheme) }));
const pool = schemes.filter(
  ({ official }) => HAS_EXCEPTION.test(official) && official.length >= 300 && official.length <= 4500,
);
const fresh = pool.filter(({ title }) => !used.has(title));
const sample = shuffle(fresh, SEED).slice(0, HOW_MANY);

await writeFile(new URL('schemes.json', import.meta.url), `${JSON.stringify(sample, null, 2)}\n`);
console.log(
  `${schemes.length} schemes, ${pool.length} with an exception and a usable length, ${fresh.length} never looked at, ${sample.length} picked`,
);
