import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { check, choosePeople, holds, judge, keyOf, stoppedBy, valuesOf } from '../public/engine.js';
import { report } from '../public/report.js';
import { EXAMPLES } from '../public/examples.js';
import { fixesOf, match, putIn, takeOut, withFixes } from '../public/fixes.js';

const causes = (result) => result.wrong.map((x) => (x.kind === 'wrong-yes' ? x.rules : x.told)[0].id).sort();
const EXPECTED = {
  scholarship: { people: 14, wrong: ['r7', 'r8', 'r9'] },
  artisans: { people: 11, wrong: ['m6', 'r3', 'r6', 'r7'] },
  masters: { people: 6, wrong: [] },
};

/** Every combination of every value worth trying. */
function* everyone(doc) {
  const rules = [...doc.rules, ...doc.told];
  const values = doc.facts.map((fact) => [...new Set([fact.eligible, ...valuesOf(fact, rules)])]);
  const places = values.map(() => 0);
  for (;;) {
    yield Object.fromEntries(doc.facts.map((fact, i) => [fact.id, values[i][places[i]]]));
    let i = 0;
    while (i < places.length && ++places[i] === values[i].length) places[i++] = 0;
    if (i === places.length) return;
  }
}

for (const doc of EXAMPLES) {
  describe(doc.tab, () => {
    const result = check(doc);
    const fixes = fixesOf(doc);

    test('finds the people who get the wrong answer', () => {
      assert.equal(result.people.length, EXPECTED[doc.id].people);
      assert.deepEqual(causes(result), EXPECTED[doc.id].wrong);
    });

    test('nobody in any combination is misled for a reason it did not show', () => {
      const shown = new Set(result.wrong.flatMap((x) => (x.kind === 'wrong-yes' ? x.rules : x.told)));
      let tried = 0;
      for (const person of everyone(doc)) {
        tried++;
        const rules = stoppedBy(doc.rules, person);
        const told = stoppedBy(doc.told, person);
        if (Boolean(rules.length) === Boolean(told.length)) continue;
        assert.ok(
          [...rules, ...told].some((rule) => shown.has(rule)),
          `not shown: ${JSON.stringify(person)}`,
        );
      }
      assert.ok(tried >= 32, `only ${tried} combinations`);
    });

    for (const fix of fixes) {
      test(`the line for ${fix.id} helps one person, and can be taken out again`, () => {
        const message = putIn(doc.message, fix);
        const found = match(EXAMPLES, doc.official, message);
        assert.deepEqual(found.added, [fix.id]);
        const after = judge(withFixes(doc, found.added), result.people);
        assert.equal(after.wrong.length, fixes.length - 1);
        assert.equal(after.people.length, result.people.length);
        assert.equal(takeOut(message, fix).trim(), doc.message.trim());
      });
    }

    test('with every line added, everyone gets the right answer', () => {
      const message = [...fixes].reverse().reduce(putIn, doc.message);
      const found = match(EXAMPLES, doc.official, message);
      assert.equal(found.added.length, fixes.length);
      assert.equal(check(withFixes(doc, found.added)).wrong.length, 0);
    });
  });
}

test('finds a rule that needs two facts at once', () => {
  const dev = check(EXAMPLES[0]).wrong.find((x) => x.rules.some((rule) => rule.id === 'r9'));
  assert.deepEqual(dev.changed, ['sex', 'bros']);
});

test('finds a message that wrongly turns people away', () => {
  const doc = {
    facts: [
      { id: 'group', label: 'Group', type: 'choice', options: ['General', 'SC', 'ST'], eligible: 'General' },
      { id: 'age', label: 'Age', type: 'number', eligible: 22 },
    ],
    rules: [
      {
        id: 'r0',
        when: [
          { fact: 'group', op: 'is', value: 'General' },
          { fact: 'age', op: '>', value: 25 },
        ],
      },
      {
        id: 'r1',
        when: [
          { fact: 'group', op: 'in', value: ['SC', 'ST'] },
          { fact: 'age', op: '>', value: 30 },
        ],
      },
    ],
    told: [{ id: 'm0', when: [{ fact: 'age', op: '>', value: 25 }] }],
  };
  const { wrong } = check(doc);
  assert.ok(wrong.length >= 1);
  assert.ok(wrong.every((x) => x.kind === 'wrong-no'));
  assert.match(keyOf(wrong[0]), /group=S[CT]&age=26/);
});

test('repairs a starting person who does not fit', () => {
  const doc = {
    facts: [{ id: 'age', label: 'Age', type: 'number', eligible: 70 }],
    rules: [{ id: 'r0', when: [{ fact: 'age', op: '>', value: 60 }] }],
    told: [],
  };
  assert.equal(stoppedBy(doc.rules, choosePeople(doc)[0].person).length, 0);
});

test('says so when nobody can fit both texts', () => {
  const only = (id, value) => ({ id, when: [{ fact: 'where', op: 'is_not', value }] });
  const doc = {
    facts: [{ id: 'where', label: 'Lives in', type: 'choice', options: ['Goa', 'Kerala'], eligible: 'Goa' }],
    rules: [only('r0', 'Goa')],
    told: [only('m0', 'Kerala')],
  };
  assert.equal(check(doc), null);
});

test('a limit counts exactly on the number', () => {
  const at = (op, value, person) => holds({ fact: 'x', op, value }, { x: person });
  assert.deepEqual(
    [at('<', 75, 74), at('<', 75, 75), at('<=', 75, 75), at('<=', 75, 76)],
    [true, false, true, false],
  );
  assert.deepEqual(
    [at('>', 25, 26), at('>', 25, 25), at('>=', 25, 25), at('>=', 25, 24)],
    [true, false, true, false],
  );
  assert.deepEqual(
    [
      at('is', 'Yes', 'yes'),
      at('is_not', 'Goa', 'Kerala'),
      at('in', ['A', 'B'], 'b'),
      at('not_in', ['A'], 'A'),
    ],
    [true, true, true, false],
  );
  assert.equal(holds({ fact: 'unknown', op: 'is_not', value: 1 }, { x: 1 }), false);
});

test('the list of rules says which ones the message lost', () => {
  const states = (added) => report(EXAMPLES[0], added).rules.map((rule) => rule.state);
  const kept = Array(6).fill('kept');
  assert.deepEqual(states([]), [...kept, 'missing', 'missing', 'missing']);
  assert.deepEqual(states(['r7']), [...kept, 'kept', 'missing', 'missing']);
});
