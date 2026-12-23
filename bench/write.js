/**
 * Has an AI write one complete message for each scheme, one line for each rule.
 * Taking one line out later gives a message with a hole in a known place.
 *
 *   npm run bench:write
 */
import { readFile, writeFile } from 'node:fs/promises';
import { numbered, sentences } from '../public/text.js';
import { makeAsker } from './ask.js';
import { shuffle } from './random.js';

// Larger models than the ones being tested. A free key allows about 20 requests a day for each, so they share the work.
const WRITERS = ['gemini-3-flash-preview', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const schemes = JSON.parse(await readFile(new URL('schemes.json', import.meta.url), 'utf8'));

const prompt = ({
  title,
  official,
}) => `Below are the official rules of a public scheme, as numbered sentences. Write the message a helpful volunteer would send to a WhatsApp group, so that people know whether they can get it.

Reply with only one JSON object of this shape:
{"intro":"Good news! There is a yearly scholarship for school students.","lines":[{"s":[3],"text":"Your family income must be up to ₹2,50,000 a year."}],"end":"Ask at your school for the form."}

intro: one or two short sentences that say what it is, without any limit on who can get it.
lines: one short plain line for every sentence that can stop some person from getting it, and for nothing else. Keep every number and every exception. If two sentences say the same thing, cover them in one line. "s" lists the numbers of the sentences that the line covers. Each limit is in exactly one line.
end: one short closing line without any limit.

SCHEME: ${title}

OFFICIAL RULES:
${numbered(official)}`;

const askers = WRITERS.map((model) => ({
  model,
  ...makeAsker(model, { perMinute: 14, attempts: 2, options: { temperature: 0.7, reasoning_effort: 'low' } }),
}));

/** Ask this scheme's own writer first, then the others. */
async function writeOne(scheme, i) {
  let last;
  for (let turn = 0; turn < askers.length; turn++) {
    const { model, ask } = askers[(i + turn) % askers.length];
    try {
      return { writer: model, ...(await ask(prompt(scheme))) };
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

const started = Date.now();
const messages = await Promise.all(
  schemes.map(async (scheme, i) => {
    const answer = await writeOne(scheme, i).catch((error) => ({ error: error.message }));
    const count = sentences(scheme.official).length;
    const lines = (answer.lines || []).filter(
      (line) => line.text && line.s?.length && line.s.every((s) => s >= 1 && s <= count),
    );
    console.log(
      `${i + 1}. ${scheme.title.slice(0, 60)}: ${lines.length} lines, ${answer.writer || answer.error}`,
    );
    // The order in which lines are tried as the one to take out. The first one that passes the hand check is used.
    const order = shuffle([...lines.keys()], 1227 + i);
    return { title: scheme.title, writer: answer.writer, intro: answer.intro, lines, end: answer.end, order };
  }),
);
await writeFile(new URL('messages.json', import.meta.url), `${JSON.stringify(messages, null, 2)}\n`);
console.log(`${Math.round((Date.now() - started) / 1000)} s`);
