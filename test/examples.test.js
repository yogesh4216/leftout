import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES, SAMPLE } from '../public/examples.js';
import { fixesOf, match, putIn } from '../public/fixes.js';
import { sentences } from '../public/text.js';

for (const doc of EXAMPLES) {
  test(`${doc.tab}: every quote is in the official text, inside one sentence`, () => {
    const parts = sentences(doc.official);
    for (const rule of doc.rules) {
      assert.ok(doc.official.includes(rule.quote), rule.id);
      assert.ok(
        parts.some((sentence) => sentence.includes(rule.quote)),
        `${rule.id} runs over two sentences`,
      );
    }
    for (const told of doc.told.filter((t) => t.from)) assert.ok(doc.message.includes(told.from), told.id);
  });

  test(`${doc.tab}: rules only use facts and values that exist`, () => {
    for (const condition of [...doc.rules, ...doc.told].flatMap((rule) => rule.when)) {
      const fact = doc.facts.find((f) => f.id === condition.fact);
      assert.ok(fact, condition.fact);
      if (fact.type === 'choice') {
        for (const value of [].concat(condition.value)) assert.ok(fact.options.includes(value), value);
      }
    }
  });
}

test('an edited text is not mistaken for a saved example', () => {
  const [doc] = EXAMPLES;
  assert.equal(match(EXAMPLES, doc.official, `${doc.message} hello`), null);
  assert.equal(match(EXAMPLES, `${doc.official} More.`, doc.message), null);
  assert.equal(match(EXAMPLES, SAMPLE.official, SAMPLE.message), null);
});

test('extra words on an added line mean the message must be read again', () => {
  const [doc] = EXAMPLES;
  const [fix] = fixesOf(doc);
  const message = putIn(doc.message, fix);
  assert.deepEqual(match(EXAMPLES, doc.official, message).added, [fix.id]);
  assert.equal(match(EXAMPLES, doc.official, message.replace(fix.line, `${fix.line} Girls only.`)), null);
});
