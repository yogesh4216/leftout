/** Lines LeftOut can add to a message, or words it can change in one, and how to take them out again. */

const BULLET = /^\s*[•*-]\s+/;
const squash = (text) => text.replace(/\s+/g, ' ').trim();

/**
 * Is this fix in the message? An added line counts only if it stands there
 * exactly as suggested: extra words on it could change what people are told.
 */
const has = (message, fix) =>
  fix.to
    ? message.includes(fix.to)
    : message.split('\n').some((line) => line.replace(BULLET, '').trim() === fix.line);

/** A fix either adds a line { id, line } or changes words { id, from, to }. */
export function fixesOf(doc) {
  const fixes = doc.fixes ?? [
    ...doc.rules.filter((rule) => rule.fix).map((rule) => ({ id: rule.id, line: rule.fix })),
    ...doc.told.filter((told) => told.to).map((told) => ({ id: told.id, from: told.from, to: told.to })),
  ];
  return fixes.filter((fix) => !has(doc.message, fix));
}

/** Put a fix into a message. New lines join the first bullet list, or go at the end if there is none. */
export function putIn(message, fix) {
  if (has(message, fix)) return message;
  if (fix.to) return message.replace(fix.from, () => fix.to);
  const lines = message.trimEnd().split('\n');
  let i = lines.findIndex((line) => BULLET.test(line));
  if (i < 0) return `${lines.join('\n')}\n${fix.line}`;
  while (i + 1 < lines.length && BULLET.test(lines[i + 1])) i++;
  lines.splice(i + 1, 0, `• ${fix.line}`);
  return lines.join('\n');
}

export function takeOut(message, fix) {
  if (fix.to) return message.replace(fix.to, () => fix.from);
  return message
    .split('\n')
    .filter((line) => line.replace(BULLET, '').trim() !== fix.line)
    .join('\n');
}

/**
 * Find the document these two texts belong to, and which fixes the message already has.
 * Returns null when someone has changed the text in any other way, so it must be read again.
 */
export function match(docs, official, message) {
  for (const doc of docs) {
    if (squash(official) !== squash(doc.official)) continue;
    const added = fixesOf(doc).filter((fix) => has(message, fix));
    const rest = added.reduce((text, fix) => takeOut(text, fix), message);
    if (squash(rest) === squash(doc.message)) return { doc, added: added.map((fix) => fix.id) };
  }
  return null;
}

/** The same document, with the message now telling people what the added lines say. */
export const withFixes = (doc, added) => ({
  ...doc,
  told: [
    ...doc.told.filter((told) => !added.includes(told.id)),
    ...doc.rules.filter((rule) => added.includes(rule.id)),
    ...doc.told
      .filter((told) => added.includes(told.id))
      .map((told) => ({ id: told.id, when: doc.rules.find((rule) => rule.id === told.swap).when })),
  ],
});
