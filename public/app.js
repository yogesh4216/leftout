/** The page. It draws what report() says and never decides anything itself. */
import { el } from './dom.js';
import { EXAMPLES, SAMPLE } from './examples.js';
import { makeFinder } from './finder.js';
import { difference, match, putIn, takeOut } from './fixes.js';
import { PROMPTS, read } from './reader.js';
import { report } from './report.js';
import { sentences } from './text.js';

const $ = (selector) => document.querySelector(selector);
const official = $('#official');
const message = $('#message');

/**
 * Everything that must survive a reload of the page. "scheme" is the one that was
 * picked in the search, "read" holds the last texts the AI has read, and "rightRules"
 * the rules that someone called right when the AI doubted it.
 */
const state = { tab: EXAMPLES[0].id, texts: {}, scheme: null, read: [], rightRules: null };
let reader = null; // who reads new text, or null when only the saved examples work
let running = null; // the AbortController of the reading in progress
let askedBefore = false;

const TABS = [...EXAMPLES, SAMPLE];
const tabOf = (id) => TABS.find((tab) => tab.id === id);
const texts = () => state.texts[state.tab];
const known = () => match([...EXAMPLES, ...state.read], texts().official, texts().message);

// ---------------------------------------------------------------- drawing

/** For the fixed drawings in this file only. */
function drawing(svg) {
  const template = document.createElement('template');
  template.innerHTML = svg;
  return template.content.firstChild;
}

const figure = (n, child) =>
  drawing(
    `<svg viewBox="0 0 44 96" aria-hidden="true"><use href="#figure-${n % 4}"/>` +
      (child ? '<path d="M17 21.5v21M27 21.5v21" stroke="var(--bg)" stroke-width="2.2"/>' : '') +
      '</svg>',
  );
const mark = (path) =>
  drawing(
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="${path}"/></svg>`,
  );
const tick = () => mark('M4 12.5l5 5L20 6.5');
const cross = () => mark('M6 6l12 12M18 6L6 18');
const booth = () =>
  el(
    'div',
    { className: 'booth' },
    drawing('<svg viewBox="0 0 92 104" aria-hidden="true"><use href="#booth"/></svg>'),
  );

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollTo = (element, block) => element.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' });
const count = (n) => (n === 1 ? '1 person' : `${n} people`);

function describePerson(person) {
  const name = person.card ? `${person.card.name}. ` : '';
  const verdict =
    person.status === 'unsure'
      ? 'The AI was not sure about this one.'
      : `The message says ${person.messageSays}, the rules say ${person.rulesSay}.`;
  return `${name}${person.what}. ${verdict}`;
}

// ---------------------------------------------------------------- the queue

/** Choose how many people stand in a row, so that rows are about equally full. */
function fitQueue() {
  const queue = $('#queue');
  const places = queue.children.length + 1; // the booth takes two places
  const most = Math.max(4, Math.floor(queue.clientWidth / 40));
  queue.style.setProperty('--columns', Math.ceil(places / Math.ceil(places / most)));
}

function drawQueue(people, { child, animate } = {}) {
  const queue = $('#queue');
  queue.classList.remove('arriving');
  queue.style.setProperty('--count', people.length);
  queue.replaceChildren(booth());
  people.forEach((person, i) => {
    const place = person ? personButton(person, child) : el('div', { className: 'waiting' }, figure(i));
    place.style.setProperty('--i', i);
    queue.append(place);
  });
  fitQueue();
  if (animate) {
    void queue.offsetWidth; // restart the animation
    queue.classList.add('arriving');
  }
}

function personButton(person, child) {
  const button = el(
    'button',
    {
      type: 'button',
      className: person.status,
      'aria-pressed': 'false',
      'aria-label': describePerson(person),
    },
    figure(person.face, child),
  );
  if (child) button.classList.add('child');
  if (person.card) {
    const label = { wrong: person.card.name, unsure: `${person.card.name}?`, ok: '' }[person.status];
    button.append(el('small', { textContent: label }));
  }
  button.onclick = () => {
    for (const other of $('#queue').querySelectorAll('button'))
      other.setAttribute('aria-pressed', other === button);
    $('#who').textContent = describePerson(person);
    if (person.status === 'ok') return;
    const card = document.getElementById(`person-${person.card.id}`);
    card.closest('details')?.setAttribute('open', '');
    scrollTo(card, 'center');
  };
  return button;
}

// ---------------------------------------------------------------- the result

function headline(result, added) {
  const all = result.people.length;
  if (result.elsewhere) return 'Are these the right rules?';
  if (result.wrong.length) return `${result.wrong.length} of ${all} people get the wrong answer`;
  if (result.unsure.length) return `No clear wrong answers, but check ${count(result.unsure.length)}`;
  if (result.live && added.length) return 'Message fixed. Press Check to be sure.';
  return `All ${all} people ${added.length ? 'now ' : ''}get the right answer`;
}

function hint(result, added) {
  const { wrong, unsure, elsewhere } = result;
  if (elsewhere) {
    const { rules, message: readers } = elsewhere;
    const who =
      rules && readers
        ? `These rules seem to be for ${rules}. The message is for ${readers}.`
        : 'These rules do not seem to be for the people who read this message.';
    return `${who} If that is wrong, say so below. If not, look for the rules that its readers have to meet.`;
  }
  if (result.live && added.length && !wrong.length && !unsure.length) {
    return 'The AI will read the new message from the start.';
  }
  const more =
    wrong.length && unsure.length
      ? `${unsure.length} more ${unsure.length > 1 ? 'need' : 'needs'} your own check. `
      : '';
  return `${more}Each person here has one thing different. Tap anyone to see it.`;
}

function showResult(found, added, animate) {
  // A person knows better than the AI whom the rules are for.
  const doc = found.official === state.rightRules ? { ...found, elsewhere: undefined } : found;
  const result = { ...report(doc, added), live: doc.live, official: doc.official };
  $('#headline').textContent = headline(result, added);
  $('#hint').textContent = hint(result, added);
  drawQueue(result.people, { child: doc.children, animate });

  const first =
    result.people.find((p) => p.status === 'wrong') || result.people.find((p) => p.status === 'unsure');
  $('#who').hidden = false;
  $('#who').textContent = first
    ? describePerson(first)
    : 'The message and the rules agree about everyone here.';

  $('#actions').replaceChildren(...actions(result, added));
  const cards = result.cards.map((card) => (card.fixed ? fixedCard(card, doc) : openCard(card, doc)));
  const ifRight = `With these rules, LeftOut found ${count(cards.length)}.`;
  $('#cards').replaceChildren(...(result.elsewhere ? [folded(ifRight, cards)] : cards));
  $('#rules').replaceChildren(...ruleList(result));
}

/** The next step: fix everyone at once or, when no clear mistake is left, take the message along. */
function actions(result, added) {
  const fixable = result.wrong.filter((card) => card.fix);
  if (fixable.length > 1) {
    const all = fixable.length === result.wrong.length;
    const textContent = all ? `Fix all ${fixable.length}` : `Fix ${fixable.length} of ${result.wrong.length}`;
    const onclick = () => setMessage(fixable.reduce((text, card) => putIn(text, card.fix), message.value));
    return [el('button', { type: 'button', textContent, onclick })];
  }
  if (result.elsewhere) {
    const onclick = () => {
      state.rightRules = result.official;
      render({ animate: true });
    };
    return [el('button', { type: 'button', textContent: 'Yes, the rules are right', onclick })];
  }
  if (result.wrong.length) return [];

  const copy = el('button', {
    type: 'button',
    textContent: `Copy the ${added.length ? 'fixed ' : ''}message`,
  });
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      copy.textContent = 'Copied';
    } catch {
      message.focus();
      message.select();
      copy.textContent = 'Selected. Now copy it.';
    }
  };
  return [copy, el('p', { textContent: 'Then paste it where you send it, such as WhatsApp or e-mail.' })];
}

const plate = (text, answer) =>
  el(
    'span',
    { textContent: `${text} ` },
    el('b', { className: answer, textContent: answer === 'yes' ? 'Yes' : 'No' }),
  );

function openCard(card, doc) {
  const body = el('div', {}, el('h3', { textContent: `${card.name} ${card.who}` }));
  if (card.sure) {
    body.append(
      el(
        'p',
        { className: 'plates' },
        plate('The message says', card.messageSays),
        plate('The rules say', card.rulesSay),
      ),
    );
  } else {
    body.append(
      el('p', { className: 'plates' }, el('b', { className: 'ask', textContent: 'Check this one yourself' })),
      el('p', { textContent: card.why }),
    );
    if (card.quote) body.append(el('p', { textContent: 'The rules say:' }));
  }
  if (card.quote) {
    const short = card.quote.length > 420 ? `${card.quote.slice(0, 400)} …` : card.quote;
    body.append(
      el('blockquote', { textContent: `“${short}”` }),
      el('button', {
        type: 'button',
        className: 'quiet',
        textContent: 'Find it in the rules',
        onclick: () => findInRules(card.quote),
      }),
    );
  }
  if (card.fix) {
    body.append(
      el(
        'div',
        { className: 'fix' },
        el('p', {}, ...fixText(card.fix, doc)),
        el('button', {
          type: 'button',
          textContent: card.fix.to ? 'Change this line' : 'Add this line',
          onclick: () => setMessage(putIn(message.value, card.fix)),
        }),
      ),
    );
  } else if (card.look) {
    const text = message.value.includes(card.look)
      ? `This line needs a change for ${card.name}: “${card.look}” Change it in the message, then press Check.`
      : `The line about this has changed. Press Check to see if it is right for ${card.name} now.`;
    body.append(el('div', { className: 'fix' }, el('p', { textContent: text })));
  }
  const className = card.sure ? '' : 'unsure';
  return el('article', { id: `person-${card.id}`, className }, figure(card.face, doc.children), body);
}

/** The line to add. For a line to change: how it is now and how it would be, with the difference in bold. */
function fixText({ from, to, line }, doc) {
  if (!to) return [line];
  if (!doc.live) return [`Change “${from}” to “${to}”.`];
  const show = (name, [start, words, end]) => [
    `${name}: “${start}`,
    el('b', { textContent: words }),
    `${end}”`,
  ];
  return [...show('Now', difference(to, from)), el('br'), ...show('New', difference(from, to))];
}

function fixedCard(card, doc) {
  const { to, line } = card.fix;
  const text = doc.live
    ? `Line ${to ? 'changed' : 'added'} for ${card.name}: ${to || line}`
    : `${card.name} now gets the right answer.`;
  const undo = () => setMessage(takeOut(message.value, card.fix));
  return el(
    'article',
    { id: `person-${card.id}`, className: 'fixed' },
    tick(),
    el(
      'div',
      {},
      el('p', { textContent: text }),
      el('button', { type: 'button', className: 'quiet', textContent: 'Undo', onclick: undo }),
    ),
  );
}

/** Something that is not needed right away, closed until someone wants to see it. */
const folded = (summary, children) => el('details', {}, el('summary', { textContent: summary }), ...children);
const listOf = (texts) => [el('ul', {}, ...texts.map((textContent) => el('li', { textContent })))];

function ruleList({ rules, clear, elsewhere, unusedSentences }) {
  const kept = rules.filter((rule) => rule.state === 'kept').length;
  let title = `The message has ${kept} of the ${rules.length} rules`;
  if (kept === rules.length) title = `The message has all ${kept} rules`;
  if (rules.length === 1) title = `The message ${kept ? 'has' : 'does not have'} the one rule found`;
  if (elsewhere) title = 'What these rules ask for';

  const items = rules.map(({ text, state: is }) => {
    const question = () => el('b', { textContent: '?' });
    const icon = { kept: tick, missing: cross, different: cross, unsure: question }[is]();
    const note = { missing: ' (missing)', different: ' (different in the message)', unsure: ' (not sure)' }[
      is
    ];
    const className = is === 'different' ? 'missing' : is;
    return el('li', { className }, icon, el('span', { textContent: text + (elsewhere ? '' : note || '') }));
  });
  const parts = [el('h3', { textContent: title }), el('ul', {}, ...items)];

  if (clear.length) {
    const summary = `About ${count(clear.length)} the AI had a doubt first. A second look found no mistake.`;
    parts.push(folded(summary, listOf(clear.map(({ who, line }) => (line ? `${who}: “${line}”` : who)))));
  }
  const n = unusedSentences.length;
  if (n) {
    const summary = `The AI did not use ${n} ${n > 1 ? 'sentences' : 'sentence'} as rules. Check that none of them stops anyone.`;
    parts.push(folded(summary, listOf(unusedSentences)));
  }
  return parts;
}

function findInRules(quote) {
  const start = official.value.indexOf(quote);
  if (start < 0) return;
  official.inputMode = 'none'; // do not open the phone keyboard just to show a sentence
  official.focus({ preventScroll: true });
  official.setSelectionRange(start, start + quote.length);
  official.scrollTop = (official.scrollHeight * start) / official.value.length - official.clientHeight / 3;
  scrollTo(official, 'center');
}

function showWaiting(head, text) {
  $('#headline').textContent = head;
  $('#hint').textContent = text;
  $('#who').hidden = true;
  for (const id of ['#cards', '#rules', '#actions']) $(id).replaceChildren();
  drawQueue(Array(12).fill(null));
}

// ---------------------------------------------------------------- what is on the page now

function render({ animate = false } = {}) {
  for (const button of $('#tabs').children)
    button.setAttribute('aria-pressed', button.dataset.id === state.tab);
  const tab = tabOf(state.tab);
  $('#reset').hidden = texts().official === tab.official && texts().message === tab.message;

  const found = known();
  if (found) return showResult(found.doc, found.added, animate);
  if (!reader) {
    return showWaiting(
      'You changed the text',
      'New text needs an AI to read it, which is not available here. Press Start over to go back.',
    );
  }
  showWaiting(
    nextStep(),
    `${reader.name} reads both texts, then plain code tests the people. ${reader.note(askedBefore)}`,
  );
}

function nextStep() {
  if (state.tab !== SAMPLE.id) return 'You changed the text';
  if (!texts().official.trim()) return 'Find a scheme, or paste its rules';
  if (!texts().message.trim()) return 'Now paste your message';
  return askedBefore && !state.scheme ? 'You changed the text' : 'Press Check to test this message';
}

const link = (url, text) => el('a', { href: url, target: '_blank', rel: 'noopener', textContent: text });

/** The small line under each box: where the text comes from. */
function showNotes(tab) {
  const isSample = (box) => tab === SAMPLE && box.value === SAMPLE[box.id];
  $('#official-note').replaceChildren(
    ...(tab.url
      ? [link(tab.url, `${tab.title} on myScheme`)]
      : state.scheme
        ? schemeNote(state.scheme)
        : isSample(official)
          ? ['Made-up sample. Find your scheme above, or paste its rules here.']
          : []),
  );
  $('#message-note').textContent = isSample(message)
    ? 'Made-up sample. Paste the message you plan to send.'
    : tab.note || '';
}

function schemeNote({ url, rules }) {
  const page = link(url, 'official page');
  if (official.value !== rules) return ['You changed these rules. Compare them with the ', page, '.'];
  const short = rules.length < 150 ? 'There is very little here. ' : '';
  return [`${short}This copy is from about 2024. Check the `, page, ' for changes.'];
}

function openTab(id, options) {
  stopReading();
  state.tab = id;
  const tab = tabOf(id);
  state.texts[id] ??= { official: tab.official, message: tab.message };
  official.value = texts().official;
  message.value = texts().message;
  official.scrollTop = message.scrollTop = 0;
  $('#status').textContent = '';
  $('#find').hidden = tab !== SAMPLE;
  if (tab === SAMPLE) {
    finder.show(state.scheme);
    finder.load();
  }
  showNotes(tab);
  render(options);
}

const finder = makeFinder({
  box: $('#find'),
  input: $('#scheme'),
  list: $('#schemes'),
  note: $('#scheme-note'),
  onPick: useScheme,
});

/** A scheme was picked in the search: its rules go into the box, and the message is next. */
function useScheme({ id, title, rules }) {
  stopReading();
  state.scheme = { title, rules, url: `https://www.myscheme.gov.in/schemes/${id}` };
  if (message.value === SAMPLE.message) message.value = '';
  state.texts[state.tab] = { official: rules, message: message.value };
  official.value = rules;
  official.scrollTop = 0;
  showNotes(SAMPLE);
  render();
  const next = message.value.trim() ? $('#check') : message;
  next.focus();
  $('#status').textContent =
    `The rules are filled in. ${next === message ? 'Now paste your message.' : 'Press Check.'}`;
}

/** Someone who pastes other rules over a scheme is not looking at that scheme any more. */
function forgetScheme() {
  const kept = (sentence) => sentence.length > 20 && official.value.includes(sentence);
  if (!state.scheme || sentences(state.scheme.rules).some(kept)) return;
  state.scheme = null;
  finder.show(null);
}

function setMessage(text) {
  message.value = text;
  texts().message = text;
  render();
}

function showHeadline() {
  const { top, bottom } = $('#headline').getBoundingClientRect();
  if (top < 0 || bottom > innerHeight - 160) scrollTo($('#headline'), 'start');
}

// ---------------------------------------------------------------- reading new text

const PROBLEMS = {
  not_granted:
    'The AI was not allowed on this page, so it cannot read new text. The three examples still work.',
  rate_limited: 'The AI is busy or a usage limit was reached. Wait a minute, then press Check again.',
  key_refused: 'The AI key of this page does not work, so it cannot read new text. The examples still work.',
  session_expired: 'Sign in again, then press Check.',
  refused: 'The AI declined to read this text. Try different text.',
  prompt_too_large: 'That is too much text. Paste only the part about who can apply.',
  too_long: 'That is too much text. Paste only the part about who can apply.',
  invalid_json: 'The AI’s answer came back broken. Press Check to try again.',
  empty_completion: 'The AI gave no answer. Press Check to try again.',
  nobody: 'No one could be found who fits both texts. Check that they are about the same thing.',
  no_rules: 'No rules about who can apply were found in the official text.',
};
const STAGES = { read: 'is reading both texts', check: 'is checking each person once more' };

function stopReading() {
  running?.abort();
  running = null;
  $('#check').textContent = 'Check this message';
}

async function readNewText() {
  const me = (running = new AbortController());
  const started = Date.now();
  const { name, ask } = reader;
  let stage = 'read';
  const tell = () => {
    $('#status').textContent = `${name} ${STAGES[stage]}… ${Math.round((Date.now() - started) / 1000)} s`;
  };
  const clock = setInterval(tell, 1000);
  $('#check').textContent = 'Stop';
  askedBefore = true;
  try {
    const doc = await read({
      ...texts(),
      ask: (step, input) => ask(step, input, me.signal),
      onStage: (next) => {
        stage = next;
        tell();
      },
    });
    if (running !== me) return;
    state.read = [doc, ...state.read].slice(0, 4);
    $('#status').textContent = '';
    render({ animate: true });
    showHeadline();
  } catch (error) {
    if (running !== me) return;
    $('#status').textContent = me.signal.aborted
      ? 'Stopped.'
      : PROBLEMS[error?.code] || 'Something went wrong while asking the AI. Press Check to try again.';
  } finally {
    clearInterval(clock);
    if (running === me) stopReading();
  }
}

/** Claude asks for permission on the first call, so that one goes alone. After it, calls can run side by side. */
function oneFirst(ask) {
  let first = null;
  return async (...input) => {
    if (first) {
      await first;
      return ask(...input);
    }
    first = ask(...input);
    first.catch(() => (first = null));
    return first;
  };
}

/** Inside Claude, the page asks Claude itself. On the web, it asks this project's own server. */
async function findReader() {
  if (window.claude?.use) {
    const sample = await window.claude.use('sample');
    return (
      sample && {
        name: 'Claude',
        note: (before) =>
          `It uses your Claude account and can take a minute or two${before ? '.' : '. It will ask you first.'}`,
        privacy: '',
        ask: oneFirst((step, input, signal) => sample.json(PROMPTS[step](input), { signal })),
      }
    );
  }
  if (!location.protocol.startsWith('http')) return null;
  const answer = await fetch('api/read');
  const { reader: name, free, reason } = answer.ok ? await answer.json() : {};
  $('#not-here').hidden = reason !== 'country';
  if (!name) return null;
  return {
    name,
    note: () => 'It usually takes a few seconds. Leave out private details.',
    privacy:
      ` Your text is sent to ${name}${free ? ', and Google may use it to improve its products' : ''}.` +
      ' Leave out anyone’s private details.',
    async ask(step, input, signal) {
      const reply = await fetch('api/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step, input }),
        signal,
      });
      const body = await reply.json().catch(() => ({}));
      if (!reply.ok) throw Object.assign(new Error('reading failed'), { code: body.error });
      return body;
    },
  };
}

// ---------------------------------------------------------------- start

$('#check').onclick = () => {
  if (running) return running.abort();
  $('#status').textContent = '';
  const found = known();
  const upToDate = found && (!found.doc.live || !found.added.length);
  if (upToDate) render({ animate: true });
  else if (!texts().official.trim() || !texts().message.trim())
    $('#status').textContent = 'Fill in both boxes first.';
  else if (reader) return readNewText();
  else render();
  showHeadline();
};
$('#reset').onclick = () => {
  delete state.texts[state.tab];
  if (state.tab === SAMPLE.id) state.scheme = null;
  openTab(state.tab);
};
for (const box of [official, message]) {
  box.oninput = () => {
    texts()[box.id] = box.value;
    $('#status').textContent = '';
    if (box === official) forgetScheme();
    showNotes(tabOf(state.tab));
    render();
  };
}
official.onblur = () => {
  official.inputMode = '';
};
for (const tab of TABS) {
  const className = tab === SAMPLE ? 'needs-reader' : '';
  $('#tabs').append(
    el('button', {
      type: 'button',
      className,
      textContent: tab.tab,
      'data-id': tab.id,
      onclick: () => openTab(tab.id, { animate: true }),
    }),
  );
}
new ResizeObserver(fitQueue).observe($('#queue'));

function start(saved) {
  if (saved?.texts && tabOf(saved.tab)) Object.assign(state, saved, { read: saved.read || [] });
  askedBefore = state.read.length > 0;
  openTab(state.tab);
}
const hot = window.claude?.hot; // keeps what someone typed when the page inside Claude is updated
hot?.snapshot?.(() => state);
if (hot?.ready) hot.ready(start);
else start(hot?.data);

findReader()
  .then((found) => {
    if (!found) return;
    reader = found;
    document.body.classList.add('has-reader');
    for (const span of document.querySelectorAll('.reader-name')) span.textContent = found.name;
    $('#privacy').textContent = found.privacy;
    if (texts()) render();
  })
  .catch(() => {}); // no reader: the three examples still work
