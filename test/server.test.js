import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import * as api from '../api/read.js';
import { SAMPLE } from '../public/examples.js';
import { makeLimit } from '../server/limit.js';
import { askModel } from '../server/model.js';
import { server } from '../server/index.js';

const realFetch = globalThis.fetch;
const realError = console.error;
let base;
let sent;

/** Answer the AI's address with these replies, one after the other. Everything else is a real request. */
function fakeModel(...replies) {
  sent = [];
  globalThis.fetch = async (url, options) => {
    if (!String(url).includes('googleapis')) return realFetch(url, options);
    sent.push(JSON.parse(options.body));
    const reply = replies[Math.min(sent.length, replies.length) - 1];
    if (typeof reply === 'number') return new Response('{}', { status: reply });
    return Response.json({ choices: [{ message: { content: reply } }] });
  };
}
const post = (body) =>
  fetch(`${base}/api/read`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const rules = (input = {}) => ({
  step: 'rules',
  input: { official: SAMPLE.official, message: SAMPLE.message, ...input },
});

before(async () => {
  console.error = () => {};
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  server.close();
});
beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test';
  fakeModel('{"facts":[]}');
});

describe('the page', () => {
  test('is served with its files', async () => {
    for (const [path, type] of [
      ['/', 'text/html'],
      ['/app.js', 'text/javascript'],
      ['/style.css', 'text/css'],
    ]) {
      const reply = await fetch(base + path);
      assert.equal(reply.status, 200);
      assert.match(reply.headers.get('content-type'), new RegExp(type));
    }
  });

  test('nothing outside public/ is served', async () => {
    for (const path of [
      '/..%2f.env.example',
      '/%2e%2e/package.json',
      '/..%2fpackage.json',
      '/missing.js',
      '/%',
    ]) {
      const { status } = await fetch(base + path);
      assert.ok(status === 404 || status === 400, `${path} gave ${status}`);
    }
  });
});

describe('reading', () => {
  test('says who reads, or that nobody can', async () => {
    assert.deepEqual(await (await fetch(`${base}/api/read`)).json(), { reader: 'Gemini', free: true });
    delete process.env.GEMINI_API_KEY;
    assert.deepEqual(await (await fetch(`${base}/api/read`)).json(), { reader: null });
    assert.equal((await post(rules())).status, 503);
  });

  test('the free plan of Google does not serve every country', async () => {
    const from = (country, options) =>
      new Request('http://localhost/api/read', { headers: { 'x-vercel-ip-country': country }, ...options });
    const who = (country) => api.GET(from(country)).json();
    const read = (country) => api.POST(from(country, { method: 'POST', body: JSON.stringify(rules()) }));
    assert.deepEqual(await who('IN'), { reader: 'Gemini', free: true });
    assert.deepEqual(await who('DE'), { reader: null, reason: 'country' });
    assert.deepEqual([(await read('GB')).status, sent.length], [503, 0]);
    assert.deepEqual([(await read('IN')).status, sent.length], [200, 1]);
    process.env.GEMINI_PLAN = 'paid';
    assert.deepEqual(await who('DE'), { reader: 'Gemini', free: false });
    delete process.env.GEMINI_PLAN;
  });

  test('builds the prompt itself and returns the answer', async () => {
    const reply = await post(rules());
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json(), { facts: [] });
    assert.match(sent[0].messages[0].content, /TEXT A:\n1\. Free bus pass for students\./);
    assert.equal(reply.headers.get('server-timing'), 'thoughts;desc="0 tokens"');
  });

  test('refuses anything that is not two texts', async () => {
    const wrong = [
      'not json',
      { step: 'toString', input: {} },
      { step: 'rules' },
      rules({ message: '' }),
      rules({ official: 5 }),
      { ...rules(), step: 'check' },
      { step: 'check', input: { ...rules().input, people: ['a', 5] } },
      { step: 'check', input: { ...rules().input, people: ['a'.repeat(401)] } },
    ];
    for (const body of wrong) assert.equal((await post(body)).status, 400, JSON.stringify(body));
    assert.equal((await post(rules({ official: 'a'.repeat(20001) }))).status, 413);
    assert.equal(sent.length, 0);
  });

  test('other methods are refused', async () => {
    assert.equal((await fetch(`${base}/api/read`, { method: 'DELETE' })).status, 405);
  });
});

describe('the AI model', () => {
  test('thinks before the last check, and only there', async () => {
    await post(rules());
    await post({ step: 'check', input: { ...rules().input, people: ['Age: 9 years'] } });
    assert.deepEqual(
      sent.map((request) => request.reasoning_effort),
      [undefined, 'medium'],
    );
    process.env.AI_URL = 'https://googleapis.example/chat';
    await askModel('hi', { models: ['one'], think: true });
    assert.equal(sent[2].reasoning_effort, undefined, 'another service may not know this setting');
    delete process.env.AI_URL;
  });

  test('answers without thinking when a model does not know that setting', async () => {
    fakeModel(400, '{"ok":true}');
    assert.deepEqual(await askModel('hi', { models: ['one'], think: true }), { ok: true });
    assert.deepEqual(
      sent.map((request) => request.reasoning_effort),
      ['medium', undefined],
    );
  });

  test('the next model takes over when one is busy', async () => {
    fakeModel(429, '```json\n{"ok":true}\n```');
    assert.deepEqual(await askModel('hi', { models: ['one', 'two'] }), { ok: true });
    assert.deepEqual(
      sent.map((request) => request.model),
      ['one', 'two'],
    );
  });

  test('says what went wrong when every model fails', async () => {
    fakeModel(503, 429);
    await assert.rejects(askModel('hi', { models: ['one', 'two'] }), { code: 'rate_limited' });
    fakeModel('sorry, no');
    await assert.rejects(askModel('hi', { models: ['one'] }), { code: 'invalid_json' });
    fakeModel(400);
    await assert.rejects(askModel('hi', { models: ['one'] }), { code: 'not_understood' });
    assert.equal(sent.length, 1);
  });

  test('a key that Google refuses in one way is tried in the other', async () => {
    const asked = [];
    globalThis.fetch = async (url, { headers, body }) => {
      asked.push({ url, headers, body: JSON.parse(body) });
      if (asked.length === 1)
        return Response.json({ error: { message: 'Invalid Auth key.' } }, { status: 400 });
      const parts = [{ text: 'Let me think. ', thought: true }, { text: '{"ok":' }, { text: 'true}' }];
      return Response.json({
        candidates: [{ content: { parts } }],
        usageMetadata: { thoughtsTokenCount: 7 },
      });
    };
    let thoughts;
    const onThoughts = (tokens) => (thoughts = tokens);
    assert.deepEqual(await askModel('hi', { models: ['one'], think: true, onThoughts }), { ok: true });
    assert.equal(thoughts, 7);
    assert.match(asked[1].url, /\/v1beta\/models\/one:generateContent$/);
    assert.equal(asked[1].headers['x-goog-api-key'], 'test');
    assert.equal(asked[1].headers.Authorization, undefined);
    assert.equal(asked[1].body.contents[0].parts[0].text, 'hi');
    assert.deepEqual(asked[1].body.generationConfig.thinkingConfig, { thinkingLevel: 'medium' });
  });

  test('says when the key does not work at all', async () => {
    fakeModel(403);
    await assert.rejects(askModel('hi', { models: ['one'] }), { code: 'key_refused' });
    assert.equal(sent.length, 2);
    process.env.AI_URL = 'https://googleapis.example/chat';
    fakeModel(401);
    await assert.rejects(askModel('hi', { models: ['one'] }), { code: 'key_refused' });
    assert.equal(sent.length, 1, 'another service has only one way');
    delete process.env.AI_URL;
  });
});

test('the limit holds for one visitor, then lets go', () => {
  let time = 0;
  const allow = makeLimit({ perVisitor: 2, perDay: 4, minutes: 10, now: () => time });
  assert.deepEqual([allow('a'), allow('a'), allow('a'), allow('b')], [true, true, false, true]);
  time = 11 * 60 * 1000;
  assert.deepEqual([allow('a'), allow('a')], [true, false], 'the day is used up');
  time = 25 * 60 * 60 * 1000;
  assert.equal(allow('a'), true);
});
