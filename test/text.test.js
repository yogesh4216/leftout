import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../public/examples.js';
import { sentences, showValue } from '../public/text.js';

test('does not cut at short forms, initials or list numbers', () => {
  assert.deepEqual(
    sentences('They need a Ph. D. degree, e.g. PMEGP or No. 428 dated 16.02.2017. Next one starts here.'),
    ['They need a Ph. D. degree, e.g. PMEGP or No. 428 dated 16.02.2017.', 'Next one starts here.'],
  );
  assert.deepEqual(sentences('1. The family must live here.\n2. The applicant must not own a house.'), [
    '1. The family must live here.',
    '2. The applicant must not own a house.',
  ]);
});

test('cuts where a space is missing, and in Hindi', () => {
  assert.deepEqual(sentences('should be used.Note 02: Holders pay Rs. 500. End of it.'), [
    'should be used.',
    'Note 02: Holders pay Rs. 500.',
    'End of it.',
  ]);
  assert.deepEqual(sentences('पहला वाक्य यहाँ है। दूसरा वाक्य यहाँ है।'), ['पहला वाक्य यहाँ है।', 'दूसरा वाक्य यहाँ है।']);
});

test('loses nothing', () => {
  const bare = (text) => text.replace(/\s/g, '');
  for (const doc of EXAMPLES) assert.equal(bare(sentences(doc.official).join('')), bare(doc.official));
  assert.deepEqual(sentences(' \n '), []);
});

test('writes values the way people do', () => {
  assert.equal(showValue({ type: 'number', unit: '₹' }, 250000), '₹2,50,000');
  assert.equal(showValue({ type: 'number', unit: '%' }, 70), '70%');
  assert.equal(showValue({ type: 'number', unit: 'km' }, 2), '2 km');
  assert.equal(showValue({ type: 'choice' }, 'Class 9'), 'Class 9');
});
