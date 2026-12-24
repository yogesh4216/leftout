/**
 * Sends one prompt to the AI model and returns its JSON answer.
 *
 * It uses Google's Gemini by default. Any service with an OpenAI-style
 * "chat completions" address works too: set AI_URL, AI_KEY, AI_MODELS and AI_NAME.
 */
const env = process.env;
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta';

const settings = () => ({
  url: env.AI_URL || `${GOOGLE}/openai/chat/completions`,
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
export const onFreePlan = () => settings().url.startsWith(GOOGLE) && env.GEMINI_PLAN !== 'paid';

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

/** How most AI services are asked. Google's address also takes how long to think. */
const commonWay = ({ url, key }, model, prompt, { think, options }) => ({
  url,
  headers: { Authorization: `Bearer ${key}` },
  body: {
    model,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: prompt }],
    ...(think && url.startsWith(GOOGLE) ? { reasoning_effort: 'medium' } : {}),
    ...options,
  },
  textOf: (answer) => answer.choices?.[0]?.message?.content,
  // Google counts its thoughts only in the total.
  thoughtsOf: ({ usage: u = {} }) => u.total_tokens - u.prompt_tokens - u.completion_tokens,
});

/** Google's own way. Some of its keys work only here, so it is tried when Google refuses the key above. */
const googleWay = ({ key }, model, prompt, { think }) => ({
  url: `${GOOGLE}/models/${model}:generateContent`,
  headers: { 'x-goog-api-key': key },
  body: {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      ...(think ? { thinkingConfig: { thinkingLevel: 'medium' } } : {}),
    },
  },
  textOf: (answer) =>
    answer.candidates?.[0]?.content?.parts?.map((part) => (part.thought ? '' : part.text || '')).join(''),
  thoughtsOf: (answer) => answer.usageMetadata?.thoughtsTokenCount,
});

async function askOne({ url, headers, body, textOf, thoughtsOf }, model, signal, onThoughts) {
  const reply = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal,
  });
  if (reply.ok) {
    const answer = await reply.json();
    onThoughts(thoughtsOf(answer) || 0);
    return parse(textOf(answer));
  }
  if (reply.status === 429) throw new ModelError('rate_limited', model);
  const aboutTheKey =
    [401, 403].includes(reply.status) || (reply.status === 400 && /\bkey\b/i.test(await reply.text()));
  const code = aboutTheKey ? 'key_refused' : reply.status === 400 ? 'not_understood' : 'model_failed';
  throw new ModelError(code, `${model} answered ${reply.status}`);
}

/**
 * Try each model in turn until one gives a usable answer. think lets it reason first, which takes a few
 * seconds, and onThoughts hears how many tokens it used for that.
 */
export async function askModel(
  prompt,
  { models, timeout = 25000, think = false, options, onThoughts = () => {} } = {},
) {
  const chosen = settings();
  let last = new ModelError('no_reader');
  if (!chosen.key) throw last;
  const ways = chosen.url.startsWith(GOOGLE) ? [commonWay, googleWay] : [commonWay];
  for (const model of models || chosen.models) {
    for (const way of ways) {
      const attempt = (thinking) =>
        askOne(
          way(chosen, model, prompt, { think: thinking, options }),
          model,
          AbortSignal.timeout(timeout),
          onThoughts,
        );
      try {
        return await attempt(think).catch((error) => {
          // This model may not know the setting for thinking. An answer without it is better than none.
          if (think && error.code === 'not_understood') return attempt(false);
          throw error;
        });
      } catch (error) {
        last =
          error instanceof ModelError ? error : new ModelError('model_failed', `${model}: ${error.name}`);
        if (last.code !== 'key_refused') break; // the other way would end the same
      }
    }
  }
  throw last;
}
