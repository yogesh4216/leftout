/**
 * Sends one prompt to the AI model and returns its JSON answer.
 *
 * It uses Google's Gemini by default. Any service with an OpenAI-style
 * "chat completions" address works too: set AI_URL, AI_KEY, AI_MODELS and AI_NAME.
 */
const env = process.env;

const settings = () => ({
  url: env.AI_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  key: env.AI_KEY || env.GEMINI_API_KEY || '',
  // Tried in this order: if one is busy or over its limit, the next one takes over.
  models: (env.AI_MODELS || 'gemini-3.1-flash-lite,gemini-3.5-flash-lite')
    .split(',')
    .map((name) => name.trim()),
  name: env.AI_NAME || 'Gemini',
});

/** The name to show on the page, or null when no key is set. */
export const readerName = () => (settings().key ? settings().name : null);

/** Google's free plan has two rules of its own: see allowedFrom() and the privacy line on the page. */
export const onFreePlan = () => settings().url.includes('googleapis.com') && env.GEMINI_PLAN !== 'paid';

/**
 * The European Economic Area, Switzerland and the UK. An app may answer people there
 * only on a paid plan: https://ai.google.dev/gemini-api/terms
 */
const PAID_PLAN_ONLY =
  'AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK'.split(
    ' ',
  );
export const allowedFrom = (country) => !onFreePlan() || !PAID_PLAN_ONLY.includes(country);

export class ModelError extends Error {
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
  }
}

function parse(text) {
  if (!text) throw new ModelError('empty_completion');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  for (const candidate of [text, fenced?.[1]]) {
    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === 'object') return value;
    } catch {
      // try the next form
    }
  }
  throw new ModelError('invalid_json');
}

async function askOne({ url, key }, model, prompt, options, signal) {
  const reply = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
      ...options,
    }),
    signal,
  });
  if (reply.status === 429) throw new ModelError('rate_limited', model);
  if (!reply.ok) throw new ModelError('model_failed', `${model} answered ${reply.status}`);
  const body = await reply.json();
  return parse(body.choices?.[0]?.message?.content);
}

/** Try each model in turn until one gives a usable answer. */
export async function askModel(prompt, { models, timeout = 25000, options = {} } = {}) {
  const chosen = settings();
  let last = new ModelError('no_reader');
  if (!chosen.key) throw last;
  for (const model of models || chosen.models) {
    try {
      return await askOne(chosen, model, prompt, options, AbortSignal.timeout(timeout));
    } catch (error) {
      last = error instanceof ModelError ? error : new ModelError('model_failed', `${model}: ${error.name}`);
    }
  }
  throw last;
}
