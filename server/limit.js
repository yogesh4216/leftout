/**
 * A small brake, so that one visitor cannot use up the whole AI allowance.
 * Counts are kept in memory: they start again when the server restarts.
 */
export function makeLimit({ perVisitor, perDay, minutes = 10, now = Date.now }) {
  const visits = new Map();
  let day = { start: now(), used: 0 };

  return function allow(visitor) {
    const time = now();
    if (time - day.start > 24 * 60 * 60 * 1000) day = { start: time, used: 0 };
    const recent = (visits.get(visitor) || []).filter((t) => time - t < minutes * 60 * 1000);
    if (recent.length >= perVisitor || day.used >= perDay) return false;
    visits.delete(visitor);
    visits.set(visitor, [...recent, time]);
    if (visits.size > 1000) visits.delete(visits.keys().next().value);
    day.used += 1;
    return true;
  };
}
