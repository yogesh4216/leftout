/** Asks one model many things, slowly enough for a free key, and tries again when it is busy. */
import { setTimeout as wait } from 'node:timers/promises';
import { askModel } from '../server/model.js';

export function makeAsker(model, { perMinute = 14, attempts = 6, options } = {}) {
  let next = 0;
  let calls = 0;
  const ask = async (prompt, { think } = {}) => {
    for (let attempt = 0; ; attempt++) {
      const at = Math.max(Date.now(), next);
      next = at + 60000 / perMinute;
      await wait(at - Date.now());
      calls++;
      try {
        return await askModel(prompt, { models: [model], timeout: 90000, think, options });
      } catch (error) {
        if (attempt + 1 >= attempts) throw error;
        await wait(5000 * 2 ** attempt);
      }
    }
  };
  return { ask, calls: () => calls };
}
