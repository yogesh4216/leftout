import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { LIMITS } from '../public/reader.js';
import { makeSearch } from '../public/search.js';
import { mend } from '../scripts/build-schemes.js';

const schemes = JSON.parse(readFileSync(new URL('../public/schemes.json', import.meta.url), 'utf8'));
const find = makeSearch(schemes);
const first = (typed) => find(typed)[0]?.id;

describe('finding a scheme', () => {
  const ways = {
    'pm-kisan': ['pm kisan', 'PMKISAN', 'pradhanmantri kishan yojna', 'PM Kisan Yojana online apply 2026'],
    apy: ['Atal Pension Yojana', 'APY', 'atal pention'],
    ssy: ['ssy', 'sukanya samridhi', 'Sukaniya smridhi yojna'],
    kcc: ['KCC', 'kishan credit card'],
    pmjjby: ['PMJJBY', 'jeevan jyoti beema'],
    pmmvy: ['pmmvy', 'matru vandana', 'maternity'],
    mgnrega: ['MGNREGA', 'nrega', 'mnrega'],
    'pm-svanidhi': ['svanidhi', 'swanidhi', 'street vendor loan'],
    sui: ['standup india', 'Stand up India'],
    ignwps: ['widow pension', 'vidhwa pension yojana'],
  };
  for (const [id, typed] of Object.entries(ways)) {
    test(typed.join(', '), () => {
      for (const name of typed) assert.equal(first(name), id, name);
    });
  }

  test('two spellings of one word are the same word', () => {
    const titles = find('awas yojana').map((scheme) => scheme.title);
    assert.deepEqual(titles, ['Pradhan Mantri Awas Yojana - Urban', 'Pradhan Mantri Awaas Yojana - Gramin']);
  });

  test('every scheme can be found by its own name', () => {
    for (const scheme of schemes) assert.ok(find(scheme.title).slice(0, 2).includes(scheme), scheme.title);
  });

  test('says nothing when nothing fits', () => {
    for (const typed of ['', ' ', 'x', '!!', 'zzzz', 'ayushman bharat', 'free ration', 'किसान'])
      assert.deepEqual(find(typed), [], typed);
  });
});

describe('the saved schemes', () => {
  test('are complete and short enough to be read', () => {
    assert.ok(schemes.length > 500);
    assert.equal(new Set(schemes.map((scheme) => scheme.id)).size, schemes.length);
    for (const { id, title, ministry, rules } of schemes) {
      assert.ok(/^[\w.-]+$/.test(id) && title && ministry.length > 9, id);
      assert.ok(rules.length > 20 && rules.length <= LIMITS.official, `${id}: ${rules.length}`);
    }
  });

  test('have no broken characters and no number that was cut in half', () => {
    for (const { title, rules } of schemes) {
      assert.doesNotMatch(title + rules, /[ÂÃï�Ÿ]/, title);
      assert.doesNotMatch(rules, /\d\n• ?\d|\d\n0/, title);
    }
  });

  test('mending puts numbers and lines back, and leaves real lists alone', () => {
    const pairs = [
      ['fixed at ₹ 3,00,0\n• 00. The Partners', 'fixed at ₹ 3,00,000. The Partners'],
      ['the age group 15-3\n• 5. The upper', 'the age group 15-35. The upper'],
      ['terms of SECC-2\n• 0115. All farmers', 'terms of SECC-2011\n5. All farmers'],
      ['under UJJWALA 2.\n• 0. The woman', 'under UJJWALA 2.0. The woman'],
      ['the Companies Act\n• 1958. The group', 'the Companies Act 1958. The group'],
      ['two crop seasons\n• 13. Owning land', 'two crop seasons\n13. Owning land'],
      ['irrigation equipment12. 5 acres', 'irrigation equipment\n12. 5 acres'],
      ['contribution periodThe minimum age', 'contribution period\nThe minimum age'],
      ['for DoPT and BioCARe PhDs', 'for DoPT and BioCARe PhDs'],
    ];
    for (const [broken, whole] of pairs) assert.equal(mend(broken), whole);
  });
});
