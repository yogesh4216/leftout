/**
 * Makes public/schemes.json, the list behind "Find a scheme".
 *
 *   node scripts/build-schemes.js central_schemes.jsonl
 *
 * The data is the 526 central-government schemes in github.com/maxmate375/capstone2,
 * a copy of github.com/Aryan-Pardeshi/gov-myscheme-dataset (texts from myscheme.gov.in).
 *
 * The copy has numbers cut in half ("₹ 3,00,0" and "00." on the next line) and
 * words stuck together ("periodThe"). This script mends spaces, line breaks and
 * broken characters. It never changes a word or a number: if a letter or a digit
 * is lost, added or moved, it stops.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const SITE = 'https://www.myscheme.gov.in/schemes/';
const HEADINGS =
  'Eligibility criteria|Exclusions / ineligibility|General eligibility|Benefits|Application process|Documents required|Frequently asked questions';

const LEFT_OUT = [
  // a table was squeezed into one long number, so the amounts can not be read any more
  'Credit Linked Subsidy Scheme for Middle Income Group',
  'Production Linked Incentive Scheme For Automobile And Auto Component Industry',
  // a state scheme
  'Maintenance Of Pregnant Desi/Indigenous Cow/Buffalo Ration Scheme For BPL Families Belonging To Scheduled Caste Category',
];

const section = (text, name) =>
  text
    .match(new RegExp(`^${name}:[ \\t]*([\\s\\S]*?)(?=^(?:${HEADINGS}):|(?![\\s\\S]))`, 'im'))?.[1]
    .trim() || '';

// ---------------------------------------------------------------- mending

const BROKEN_CHARACTERS = [
  [/ï‚·|ïƒ˜/g, '\n• '],
  [/"Ÿ/g, '’'],
  [/"ž/g, ', '],
  [/Â·/g, '-'],
  [/à¥¤/g, ''],
];

/** A number that was cut in half, or a year that was moved to a new line as if it were a list number. */
function joinNumbers(text) {
  return text
    .replace(/(\d)\n• ?(0\d\d)(\d)\. /g, '$1$2\n$3. ') // "SECC-2 | 0115. All" is "SECC-2011 | 5. All"
    .replace(/(\d)\n• ?(\d+)([.)])/g, '$1$2$3') // "₹ 3,00,0 | 00."
    .replace(/(\d\.)\n• ?(0\d*|\d{4})([.)])/g, '$1$2$3') // "2.20/4. | 00." and "01.08. | 1980."
    .replace(/([A-Za-z,])\n• ?(\d{4})([.)])/g, '$1 $2$3') // "Companies Act | 1958."
    .replace(/( of| than)\n• ?(\d+)([.)])/g, '$1 $2$3') // "a maximum of | 30."
    .replace(/([a-z,])\n(?=[a-z\d])/g, '$1 '); // a line cut in the middle of a sentence
}

/** Words that really are written this way. */
const ONE_WORD =
  /^(?:BioCARe|BioNEST|JavaScript|YouTube|DownLoad|SubPlan|FutureSkills|DeepSkilling|aisheCode|MeitY)$/;
const TWO_WORDS = /^(?:LokSabha|RajyaSabha|VayoshresthaSamman|ComputerScience|GarimaGreh|CumProduction)$/;
const LINK_WORDS = /^(?:and|or|for|of|to|in|by|the|with|from|ha|up)$/i;

/** "periodThe" becomes two lines, because a heading or a full stop was lost there. */
function splitWords(text) {
  return text
    .replace(/[A-Za-z]+/g, (run) =>
      run.split(/(?<=[a-z]{2})(?=[A-Z])/).reduce((whole, part) => {
        const before = whole.match(/[A-Za-z]+$/)[0];
        const pair = before + part;
        const link = LINK_WORDS.test(before);
        if (ONE_WORD.test(pair) || (before.length < 3 && !link)) return whole + part;
        return whole + (link || TWO_WORDS.test(pair) ? ' ' : '\n') + part;
      }),
    )
    .replace(/(?<=[a-z]{3})(?=\d+%)/g, ' ') // "contribute10%"
    .replace(/(?<=[a-z]{3})(?=\d{1,2}\. \d)/g, '\n') // "equipment12. 5 acres" is item 12, not 12.5 acres
    .replace(/(?<=[)\]%])(?=[A-Z][a-z]{2})/g, '\n')
    .replace(/(?<=\d,\d{3})(?=[A-Z][a-z]{2})/g, '\n')
    .replace(/(?<=[a-z)]{2}[.;:,])(?=[A-Z][a-z]{2})/g, ' ');
}

const tidy = (text) =>
  text
    .replace(/^• ?(?=\d+[.)] )/gm, '') // "• 2. The applicant" has two marks
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n\s*/g, '\n')
    .trim();

const lettersAndDigits = (text) => text.replace(/[^\p{L}\p{N}]/gu, '');

export function mend(text) {
  const readable = BROKEN_CHARACTERS.reduce((all, [bad, good]) => all.replace(bad, good), text);
  const mended = tidy(splitWords(joinNumbers(readable)));
  if (lettersAndDigits(mended) !== lettersAndDigits(readable)) throw new Error(`Text was changed: ${text}`);
  return mended;
}

// ---------------------------------------------------------------- the list

/** The copy also cut some names of ministries at the "&". */
const MINISTRIES = {
  'Ministry Of C': 'Ministry of Communications',
  'Ministry Of E': 'Ministry of Environment, Forest and Climate Change',
  'Ministry Of R': 'Ministry of Road Transport and Highways',
  'Ministry Of Y': 'Ministry of Youth Affairs and Sports',
};

function ministryOf({ ministry, content }) {
  if (ministry === 'Ministry Of H')
    return /^Categories: Urban/m.test(content)
      ? 'Ministry of Housing and Urban Affairs'
      : 'Ministry of Health and Family Welfare';
  if (ministry.includes('All India')) return 'Government of India';
  return MINISTRIES[ministry] || ministry;
}

const NOTHING = /^(?:na|n\/a|nil|none|not applicable)?\W*$/i;

function rules(content) {
  const exclusions = section(content, 'Exclusions / ineligibility');
  return mend(
    section(content, 'Eligibility criteria') +
      (NOTHING.test(exclusions) ? '' : `\nExclusions: ${exclusions}`),
  );
}

/** Subject words that are not in the title, such as "Farmer", so that people can search by them too. */
function moreWords(content, title) {
  const words = content.match(/^Categories: (.*)$/m)?.[1].split(/[^\p{L}\p{N}]+/u) || [];
  const inTitle = new Set(title.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const extra = words
    .map((word) => word.toLowerCase())
    .filter((word) => word.length > 2 && !inTitle.has(word));
  return [...new Set(extra)].filter((word) => !['and', 'for', 'the', 'ministry'].includes(word)).join(' ');
}

async function build(file) {
  const rows = (await readFile(file, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const schemes = rows
    .filter(({ title }) => !LEFT_OUT.includes(title))
    .map((row) => {
      const { url, content } = row;
      if (!url.startsWith(SITE)) throw new Error(`Unknown address: ${url}`);
      const title = mend(row.title)
        .replace(/\n/g, ' ')
        .replace(/("[^"]+")(?=\w)/, '$1 ')
        .replace(/(?<=[a-z]{4})\.$/, '');
      return {
        id: url.slice(SITE.length),
        title,
        ministry: ministryOf(row),
        words: moreWords(content, title),
        rules: rules(content),
      };
    })
    .filter((scheme) => scheme.rules)
    .sort((a, b) => a.title.localeCompare(b.title, 'en'));
  const lines = schemes.map((scheme) => JSON.stringify(scheme)).join(',\n');
  await writeFile(new URL('../public/schemes.json', import.meta.url), `[\n${lines}\n]\n`);
  console.log(`${rows.length} schemes read, ${schemes.length} written to public/schemes.json`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build(process.argv[2]);
