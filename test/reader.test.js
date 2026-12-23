import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EXAMPLES, SAMPLE } from '../public/examples.js';
import { fixesOf, match, putIn } from '../public/fixes.js';
import { clean, LIMITS, PROMPTS, read } from '../public/reader.js';
import { report } from '../public/report.js';
import { BUS, cannedAI } from './helpers.js';

const { official, message } = SAMPLE;

/** Read the bus pass sample. change(answers) can alter what the AI says. */
async function reading(change = () => {}) {
  const answers = structuredClone(BUS);
  change(answers);
  const ai = cannedAI(answers);
  const doc = await read({ official, message, ask: ai.ask });
  return { doc, asked: ai.asked, result: report(doc) };
}
const who = (cards) => cards.map((card) => card.who);

describe('two readings and a last check', () => {
  test('find the wrong answers, and quote the official text', async () => {
    const { result } = await reading();
    assert.deepEqual(who(result.wrong), [
      'lives 2 km from school',
      'lives in a hostel',
      'had a pass cancelled for misuse',
    ]);
    for (const card of result.wrong) assert.ok(official.includes(card.quote));
    assert.equal(result.wrong[0].fix.line, 'Your school must be at least 3 km away.');
    assert.equal(result.unusedSentences.length, 2);
  });

  test('someone both readings found is checked and shown once', async () => {
    const { asked } = await reading();
    assert.deepEqual(asked.check.people, [
      'Distance to school: 2 km',
      'Lives in a hostel: yes',
      'had a pass cancelled for misuse',
    ]);
  });

  test('two people for one sentence both stay when only one of them was tested', async () => {
    const { doc } = await reading(({ people }) =>
      people.misled.push({ s: 3, who: 'changed school last week', told: 'yes', truth: 'no' }),
    );
    assert.deepEqual(who(doc.found), ['had a pass cancelled for misuse', 'changed school last week']);
  });

  test('each reading covers for the other one', async () => {
    const onlyTested = await reading(({ people }) => (people.misled = []));
    assert.equal(onlyTested.result.cards.length, 2);
    const onlyAsked = await reading(({ rules, check }) => {
      rules.official = [];
      check.people.length = 2;
    });
    assert.deepEqual(who(onlyAsked.result.wrong), ['lives 2 km from school', 'lives in a hostel']);
    assert.equal(onlyAsked.result.people.length, 3);
  });

  test('someone wrongly told no is found too', async () => {
    const { result } = await reading(({ people, check }) => {
      people.misled = [{ s: 2, who: 'is exactly 25 years old', told: 'no', truth: 'yes' }];
      Object.assign(check.people[2], { rule: 0, hint: 2, who: 'is exactly 25 years old' });
    });
    const card = result.wrong[2];
    assert.deepEqual([card.messageSays, card.rulesSay], ['no', 'yes']);
  });

  test('nobody is asked about when nobody is misled', async () => {
    const { result, asked } = await reading(({ rules, people }) => {
      rules.official.length = 3;
      people.misled = [];
    });
    assert.equal(result.cards.length, 0);
    assert.equal(asked.check, undefined);
  });
});

test('people who are not misled, or point at no sentence, are left out', async () => {
  const { doc } = await reading(({ people }) => {
    const [, real] = people.misled;
    people.misled = [
      { ...real, truth: 'yes' },
      { ...real, s: 77 },
      { ...real, who: '' },
    ];
  });
  assert.deepEqual(doc.found, []);
});

describe('when the last check does not agree', () => {
  const withAnswer = (i, change) => reading(({ check }) => Object.assign(check.people[i], change));

  test('the rules may not say no after all, so no line is offered', async () => {
    const { result } = await withAnswer(1, { rule: 0 });
    assert.equal(result.wrong.length, 2);
    assert.match(result.unsure[0].why, /not sure that the rules say no/);
    assert.equal(result.unsure[0].fix, undefined);
  });

  test('a line in the message may cover it', async () => {
    const { result } = await withAnswer(2, { hint: 2 });
    assert.match(result.unsure[0].why, /this line of the message covers it: “If you are 10 to 25/);
    assert.ok(result.unsure[0].fix, 'the person can still add the line');
  });

  test('the rules may say no too, so both texts are shown', async () => {
    // The first reading saw a limit in the message, but no rule behind it.
    const { result } = await reading(({ rules, people, check }) => {
      rules.message.push({ s: 2, when: [{ fact: 'misuse', op: 'is', value: 'yes' }] });
      people.misled = [];
      check.people[2] = { ...check.people[2], rule: 5, hint: 2 };
    });
    const [card] = result.unsure;
    assert.deepEqual([card.messageSays, card.rulesSay], ['no', 'yes']);
    assert.match(card.why, /^The message says no: “If you are 10 to 25/);
    assert.match(card.quote, /misuse/, 'the sentence the last check found');
    assert.equal(card.fix, undefined);
  });

  test('nobody is silently cleared when the last answer is missing', async () => {
    const { result } = await reading((answers) => (answers.check = {}));
    assert.equal(result.wrong.length, 0);
    assert.equal(result.unsure.length, 3);
  });
});

describe('suggested lines', () => {
  test('the same line for two people is added once and helps both', async () => {
    const { doc } = await reading(({ check }) => (check.people[1].fix = check.people[0].fix));
    const [one, two] = fixesOf(doc);
    const text = putIn(putIn(doc.message, one), two);
    assert.equal(text.split(one.line).length, 2);
    assert.deepEqual(match([doc], official, text).added, [one.id, two.id]);
  });

  test('a line the message already has does not confuse the page', async () => {
    const { doc } = await reading(({ check }) => (check.people[1].fix = message));
    assert.deepEqual(match([doc], official, message).added, []);
    assert.equal(report(doc).wrong[1].fix, undefined);
  });
});

describe('answers in the wrong shape', () => {
  test('a list without its wrapper is understood', async () => {
    const { result } = await reading((answers) => {
      answers.people = answers.people.misled;
      answers.check = answers.check.people;
    });
    assert.equal(result.wrong.length, 3);
  });

  test('labels that are not P1, P2 are paired by order only if the counts match', async () => {
    const relabel = ({ check }) => check.people.forEach((p, i) => (p.person = String(i + 3)));
    assert.equal((await reading(relabel)).result.wrong.length, 3);
    const { result } = await reading((answers) => {
      relabel(answers);
      answers.check.people.pop();
    });
    assert.equal(result.wrong.length, 0);
    assert.equal(result.cards.filter((card) => /did not double-check/.test(card.why)).length, 3);
  });

  test('rules that point at no sentence, or at an unknown fact, are dropped', () => {
    const facts = [{ id: 'a', type: 'number', eligible: 20, label: 'Age' }];
    const older = (s, fact = 'a') => ({ s, when: [{ fact, op: '>', value: 25 }] });
    const doc = clean(
      { facts, official: [older(1), older(99), older(1, 'zz')], message: null },
      'Only up to 25.',
      'hi',
    );
    assert.equal(doc.rules.length, 1);
    assert.equal(doc.told.length, 0);
  });

  test('rubbish does not break it', () => {
    for (const raw of [
      null,
      [],
      'text',
      { facts: 5, official: {}, message: [null, 3] },
      { facts: [{}], official: [{}] },
    ]) {
      assert.deepEqual(clean(raw, official, message).rules, []);
    }
  });
});

describe('stops early', () => {
  const code = (expected) => (error) => error.code === expected;
  const read2 = (rules, texts = {}) =>
    read({ official, message, ask: cannedAI({ rules, people: { misled: [] } }).ask, ...texts });

  test('when the official text has no rules', () => assert.rejects(read2({ facts: [] }), code('no_rules')));
  test('when a text is too long', () =>
    assert.rejects(read2(BUS.rules, { official: 'a'.repeat(LIMITS.official + 1) }), code('too_long')));
  test('when nobody can fit both texts', () => {
    const facts = [{ id: 'g', label: 'Group', type: 'choice', options: ['A', 'B'], eligible: 'A' }];
    const only = (s, value) => ({ s, when: [{ fact: 'g', op: 'is_not', value }] });
    return assert.rejects(
      read2({ facts, official: [only(2, 'A')], message: [only(2, 'B')] }),
      code('nobody'),
    );
  });
});

test('the prompts number every sentence of both texts', () => {
  const [doc] = EXAMPLES;
  for (const step of ['rules', 'people', 'check']) {
    const prompt = PROMPTS[step]({ ...doc, people: [] });
    assert.match(prompt, /\n1\. The scholarships are open to Nationals of India only\./);
    assert.match(prompt, /TEXT B:\n1\. Good news!/);
  }
  assert.match(PROMPTS.check({ ...doc, people: [] }), /PEOPLE:\nnone/);
});
