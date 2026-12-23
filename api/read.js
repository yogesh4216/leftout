/**
 * GET  /api/read   who reads new text here: { reader: "Gemini" }, or null without a key
 * POST /api/read   one reading: { step: "rules" | "people" | "check", input } gives the AI's JSON answer
 *
 * The prompts are built here from the two texts, so this address cannot be used
 * to ask the AI anything else. Texts are not stored or logged.
 */
import { LIMITS, PROMPTS } from '../public/reader.js';
import { makeLimit } from '../server/limit.js';
import { askModel, readerName } from '../server/model.js';

const allow = makeLimit({
  perVisitor: Number(process.env.READS_PER_VISITOR) || 36, // in ten minutes; one message uses three
  perDay: Number(process.env.READS_PER_DAY) || 900,
});

const fail = (status, error) => Response.json({ error }, { status });
const isText = (value, limit) => typeof value === 'string' && value.trim() !== '' && value.length <= limit;

/** The input for a prompt, or null if it is not what the page sends. */
function checkInput(step, input) {
  if (!input || !isText(input.official, LIMITS.official) || !isText(input.message, LIMITS.message))
    return null;
  const { official, message, people } = input;
  if (step !== 'check') return { official, message };
  const peopleOk =
    Array.isArray(people) && people.length <= LIMITS.people && people.every((p) => isText(p, 400));
  return peopleOk ? { official, message, people } : null;
}

export function GET() {
  return Response.json({ reader: readerName() });
}

export async function POST(request) {
  if (!readerName()) return fail(503, 'no_reader');
  if (Number(request.headers.get('content-length')) > 200000) return fail(413, 'too_long');
  const body = await request.json().catch(() => null);
  if (!body || !Object.hasOwn(PROMPTS, body.step)) return fail(400, 'bad_request');
  if (body.input?.official?.length > LIMITS.official || body.input?.message?.length > LIMITS.message) {
    return fail(413, 'too_long');
  }
  const input = checkInput(body.step, body.input);
  if (!input) return fail(400, 'bad_request');

  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (!allow(visitor)) return fail(429, 'rate_limited');

  try {
    return Response.json(await askModel(PROMPTS[body.step](input)));
  } catch (error) {
    console.error('reading failed:', error.message); // never the texts themselves
    return fail(error.code === 'rate_limited' ? 429 : 502, error.code || 'model_failed');
  }
}
