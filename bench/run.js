/**
 * The accuracy test. Each scheme has two messages: a complete one, and the same
 * one with a hole, where one known rule was taken out. Three checkers read both,
 * with the same AI model:
 *
 *   leftout    what the page does: two readings, tested people, and a last check
 *   askOnce    the AI asked directly who would be misled
 *   askTwice   the same, then asked to check and complete its own list
 *
 *   npm run bench -- gemini-3.1-flash-lite
 *
 * Finished messages are kept, so a stopped run can be started again.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { listIn, PROMPTS, read, thinksAt } from '../public/reader.js';
import { report } from '../public/report.js';
import { sentences } from '../public/text.js';
import { makeAsker } from './ask.js';

const [, , model = 'gemini-3.1-flash-lite', casesFile = 'cases.json'] = process.argv;
const here = (path) => new URL(path, import.meta.url);
const cases = JSON.parse(await readFile(here(casesFile), 'utf8'));
const name = `${casesFile.replace('.json', '')}-${model}`;
const outFile = here(`results/${name}.json`);
const rawFile = here(`results/raw/${name}.json`); // every answer in full; not kept in the repository
await mkdir(here('results/raw/'), { recursive: true });
const saved = async (file) => JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
const results = await saved(outFile);
const rawAnswers = await saved(rawFile);
const { ask, calls } = makeAsker(model);

const again = (list) => `

A first answer to this was:
${JSON.stringify({ misled: list })}

Check every entry again. Delete it if TEXT B already says it, even indirectly, or if TEXT A does not stop that person. Then read TEXT A once more, sentence by sentence, and add every limit that the list missed. Reply with the whole corrected list, in the same JSON shape.`;

/** What a direct answer flags: { s: [sentence], who, sure } */
const flagsFrom = (answer, official) => {
  const lines = sentences(official);
  return listIn(answer, 'misled')
    .filter((x) => x.who && lines[x.s - 1] && x.told !== x.truth)
    .map((x) => ({
      s: [Number(x.s)],
      who: String(x.who),
      sure: true,
      ...(x.told === 'no' ? { tooStrict: true } : {}),
    }));
};

/** What the page would show for these texts, as the same kind of flags. */
const flagsOn = (doc, official) => {
  const lines = sentences(official);
  return report(doc).cards.map((card) => ({
    s: [...new Set([...card.rules.map((rule) => rule.s), lines.indexOf(card.quote) + 1])].filter(Boolean),
    who: card.who,
    sure: card.sure,
    ...(card.sure ? {} : { why: card.why }),
    ...(card.messageSays === 'no' ? { tooStrict: true } : {}),
    ...(card.fix ? { line: card.fix.line || card.fix.to } : {}),
  }));
};

/** The page's own reading includes the direct question, so "asked once" is that same answer. */
async function test(official, message) {
  const raw = {};
  const answers = async (step, input) =>
    (raw[step] = await ask(PROMPTS[step](input), { think: thinksAt(step) }));
  const texts = { official, message };
  let leftout;
  try {
    const doc = await read({ ...texts, ask: answers });
    leftout = { flags: flagsOn(doc, official), people: report(doc).people.length };
  } catch (error) {
    if (!['no_rules', 'nobody'].includes(error.code)) throw error;
    leftout = { flags: [], error: error.code };
  }
  raw.twice = await ask(PROMPTS.people(texts) + again(listIn(raw.people, 'misled')));
  const direct = { askOnce: flagsFrom(raw.people, official), askTwice: flagsFrom(raw.twice, official) };
  return { raw, result: { leftout, ...direct } };
}

const started = Date.now();
const waiting = cases
  .flatMap((item) =>
    ['withHole', 'complete'].map((version) => ({ item, version, key: `${item.id}/${version}` })),
  )
  .filter(({ item, version, key }) => item[version] && !results[key]);

async function worker() {
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    const { item, version, key } = next;
    try {
      const { raw, result } = await test(item.official, item[version]);
      results[key] = result;
      rawAnswers[key] = raw;
      await writeFile(outFile, `${JSON.stringify(results, null, 1)}\n`);
      await writeFile(rawFile, `${JSON.stringify(rawAnswers)}\n`);
      const { leftout, askOnce, askTwice } = result;
      console.log(
        key,
        `leftout ${leftout.error || leftout.flags.length}, once ${askOnce.length}, twice ${askTwice.length}`,
      );
    } catch (error) {
      console.log(key, 'stopped:', error.message);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log(
  `${Object.keys(results).length} done, ${calls()} requests, ${Math.round((Date.now() - started) / 1000)} s`,
);
