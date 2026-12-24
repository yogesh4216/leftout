/**
 * Clicks through the page in a real browser, with a canned AI.
 * Needs Playwright: npm install && npx playwright install chromium
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SAMPLE } from '../../public/examples.js';
import { server } from '../../server/index.js';
import { BUS } from '../helpers.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const realFetch = globalThis.fetch;
let browser;
let site;
let answers;

/** Which of the three questions a prompt asks. This runs in the page too. */
const stepOf = (prompt) =>
  prompt.includes('PEOPLE:') ? 'check' : prompt.includes('"misled"') ? 'people' : 'rules';

/** The canned AI. A number is an error status; a function can wait. */
globalThis.fetch = async (url, options) => {
  if (!String(url).includes('googleapis')) return realFetch(url, options);
  const next = answers[stepOf(JSON.parse(options.body).messages[0].content)];
  const answer = typeof next === 'function' ? await next() : next;
  if (typeof answer === 'number') return new Response('{}', { status: answer });
  return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
};

before(async () => {
  execFileSync(process.execPath, ['scripts/build-page.js'], { cwd: root });
  process.env.GEMINI_API_KEY = 'test';
  process.env.AI_MODELS = 'only-one';
  console.error = () => {};
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  site = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser.close();
  server.close();
});
beforeEach(() => {
  answers = structuredClone(BUS);
});

async function open(url, { width = 720, setup, blank = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (error) => page.problems.push(error.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  ); // only the one-file page asks
  if (setup) await page.addInitScript(setup);
  await page.goto(url);
  if (!blank) await page.waitForFunction(() => document.querySelector('#headline').textContent);
  await page.evaluate(() => document.fonts.ready);
  return Object.assign(page, {
    headline: () => page.textContent('#headline'),
    status: () => page.textContent('#status'),
    wrong: () => page.locator('#queue .wrong').count(),
    press: (name) => page.getByRole('button', { name, exact: true }).click(),
    card: (name) => page.locator('article', { hasText: name }),
  });
}

describe('the saved examples', () => {
  test('one line helps one person, and Undo takes it back', async () => {
    const page = await open(site);
    assert.equal(await page.headline(), '3 of 14 people get the wrong answer');
    assert.equal(await page.wrong(), 3);
    await page.card('Asha had 70%').getByRole('button', { name: 'Add this line' }).click();
    assert.equal(await page.headline(), '2 of 14 people get the wrong answer');
    assert.match(await page.inputValue('#message'), /\n• You need at least 75% attendance last year\.\n/);
    assert.equal(await page.textContent('#rules h3'), 'The message has 7 of the 9 rules');
    await page.press('Undo');
    assert.equal(await page.wrong(), 3);
    assert.deepEqual(page.problems, []);
  });

  test('fix all, copy, and start over', async () => {
    const page = await open(site);
    assert.equal(await page.locator('#actions p').count(), 0);
    await page.press('Fix all 3');
    assert.equal(await page.headline(), 'All 14 people now get the right answer');
    assert.equal(await page.wrong(), 0);
    assert.match(await page.textContent('#actions p'), /^Then paste it where you send it/);
    await page.press('Copy the fixed message');
    await page.waitForFunction(() =>
      /^(Copied|Selected)/.test(document.querySelector('#actions button').textContent),
    );
    await page.press('Start over');
    assert.equal(await page.wrong(), 3);
  });

  test('a line that wrongly turns people away is changed, not added', async () => {
    const page = await open(site);
    await page.press('Artisan loans');
    assert.equal(await page.headline(), '4 of 11 people get the wrong answer');
    await page.press('Change this line');
    const message = await page.inputValue('#message');
    assert.ok(message.includes('PM SVANidhi') && !message.includes('No other business loans'));
    await page.press("Master's scholarship");
    assert.equal(await page.headline(), 'All 6 people get the right answer');
    assert.equal(await page.textContent('#actions button'), 'Copy the message', 'nothing was fixed here');
    await page.press('Artisan loans');
    assert.equal(await page.wrong(), 3, 'each example keeps its own changes');
  });

  test('find it in the rules, and tap a person', async () => {
    const page = await open(site);
    await page.card('Asha had 70%').getByRole('button', { name: 'Find it in the rules' }).click();
    const selected = await page.evaluate(() =>
      String(document.querySelector('#official').value).slice(
        document.querySelector('#official').selectionStart,
        document.querySelector('#official').selectionEnd,
      ),
    );
    assert.match(selected, /^A regular attendance record of not less than 75%/);
    await page.locator('#queue button').nth(2).click();
    assert.equal(await page.textContent('#who'), 'Class: Class 10. The message says yes, the rules say yes.');
  });
});

describe('your own message', () => {
  /** Open the bus pass sample and have it read. */
  async function openAndCheck(options) {
    const page = await open(site, options);
    await page.press('Your own message');
    assert.equal(await page.headline(), 'Press Check to test this message');
    await page.press('Check this message');
    await page.waitForFunction(() =>
      /people get|right rules/.test(document.querySelector('#headline').textContent),
    );
    return page;
  }

  test('is read, and shows what is certain and what is not', async () => {
    answers.check.people[2].rule = 0;
    const page = await openAndCheck();
    assert.match(await page.headline(), /^2 of \d+ people get the wrong answer$/);
    assert.equal(await page.locator('article.unsure').count(), 1);
    assert.match(await page.textContent('#rules summary'), /did not use 2 sentences/);
    await page.press('Fix all 2');
    assert.match(await page.headline(), /^No clear wrong answers, but check/);
    assert.equal(await page.textContent('#actions button'), 'Copy the fixed message');
    assert.deepEqual(page.problems, []);
  });

  test('is read again after the fixes', async () => {
    const page = await openAndCheck();
    await page.press('Fix all 3');
    assert.equal(await page.headline(), 'Message fixed. Press Check to be sure.');
    answers.rules.official.length = 3;
    answers.people.misled = [];
    await page.press('Check this message');
    await page.waitForFunction(() => /^All/.test(document.querySelector('#headline').textContent));
    assert.deepEqual(page.problems, []);
  });

  test('someone the message gets right after all is only in a closed list', async () => {
    answers.check.people[1].hint = 2;
    const page = await openAndCheck();
    assert.match(await page.headline(), /^2 of \d+ people/);
    assert.equal(await page.locator('article').count(), 2);
    const list = page.locator('#rules details').first();
    assert.equal(await list.locator('li').isVisible(), false);
    await list.locator('summary').click();
    assert.equal(
      await list.locator('li').textContent(),
      'Lives in a hostel: “If you are 10 to 25 and live in the city, you can get one.”',
    );
  });

  test('a wrong limit is changed in its own line, and Undo brings it back', async () => {
    const line = 'If you are 12 to 25 and live in the city, you can get one.';
    Object.assign(answers.check.people[0], { rule: 0, allowed: 2, hint: 2, wrong_line: 2, fix: line });
    answers.rules.message[0].when[0].value = 12;
    answers.rules.official[3].when[0].fact = 'misuse_before'; // the first reading does not see the distance
    answers.people.misled.shift();
    const page = await openAndCheck();
    const fix = page.locator('.fix', { hasText: 'Now:' });
    assert.equal(await fix.locator('p').innerText(), `Now: “${line.replace('12', '10')}”\nNew: “${line}”`);
    assert.deepEqual(await fix.locator('b').allTextContents(), ['10', '12']);
    const before = await page.inputValue('#message');
    await page.press('Change this line');
    assert.equal(await page.inputValue('#message'), before.replace('10', '12'));
    assert.match(await page.textContent('article.fixed p'), /^Line changed for \w+: If you are 12/);
    await page.press('Undo');
    assert.equal(await page.inputValue('#message'), before);
  });

  test('asks if these are the right rules when they are for someone else', async () => {
    Object.assign(answers.check, { rules_for: 'bus companies', message_for: 'school students', same: 'no' });
    const page = await openAndCheck();
    assert.equal(await page.headline(), 'Are these the right rules?');
    assert.match(await page.textContent('#hint'), /for bus companies\. The message is for school students\./);
    assert.equal(await page.locator('article').first().isVisible(), false);
    await page.locator('#queue .unsure').first().click();
    assert.equal(await page.locator('article').first().isVisible(), true);
    await page.press('Yes, the rules are right');
    assert.match(await page.headline(), /^3 of \d+ people get the wrong answer$/);
    await page.press('Fix all 3');
    await page.press('Check this message');
    await page.waitForFunction(() => /people get/.test(document.querySelector('#headline').textContent));
    assert.deepEqual(page.problems, [], 'and it does not ask the same thing again');
  });

  test('says when the AI is busy, and can be stopped', async () => {
    answers.rules = 429;
    const page = await open(site);
    await page.press('Your own message');
    await page.press('Check this message');
    await page.waitForFunction(() => /busy/.test(document.querySelector('#status').textContent));
    answers.rules = () => new Promise(() => {});
    await page.press('Check this message');
    await page.waitForFunction(() =>
      /reading both texts/.test(document.querySelector('#status').textContent),
    );
    await page.press('Stop');
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Stopped.');
    await page.fill('#message', '');
    await page.press('Check this message');
    assert.equal(await page.status(), 'Fill in both boxes first.');
  });

  test('text from outside is never run as code', async () => {
    const trap = '<img src=x onerror="window.caught=1">';
    const { rules, people, check } = answers;
    rules.official[3].short = trap;
    rules.facts[2].label = trap;
    people.misled[1].who = trap;
    check.people[0].who = `lives near ${trap}`;
    check.people[0].fix = trap;
    check.people.length = 2;
    const page = await open(site);
    await page.press('Your own message');
    assert.match(await page.textContent('#message-note'), /^Made-up sample/);
    await page.fill('#message', `${await page.inputValue('#message')} ${trap}`);
    assert.equal(await page.textContent('#message-note'), '', 'a changed text is no longer the sample');
    await page.press('Check this message');
    await page.waitForFunction(() => /people get/.test(document.querySelector('#headline').textContent));
    assert.equal(await page.locator('main img').count(), 0);
    assert.equal(await page.evaluate(() => window.caught), undefined);
  });

  test('is hidden when there is no AI key', async () => {
    process.env.GEMINI_API_KEY = '';
    const page = await open(site);
    process.env.GEMINI_API_KEY = 'test';
    assert.equal(await page.getByRole('button', { name: 'Your own message' }).isVisible(), false);
    await page.locator('#message').press('End');
    await page.locator('#message').pressSequentially(' x');
    assert.equal(await page.headline(), 'You changed the text');
    assert.match(await page.textContent('#hint'), /not available here/);
    assert.equal(await page.locator('#not-here').isVisible(), false);
  });

  test('says why when the AI may not be used in this country', async () => {
    const page = await open('about:blank', { blank: true });
    await page.route('**/api/read', (route) => route.fulfill({ json: { reader: null, reason: 'country' } }));
    await page.goto(site);
    await page.waitForSelector('#not-here:visible');
    assert.equal(await page.locator('#tabs button:visible').count(), 3);
    assert.match(await page.headline(), /^3 of 14 people/);
  });
});

describe('find a scheme', () => {
  const type = (page, text) => page.locator('#scheme').pressSequentially(text);
  const rows = (page) => page.locator('#schemes li:visible').count();
  const note = (page) => page.textContent('#scheme-note');
  const focused = (page) => page.evaluate(() => document.activeElement.id);
  async function openSearch({ wait = 0, ...options } = {}) {
    const page = await open(site, options);
    await page.route('**/schemes.json', (route) => setTimeout(() => route.continue(), wait));
    assert.equal(await page.locator('#scheme').isVisible(), false, 'the examples do not need it');
    await page.press('Your own message');
    return page;
  }

  test('with the keyboard: type a name, press Enter, paste the message', async () => {
    const page = await openSearch();
    await type(page, 'kishan yojna');
    await page.waitForSelector('#schemes li');
    assert.equal(await rows(page), 4);
    assert.equal(await page.getAttribute('#scheme', 'aria-expanded'), 'true');
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key);
    assert.equal(await page.getAttribute('#scheme', 'aria-activedescendant'), 'scheme-2');
    assert.match(
      await page.textContent('#schemes [aria-selected=true]'),
      /^Pradhan Mantri Kisan Samman Nidhi/,
    );
    await page.keyboard.press('Enter');
    assert.equal(await rows(page), 0);
    assert.equal(await page.inputValue('#scheme'), 'Pradhan Mantri Kisan Samman Nidhi');
    assert.match(await page.inputValue('#official'), /^All landholding farmers' families/);
    assert.equal(await page.inputValue('#message'), '', 'the sample message is not about this scheme');
    assert.equal(await focused(page), 'message');
    assert.equal(await page.headline(), 'Now paste your message');
    assert.match(await page.textContent('#official-note'), /from about 2024/);
    assert.equal(
      await page.getAttribute('#official-note a', 'href'),
      'https://www.myscheme.gov.in/schemes/pm-kisan',
    );
    assert.deepEqual(page.problems, []);
  });

  test('with a finger: a slow list still comes when the phone keyboard is gone', async () => {
    const page = await openSearch({ width: 390, wait: 700 });
    await page.fill('#message', 'My own message');
    await type(page, 'atal');
    assert.equal(await note(page), 'Loading the list of schemes…');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForSelector('#schemes li');
    assert.equal(await rows(page), 4);
    await page.locator('#schemes li', { hasText: 'Atal Pension Yojana' }).click();
    assert.equal(await page.inputValue('#message'), 'My own message');
    assert.equal(await focused(page), 'check');
    assert.equal(await page.status(), 'The rules are filled in. Press Check.');
    await type(page, 'x');
    await page.locator('h1').click();
    assert.equal(await page.inputValue('#scheme'), 'Atal Pension Yojana', 'nothing else was picked');
  });

  test('the note follows the rules in the box', async () => {
    const page = await openSearch();
    await type(page, 'APY');
    await page.waitForSelector('#schemes li');
    await page.keyboard.press('Enter');
    await page.locator('#official').press('Control+End');
    await page.locator('#official').pressSequentially(' More.');
    assert.match(await page.textContent('#official-note'), /^You changed these rules/);
    await page.press('Artisan loans');
    await page.press('Your own message');
    assert.equal(await page.inputValue('#scheme'), 'Atal Pension Yojana', 'the tab keeps its scheme');
    await page.fill('#official', 'Rules of something else.');
    assert.equal(await page.textContent('#official-note'), '');
    assert.equal(await page.inputValue('#scheme'), '');
    await page.press('Start over');
    assert.equal(await page.inputValue('#official'), SAMPLE.official);
    assert.equal(await page.inputValue('#message'), SAMPLE.message);
  });

  test('the picked rules are the ones that are read', async () => {
    const list = [{ id: 'bus', title: 'City bus pass', ministry: 'Test', words: '', rules: SAMPLE.official }];
    const page = await open(site);
    await page.route('**/schemes.json', (route) => route.fulfill({ json: list }));
    await page.press('Your own message');
    await type(page, 'bus');
    await page.waitForSelector('#schemes li');
    await page.keyboard.press('Enter');
    await page.fill('#message', SAMPLE.message);
    await page.press('Check this message');
    await page.waitForFunction(() => /people get/.test(document.querySelector('#headline').textContent));
    assert.match(await page.headline(), /^3 of \d+ people get the wrong answer$/);
  });

  test('says what to do when there is no such scheme, or no list', async () => {
    const page = await open(site);
    await page.route('**/schemes.json', (route) => route.abort(), { times: 1 });
    await page.press('Your own message');
    await page.waitForFunction(() => /could not be/.test(document.querySelector('#scheme-note').textContent));
    await type(page, 'ladli behna'); // it tries again
    await page.waitForFunction(() => /^Not in/.test(document.querySelector('#scheme-note').textContent));
    assert.equal(await rows(page), 0);
    await page.fill('#scheme', 'किसान');
    assert.equal(await note(page), 'Please type the name in English letters.');
    await page.fill('#scheme', 'scholarship');
    assert.match(await note(page), /^\d\d schemes fit\. Type more of the name\.$/);
    await page.keyboard.press('Escape');
    assert.equal(await rows(page), 0);
  });
});

describe('the packed page', () => {
  const packed = `file://${root}dist/index.html`;

  test('works without a server', async () => {
    const page = await open(packed);
    assert.equal(await page.headline(), '3 of 14 people get the wrong answer');
    assert.equal(await page.getByRole('button', { name: 'Your own message' }).isVisible(), false);
    assert.deepEqual(page.problems, []);
  });

  test('asks Claude when it runs inside Claude', async () => {
    const setup = `window.steps = []; window.claude = { use: async () => ({ json: async (prompt) => {
      const step = (${stepOf})(prompt);
      window.steps.push(step + ' asked');
      await new Promise((done) => setTimeout(done, 50));
      window.steps.push(step + ' answered');
      return ${JSON.stringify(BUS)}[step]; } }) };`;
    const page = await open(packed, { setup });
    await page.press('Your own message');
    assert.match(await page.textContent('#hint'), /^Claude reads both texts.*It will ask you first\.$/);
    await page.press('Check this message');
    await page.waitForFunction(() => /people get/.test(document.querySelector('#headline').textContent));
    assert.match(await page.headline(), /^3 of \d+ people/);
    const steps = await page.evaluate(() => window.steps);
    assert.deepEqual(
      steps.slice(0, 2),
      ['rules asked', 'rules answered'],
      'the first call asks permission alone',
    );
    assert.equal(steps.length, 6);
  });

  test('keeps what someone typed when the page is updated', async () => {
    const claude = (saved) =>
      `window.claude = { use: async () => null, hot: { snapshot(f) { window.snapshot = f; }, ready(f) { f(${JSON.stringify(saved)}); } } };`;
    const saved = { tab: 'artisans', texts: { artisans: { official: 'one', message: 'two' } }, read: [] };
    const page = await open(packed, { setup: claude(saved) });
    assert.equal(await page.inputValue('#official'), 'one');
    assert.equal(await page.inputValue('#message'), 'two');
    assert.match(JSON.stringify(await page.evaluate(() => window.snapshot())), /"one"/);

    const own = { official: 'All farmers can get it.', message: 'two' };
    const scheme = { title: 'Farm help', url: 'https://example.org/', rules: own.official };
    const next = await open(packed, { setup: claude({ tab: 'own', texts: { own }, scheme, read: [] }) });
    assert.equal(await next.inputValue('#scheme'), 'Farm help');
    assert.match(await next.textContent('#official-note'), /^There is very little here.*official page/);
  });
});

for (const width of [360, 390, 720, 1280]) {
  test(`fits a screen ${width} pixels wide`, async () => {
    const page = await open(site, { width });
    for (const name of ['Artisan loans', 'School scholarship', 'Your own message']) {
      await page.press(name);
      if (name === 'Your own message') {
        await page.fill('#scheme', 'national award');
        await page.waitForSelector('#schemes li');
      }
      const found = await page.evaluate(() => {
        const visible = [...document.querySelectorAll('button')].filter(
          (b) => b.offsetParent && !b.closest('#queue'),
        );
        const names = [...document.querySelectorAll('#queue small')].map((n) => n.getBoundingClientRect());
        const overlap = names.some((a, i) =>
          names.slice(i + 1).some((b) => Math.abs(a.top - b.top) < 5 && a.right > b.left && b.right > a.left),
        );
        return {
          sideways: document.documentElement.scrollWidth > innerWidth,
          tooSmall: visible.filter((b) => b.offsetHeight < 44).map((b) => b.textContent),
          overlap,
        };
      });
      assert.deepEqual(found, { sideways: false, tooSmall: [], overlap: false }, name);
    }
  });
}
