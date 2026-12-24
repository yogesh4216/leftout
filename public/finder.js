/** The "Find a scheme" box: type a part of the name, pick a scheme from the list. */
import { el } from './dom.js';
import { makeSearch } from './search.js';

const MOST = 40; // rows in the list
const OTHER_LETTERS = /[^\u0000-\u024f\u2010-\u2027]/;

export function makeFinder({ box, input, list, note, onPick }) {
  const intro = note.textContent.replace(/\s+/g, ' ').trim();
  let find = null; // ready when the list of schemes has arrived
  let coming = null;
  let hits = [];
  let at = 0; // the row that Enter picks
  let picked = null;

  /** Fetch the list of schemes, once. After a failure it is tried again the next time. */
  function load() {
    coming ??= fetch('schemes.json')
      .then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(answer.status))))
      .then((schemes) => {
        find = makeSearch(schemes);
        look(); // something may have been typed while the list was on its way
      })
      .catch(() => {
        coming = null;
        note.textContent = 'The list of schemes could not be loaded. Paste the rules below.';
      });
  }

  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function mark(row) {
    at = row;
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', i === at));
    input.setAttribute('aria-activedescendant', list.children[at].id);
  }

  function open() {
    list.replaceChildren(
      ...hits.slice(0, MOST).map((scheme, i) =>
        el(
          'li',
          {
            id: `scheme-${i}`,
            role: 'option',
            onclick: () => pick(scheme),
            onpointermove: ({ pointerType }) => pointerType === 'mouse' && at !== i && mark(i),
          },
          scheme.title,
          el('small', { textContent: scheme.ministry }),
        ),
      ),
    );
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    mark(0);
  }

  function look() {
    const typed = input.value.trim();
    if (typed.length < 2 || typed === picked?.title) {
      note.textContent = intro;
      return close();
    }
    if (!find) {
      note.textContent = 'Loading the list of schemes…';
      return load();
    }
    hits = find(typed);
    if (hits.length) {
      const fit = hits.length === 1 ? '1 scheme fits.' : `${hits.length} schemes fit.`;
      note.textContent = `${fit} ${hits.length > MOST ? 'Type more of the name.' : 'Pick yours from the list.'}`;
      return open();
    }
    note.textContent = OTHER_LETTERS.test(typed)
      ? 'Please type the name in English letters.'
      : 'Not in this list. Try fewer words, or paste the rules below.';
    close();
  }

  /** Put a scheme that was picked before into the box, or empty the box. */
  function show(scheme) {
    picked = scheme;
    input.value = scheme?.title || '';
    note.textContent = intro;
    close();
  }

  function pick(scheme) {
    show(scheme);
    onPick(scheme);
  }

  /** Leaving the box closes the list. Hiding the keyboard of a phone is not leaving. */
  function leave({ target }) {
    if (box.contains(target)) return;
    close();
    if (picked) show(picked);
  }

  input.oninput = look;
  input.onfocus = () => {
    input.select();
    look();
  };
  for (const event of ['pointerdown', 'focusin']) document.addEventListener(event, leave);
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    const rows = list.children.length;
    if (event.key === 'ArrowDown' && list.hidden) look();
    else if (list.hidden) return;
    else if (event.key === 'ArrowDown') mark((at + 1) % rows);
    else if (event.key === 'ArrowUp') mark((at + rows - 1) % rows);
    else if (event.key === 'Enter') pick(hits[at]);
    else if (event.key === 'Escape') close();
    else return;
    event.preventDefault();
    if (!list.hidden) list.children[at].scrollIntoView({ block: 'nearest' });
  };
  list.onmousedown = (event) => event.preventDefault(); // a click on a row must not close the list first

  return { load, show };
}
