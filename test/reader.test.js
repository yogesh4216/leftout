import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EXAMPLES, SAMPLE } from '../public/examples.js';
import { difference, fixesOf, match, putIn, takeOut } from '../public/fixes.js';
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

  test('someone else at the same sentence is not lost', async () => {
    const { doc } = await reading(({ people }) => (people.misled[0].who = 'has no photo'));
    assert.deepEqual(who(doc.found), ['has no photo', 'had a pass cancelled for misuse']);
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

  test('someone wrongly told no is found too, with the sentence that lets them in', async () => {
    const { result } = await reading(({ people, check }) => {
      people.misled = [{ s: 4, who: 'is exactly 25 years old', told: 'no', truth: 'yes' }];
      const fix = 'If you are 10 to 25 years old and live in the city, you can get one.';
      Object.assign(check.people[2], { rule: 0, allowed: 2, hint: 2, wrong_line: 2, fix });
    });
    const card = result.wrong[2];
    assert.deepEqual([card.messageSays, card.rulesSay], ['no', 'yes']);
    assert.match(card.quote, /^Students aged 10 to 25/);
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
  /** The first reading saw a limit in the message, but no rule behind it. */
  const toldNo = (change) =>
    reading(({ rules, people, check }) => {
      rules.message.push({ s: 2, when: [{ fact: 'misuse', op: 'is', value: 'yes' }] });
      people.misled = [];
      Object.assign(check.people[2], change);
    });
  const inQueue = (result, what) => result.people.find((person) => person.what === what);

  test('the rules may not say no after all, so no line is offered', async () => {
    const { result } = await withAnswer(1, { rule: 0 });
    assert.equal(result.wrong.length, 2);
    assert.match(result.unsure[0].why, /not sure that the rules say no/);
    assert.equal(result.unsure[0].fix, undefined);
  });

  test('another sentence of the rules may allow it', async () => {
    const { result } = await withAnswer(1, { allowed: 2 });
    assert.match(result.unsure[0].why, /^The rules may allow it after all: “Students aged 10 to 25/);
    assert.match(result.unsure[0].quote, /hostel/);
    assert.equal(result.unsure[0].fix, undefined);
  });

  test('a line of the message covers it, so there is no card, but the line is shown', async () => {
    const { result } = await withAnswer(1, { hint: 2 });
    assert.deepEqual([result.wrong.length, result.unsure.length], [2, 0]);
    assert.deepEqual(result.clear, [
      { who: 'Lives in a hostel', line: 'If you are 10 to 25 and live in the city, you can get one.' },
    ]);
    const { status, messageSays, rulesSay, card } = inQueue(result, 'Lives in a hostel: yes');
    assert.deepEqual([status, messageSays, rulesSay, card], ['ok', 'no', 'no', undefined]);
    const { state } = result.rules.find((rule) => rule.text === 'Not living in a hostel');
    assert.equal(state, 'kept', 'the message has this rule after all');
  });

  test('someone only the second reading found can be cleared too', async () => {
    const { result } = await withAnswer(2, { hint: 2 });
    assert.equal(result.clear.length, 1);
    assert.equal(inQueue(result, 'Had a pass cancelled for misuse').status, 'ok');
    assert.equal(result.rules.length, 5, 'a cleared rule is not listed as missing');
  });

  test('both texts say no, or neither does: nobody is wrongly told no', async () => {
    const bothNo = await toldNo({ rule: 5, hint: 2 });
    const bothYes = await toldNo({ rule: 0, hint: 0 });
    assert.equal(bothNo.result.cards.length, 2);
    assert.equal(inQueue(bothNo.result, 'Pass cancelled for misuse: yes').rulesSay, 'no');
    assert.equal(bothYes.result.cards.length, 2);
    assert.equal(inQueue(bothYes.result, 'Pass cancelled for misuse: yes').messageSays, 'yes');
  });

  test('a line may be too strict, but a rule says no as well: both texts are shown', async () => {
    const { result } = await toldNo({ rule: 5, hint: 2, wrong_line: 2 });
    const [card] = result.unsure;
    assert.deepEqual([card.messageSays, card.rulesSay], ['no', 'yes']);
    assert.match(card.why, /^The message says no: “If you are 10 to 25/);
    assert.match(card.quote, /misuse/, 'the sentence the last check found');
    assert.equal(card.fix, undefined);
  });

  test('the message says no, but no rule does: someone has to look', async () => {
    const { result } = await toldNo({ rule: 0, hint: 2 });
    assert.match(result.unsure[0].why, /not sure if the rules say no too/);
  });

  test('rules for someone else make nobody certain, and offer no line', async () => {
    const { result } = await reading(({ check }) =>
      Object.assign(check, { rules_for: 'bus companies', message_for: 'school students', same: 'No' }),
    );
    assert.deepEqual(result.elsewhere, { rules: 'bus companies', message: 'school students' });
    assert.deepEqual([result.wrong.length, result.unsure.length], [0, 3]);
    assert.ok(result.cards.every((card) => !card.fix));
  });

  test('a message for women is about women', async () => {
    const names = async (message_for) =>
      (await reading(({ check }) => Object.assign(check, { message_for }))).result.cards.map((c) => c.name);
    assert.deepEqual(await names('girl students'), ['Asha', 'Meera', 'Noor']);
    for (const readers of ['students', 'parents of girls', 'men and women', undefined]) {
      assert.deepEqual(await names(readers), ['Asha', 'Imran', 'Joseph'], readers);
    }
  });

  test('a rule that two people miss is listed once', async () => {
    const { result } = await reading(({ people, check }) => {
      people.misled.push({ s: 5, who: 'sold a bus pass', told: 'yes', truth: 'no' });
      check.people.push({ ...check.people[2], person: 'P4', who: 'sold a bus pass' });
    });
    const texts = result.rules.map((rule) => rule.text);
    assert.equal(result.wrong.length, 4);
    assert.equal(new Set(texts).size, texts.length);
  });

  test('nobody is silently cleared when the last answer is missing', async () => {
    const { result } = await reading((answers) => (answers.check = {}));
    assert.equal(result.wrong.length, 0);
    assert.equal(result.unsure.length, 3);
  });
});

describe('suggested lines', () => {
  const LINE = 'If you are 10 to 25 and live in the city, you can get one.';
  const LOOSE = { rule: 2, hint: 2, wrong_line: 2 };
  /** The last check says that line 2 of the message has the limit wrong for these people. */
  const changing = (...texts) =>
    reading(({ check }) => texts.forEach((fix, i) => fix && Object.assign(check.people[i], LOOSE, { fix })));

  test('a limit that is wrong in the message is changed in its own line', async () => {
    const { doc, result } = await changing('• If you are 12 to 25 and live in the city, you can get one.');
    const { fix } = result.wrong[0];
    assert.deepEqual([fix.from, fix.to], [LINE, LINE.replace('10', '12')]);
    const text = putIn(message, fix);
    assert.equal(text, message.replace('10', '12'));
    assert.deepEqual(match([doc], official, text).added, [fix.id]);
    assert.equal(takeOut(text, fix), message);
    assert.equal(report(doc, [fix.id]).wrong.length, 2);
    assert.equal(result.rules.find((rule) => rule.text === 'At least 3 km from school').state, 'different');
  });

  test('a number in front of the new line is not part of it', async () => {
    const { result } = await changing(`2. ${LINE.replace('10', '12')}`);
    assert.equal(result.wrong[0].fix.to, LINE.replace('10', '12'));
  });

  test('one line is changed for one person at a time, or for all who need the same', async () => {
    const [twelve, twenty] = [LINE.replace('10', '12'), LINE.replace('25', '20')];
    const { result } = await changing(twelve, twenty, twelve);
    const [one, two, three] = result.wrong;
    assert.deepEqual([one.fix.to, two.fix, two.look, three.fix.to], [twelve, undefined, LINE, twelve]);
  });

  test('someone the last check is not sure about does not take the line', async () => {
    const { result } = await reading(({ check }) => {
      Object.assign(check.people[0], LOOSE, { allowed: 2, fix: LINE.replace('10', '11') });
      Object.assign(check.people[1], LOOSE, { fix: LINE.replace('10', '12') });
    });
    assert.equal(result.wrong[0].fix.to, LINE.replace('10', '12'));
  });

  test('a line that the last check can not put right is a doubt, not a mistake', async () => {
    for (const fix of ['You must be at least 12.', LINE]) {
      const { result } = await changing(fix); // it drops much of the old line, or changes nothing
      assert.deepEqual([result.wrong.length, result.unsure.length], [2, 1]);
      assert.equal(result.unsure[0].fix, undefined);
      assert.match(result.unsure[0].why, /not sure if this line of the message is right: “If you are 10/);
    }
  });

  test('the new words of a changed line are found', () => {
    const [from, to] = ['Up to 25 years old.', 'Up to 30 years old.'];
    assert.deepEqual(difference(from, to), ['Up to ', '30', ' years old.']);
    assert.deepEqual(difference('Only men.', 'Women and men.'), ['', 'Women and', ' men.']);
    assert.equal(
      difference('No one under 18.', 'No one under 18, or over 40.').join(''),
      'No one under 18, or over 40.',
    );
  });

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
