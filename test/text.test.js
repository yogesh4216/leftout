import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EXAMPLES } from '../public/examples.js';
import { sentences, showValue } from '../public/text.js';

const schemes = JSON.parse(readFileSync(new URL('../public/schemes.json', import.meta.url), 'utf8'));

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

test('cuts a list that stands inside one line', () => {
  const rules =
    '(i) Teachers in: a) Colleges under Section 2(f) of the Act with valid papers from NAAC.b) state schools.(ii) Age: up to 67 years(iii) The teacher must hold a Ph. D.(iv) Apply within two years; (v) once only.';
  assert.deepEqual(sentences(rules), [
    '(i) Teachers in: a) Colleges under Section 2(f) of the Act with valid papers from NAAC.',
    'b) state schools.',
    '(ii) Age: up to 67 years',
    '(iii) The teacher must hold a Ph. D.',
    '(iv) Apply within two years;',
    '(v) once only.',
  ]);
  assert.deepEqual(sentences('Pay Rs.(50) for it, e.g.(a) by card or (b) in cash.'), [
    'Pay Rs.(50) for it, e.g.(a) by card or (b) in cash.',
  ]);
});

test('loses nothing', () => {
  const bare = (text) => text.replace(/\s/g, '');
  for (const { official } of EXAMPLES) assert.equal(bare(sentences(official).join('')), bare(official));
  for (const { rules } of schemes) assert.equal(bare(sentences(rules).join('')), bare(rules));
  assert.deepEqual(sentences(' \n '), []);
});

test('writes values the way people do', () => {
  assert.equal(showValue({ type: 'number', unit: '₹' }, 250000), '₹2,50,000');
  assert.equal(showValue({ type: 'number', unit: '%' }, 70), '70%');
  assert.equal(showValue({ type: 'number', unit: 'km' }, 2), '2 km');
  assert.equal(showValue({ type: 'choice' }, 'Class 9'), 'Class 9');
});
